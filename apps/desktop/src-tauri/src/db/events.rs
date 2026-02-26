/*
[INPUT]  ：DbManager, Event 结构体
[OUTPUT] ：事件批量写入、列表查询、按日期查询、AI 数据源聚合
[POS]    ：db 模块 — 事件读写层
[DECISION]：get_activities_for_ai 使用 HashMap 做应用级聚合，避免 N+1 查询
*/
use super::*;

impl DbManager {
    /// 批量插入事件
    /// 功能：将采集器收集的事件批量写入数据库（使用事务）
    /// 输入：Event 列表
    /// 输出：插入数量
    /// 常见错误：数据库锁定 → 返回 Err
    pub fn insert_events_batch(&self, events: &Vec<Event>) -> Result<usize> {
        let mut conn = self.connect()?;
        let tx = conn.transaction()?;
        let mut count = 0;

        {
            let mut stmt = tx.prepare(
                "INSERT OR IGNORE INTO events (source, start_ts, end_ts, app_or_domain, title, url, path, page_type, is_redacted)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)"
            )?;

            for evt in events {
                stmt.execute(params![
                    evt.source,
                    evt.start_ts,
                    evt.end_ts,
                    evt.app_or_domain,
                    evt.title,
                    evt.url,
                    evt.path,
                    evt.page_type,
                    evt.is_redacted as i32
                ])?;
                count += 1;
            }
        }

        tx.commit()?;
        Ok(count)
    }

    /// 列出最新事件
    /// 功能：按时间倒序返回指定数量的事件
    /// 输入：limit 最大返回数量
    /// 输出：Event 列表
    /// 常见错误：无
    pub fn list_events(&self, limit: i32) -> Result<Vec<Event>> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare(
            "SELECT id, source, start_ts, end_ts, app_or_domain, title, url, path, page_type, is_redacted 
             FROM events 
             ORDER BY start_ts DESC 
             LIMIT ?1"
        )?;

        let event_iter = stmt.query_map([limit], |row| {
            Ok(Event {
                id: row.get(0)?,
                source: row.get(1)?,
                start_ts: row.get(2)?,
                end_ts: row.get(3)?,
                app_or_domain: row.get(4)?,
                title: row.get(5)?,
                url: row.get(6)?,
                path: row.get(7)?,
                page_type: row.get(8)?,
                is_redacted: row.get::<_, i32>(9)? != 0,
            })
        })?;

