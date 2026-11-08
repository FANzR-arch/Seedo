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

    /// 采集器写入：已有 id 的事件只延长 end_ts，无 id 的事件插入新行
    /// 功能：让同一窗口会话保持为一行（不再每 10 秒切一行），同时避免切块之间丢秒
    /// 输入：Event 列表
    /// 输出：与输入一一对应的行 id（提交成功后才返回）
    /// 常见错误：数据库锁定 → 返回 Err（整批回滚，调用方可重试）
    pub fn upsert_collector_events(&self, events: &[Event]) -> Result<Vec<i64>> {
        let mut conn = self.connect()?;
        let tx = conn.transaction()?;
        let mut ids = Vec::with_capacity(events.len());

        {
            let mut insert_stmt = tx.prepare(
                "INSERT INTO events (source, start_ts, end_ts, app_or_domain, title, url, path, page_type, is_redacted)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            )?;
            let mut update_stmt = tx.prepare("UPDATE events SET end_ts = ?1 WHERE id = ?2")?;

            for evt in events {
                match evt.id {
                    Some(id) => {
                        update_stmt.execute(params![evt.end_ts, id])?;
                        ids.push(id);
                    }
                    None => {
                        insert_stmt.execute(params![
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
                        ids.push(tx.last_insert_rowid());
                    }
                }
            }
        }

        tx.commit()?;
        Ok(ids)
    }

    /// AFK 修正：把 cutoff_ts 之后记录的桌面活动裁掉
    /// 功能：进入 AFK 时，空闲阈值期间（默认 15 分钟）被误记的前台时间退回
    /// 输入：cutoff_ts（AFK 实际开始时间，毫秒）
    /// 输出：Ok(())
    /// 常见错误：无（只影响 source='desktop' 的行）
    pub fn trim_desktop_events_after(&self, cutoff_ts: i64) -> Result<()> {
        let mut conn = self.connect()?;
        let tx = conn.transaction()?;
        tx.execute(
            "DELETE FROM events WHERE source = 'desktop' AND start_ts >= ?1",
            params![cutoff_ts],
        )?;
        tx.execute(
            "UPDATE events SET end_ts = ?1 WHERE source = 'desktop' AND start_ts < ?1 AND end_ts > ?1",
            params![cutoff_ts],
        )?;
        tx.commit()?;
        Ok(())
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
    /// 功能：返回与该日相交的所有活动（含跨午夜记录），附带统一口径的分类、
    ///       裁剪到当天的起止时间和有效时长（effective_sec，与概览口径一致）
    /// 输入：日期字符串 "YYYY-MM-DD"（格式错误 → 当天）
    /// 输出：DetailedEvent 列表（按开始时间倒序）
    pub fn get_activities_by_date(&self, date_str: &str) -> Result<Vec<DetailedEvent>> {
        let (start_ts, next_day) = day_bounds(date_str);
        self.detailed_events_in_range(start_ts, next_day)
    }

    /// AI 数据源：智能聚合活动数据
    /// 功能：按应用聚合当天活动（重叠消解后的有效时长，跨午夜记录只计当天部分），
    ///       返回 top 20 应用及每个应用 top 10 页面
    /// 输入：日期字符串 "YYYY-MM-DD"
    /// 输出：JSON 数组，每项含 app/category/duration/details
    pub fn get_activities_for_ai(&self, date_str: &str) -> Result<serde_json::Value> {
        use std::collections::HashMap;
        let (start_ts, next_day) = day_bounds(date_str);
        let detailed = self.detailed_events_in_range(start_ts, next_day)?;

        let tag_labels: HashMap<String, String> = {
            let conn = self.connect()?;
            let mut stmt = conn.prepare("SELECT id, label FROM offline_tags")?;
            let rows = stmt.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))?;
            rows.filter_map(|row| row.ok()).collect()
        };

        // AppName -> (Category, TotalDuration, PagesMap)
        type Pages = HashMap<String, (i64, Option<String>, Option<String>)>;
        let mut app_map: HashMap<String, (String, i64, Pages)> = HashMap::new();

        for item in detailed {
            let dur = item.effective_sec;
            if dur <= 0 {
                continue;
            }
            let event = item.event;
            let app = if event.source == "offline" {
                tag_labels
                    .get(&event.app_or_domain)
                    .cloned()
                    .unwrap_or_else(|| event.app_or_domain.clone())
            } else {
                event.app_or_domain.clone()
            };
            let entry = app_map
                .entry(app)
                .or_insert_with(|| (item.category.clone(), 0, HashMap::new()));
            entry.1 += dur;

            if event.source != "offline" && !event.title.is_empty() {
                let page_entry = entry
                    .2
                    .entry(event.title.clone())
                    .or_insert((0, event.url.clone(), event.page_type.clone()));
                page_entry.0 += dur;
            }
        }

        let mut result = Vec::new();
        for (app, (cat, total, pages_map)) in app_map {
            let mut pages: Vec<serde_json::Value> = pages_map
                .into_iter()
                .map(|(title, (dur, url, ptype))| {
                    serde_json::json!({
                        "title": title,
                        "duration": dur,
                        "url": url,
                        "page_type": ptype
                    })
                })
                .collect();
            pages.sort_by(|a, b| {
                let da = a["duration"].as_i64().unwrap_or(0);
                let db = b["duration"].as_i64().unwrap_or(0);
                db.cmp(&da)
            });
            pages.truncate(10);

            result.push(serde_json::json!({
                "app": app,
                "category": cat,
                "duration": total,
                "details": pages
            }));
        }

        result.sort_by(|a, b| {
            let dur_a = a["duration"].as_i64().unwrap_or(0);
            let dur_b = b["duration"].as_i64().unwrap_or(0);
            dur_b.cmp(&dur_a)
        });
        result.truncate(20);

        Ok(serde_json::Value::Array(result))
    }

    /// 获取指定时间范围 [start_ts, end_ts) 内相交的所有活动（含统一口径的分类和有效时长）
    pub fn get_activities_by_range(&self, start_ts: i64, end_ts: i64) -> Result<Vec<DetailedEvent>> {
        self.detailed_events_in_range(start_ts, end_ts)
    }
}

/// [start, next_day) of a "YYYY-MM-DD" local date (invalid → today), DST safe.
fn day_bounds(date_str: &str) -> (i64, i64) {
    let date = chrono::NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
        .unwrap_or_else(|_| Local::now().date_naive());
    let next = date.succ_opt().unwrap_or(date);
    (local_midnight_ms(date), local_midnight_ms(next))
}