        let mut events = Vec::new();
        for event in event_iter {
            events.push(event?);
        }
        Ok(events)
    }
    
    /// 按日期获取活动详情
    /// 功能：返回指定日期的所有活动事件（最多 1000 条）
    /// 输入：日期字符串 "YYYY-MM-DD"
    /// 输出：Event 列表
    /// 常见错误：日期格式错误 → 使用当天日期
    pub fn get_activities_by_date(&self, date_str: &str) -> Result<Vec<Event>> {
        let date = chrono::NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
            .unwrap_or_else(|_| Local::now().date_naive());
            
        let start_ts = date.and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();
        let next_day = date.succ_opt().unwrap().and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();

        let conn = self.connect()?;
        let mut stmt = conn.prepare(
            "SELECT id, source, start_ts, end_ts, app_or_domain, title, url, path, page_type, is_redacted 
             FROM events 
             WHERE start_ts >= ?1 AND start_ts < ?2
             ORDER BY start_ts DESC 
             -- [FIX #7] 提高上限至 5000，避免大数据量（导入历史数据）被截断
             LIMIT 5000"
        )?;

        let event_iter = stmt.query_map([start_ts, next_day], |row| {
            Ok(Event {
                id: row.get(0)?,
                source: row.get(1)?,
                start_ts: row.get(2)?,
                end_ts: row.get(3)?,
                app_or_domain: row.get(4)?,
                title: row.get(5)?,
                url: row.get(6)?,
                path: row.get(7)?,
                page_type: row.get(8)?,
                is_redacted: row.get::<_, i32>(9)? != 0,
            })
        })?;

        let mut events = Vec::new();
        for event in event_iter {
            events.push(event?);
        }
        Ok(events)
    }

    /// AI 数据源：智能聚合活动数据
    /// 功能：按应用聚合当天活动，返回 top 20 应用及每个应用 top 10 页面
    /// 输入：日期字符串 "YYYY-MM-DD"
    /// 输出：JSON 数组，每项含 app/category/duration/details
    /// 常见错误：日期格式错误 → 使用当天日期
    pub fn get_activities_for_ai(&self, date_str: &str) -> Result<serde_json::Value> {
        let date = chrono::NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
            .unwrap_or_else(|_| Local::now().date_naive());
            
        let start_ts = date.and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();
        let next_day = date.succ_opt().unwrap().and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();

        let conn = self.connect()?;
        let mut stmt = conn.prepare(
            "SELECT e.app_or_domain, (end_ts - start_ts) / 1000 as duration, title, url, page_type, COALESCE(r.category_id, 'Unclassified') as category
             FROM events e
             LEFT JOIN category_rules r ON e.app_or_domain = r.app_or_domain
             WHERE start_ts >= ?1 AND start_ts < ?2
             ORDER BY start_ts DESC"
        )?;

        let rows = stmt.query_map([start_ts, next_day], |row| {
             Ok((
                row.get::<_, String>(0)?,
                row.get::<_, i64>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, Option<String>>(3)?,
                row.get::<_, Option<String>>(4)?,
                row.get::<_, String>(5)?
             ))
        })?;

        // 按应用聚合：AppName -> (Category, TotalDuration, PagesMap)
        let mut app_map: std::collections::HashMap<String, (String, i64, std::collections::HashMap<String, (i64, Option<String>, Option<String>)>)> = std::collections::HashMap::new();

        for r in rows {
            if let Ok((app, dur, title, url, ptype, cat)) = r {
                let entry = app_map.entry(app.clone()).or_insert((cat, 0, std::collections::HashMap::new()));
                entry.1 += dur;
                
                if !title.is_empty() {
                    let page_entry = entry.2.entry(title.clone()).or_insert((0, url, ptype));
                    page_entry.0 += dur;
                }
            }
        }

        // 转换为 JSON
        let mut result = Vec::new();
        for (app, (cat, total, pages_map)) in app_map {
            let mut pages: Vec<serde_json::Value> = pages_map.into_iter().map(|(title, (dur, url, ptype))| {
                serde_json::json!({
                    "title": title,
                    "duration": dur,
                    "url": url,
                    "page_type": ptype
                })
            }).collect();
            
            // 按时长降序排列
            pages.sort_by(|a, b| {
                let da = a["duration"].as_i64().unwrap_or(0);
                let db = b["duration"].as_i64().unwrap_or(0);
                db.cmp(&da)
            });
            
            // 每个应用保留 top 10 页面
            if pages.len() > 10 {
                pages.truncate(10); 
            }

            result.push(serde_json::json!({
                "app": app,
                "category": cat,
                "duration": total,
                "details": pages
            }));
        }

        // 按总时长降序，保留 top 20
        result.sort_by(|a, b| {
            let dur_a = a["duration"].as_i64().unwrap_or(0);
            let dur_b = b["duration"].as_i64().unwrap_or(0);
            dur_b.cmp(&dur_a)
        });

        if result.len() > 20 {
            result.truncate(20);
        }

        Ok(serde_json::Value::Array(result))
    }

    /// 获取指定时间范围内的所有原始活动数据
    pub fn get_activities_by_range(&self, start_ts: i64, end_ts: i64) -> Result<Vec<Event>> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare(
            "SELECT id, source, start_ts, end_ts, app_or_domain, title, url, path, page_type, is_redacted
             FROM events
             WHERE start_ts >= ?1 AND start_ts <= ?2
             ORDER BY start_ts DESC"
        )?;

        let rows = stmt.query_map([start_ts, end_ts], |row| {
            Ok(Event {
                id: Some(row.get(0)?),
                source: row.get(1)?,
                start_ts: row.get(2)?,
                end_ts: row.get(3)?,
                app_or_domain: row.get(4)?,
                title: row.get(5)?,
                url: row.get(6)?,
                path: row.get(7)?,
                page_type: row.get(8)?,
                is_redacted: row.get::<_, i32>(9)? != 0,
            })
        })?;

        let mut events = Vec::new();
        for r in rows {
            events.push(r?);
        }
        Ok(events)
    }
}
