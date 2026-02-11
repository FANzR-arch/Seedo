/*
[INPUT]  ：DbManager, Event, CategoryRules
[OUTPUT] ：今日统计、日期统计、范围趋势、热力图数据
[POS]    ：db 模块 — 统计聚合层
[DECISION]：在 SQL 中使用 CASE WHEN 处理离线活动，使用 LEFT JOIN 关联分类规则。
            趋势分析在 Rust 中使用 BTreeMap 进行日期排序。
*/
use super::*;
use std::collections::{BTreeMap, HashMap};

impl DbManager {
    /// 获取今日统计数据
    /// 功能：汇总今日 Top Apps、分类时长分布、24小时活跃趋势
    pub fn get_today_stats(&self) -> Result<serde_json::Value> {
        let now = Local::now();
        let today_start = now.date_naive().and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();
        
        let conn = self.connect()?;
        
        // 1. 获取按 App 汇总的数据（处理离线活动归类）
        let mut stmt = conn.prepare(
            "SELECT 
                CASE WHEN e.source='offline' THEN 'Offline Activity' ELSE e.app_or_domain END as app_name,
                SUM(e.end_ts - e.start_ts) / 1000 as total_duration, 
                CASE WHEN e.source='offline' THEN 'Offline' ELSE COALESCE(r.category_id, 'Unclassified') END as category, 
                MAX(e.path) as path
             FROM events e
             LEFT JOIN category_rules r ON e.app_or_domain = r.app_or_domain
             WHERE e.start_ts >= ?1 AND e.source IN ('desktop', 'offline', 'web')
             GROUP BY 1 
             ORDER BY total_duration DESC"
        )?;
        
        let stats_iter = stmt.query_map([today_start], |row| {
            Ok(serde_json::json!({
                "process_name": row.get::<_, String>(0)?,
                "total_duration": row.get::<_, i64>(1)?,
                "category": row.get::<_, String>(2)?,
                "path": row.get::<_, Option<String>>(3)?
            }))
        })?;
        
        let stats: Vec<serde_json::Value> = stats_iter.filter_map(|r| r.ok()).collect();

        // 2. 汇总分类数据
        let mut categories_map: HashMap<String, i64> = HashMap::new();
        for s in &stats {
            if let (Some(cat), Some(dur)) = (s.get("category").and_then(|v| v.as_str()), s.get("total_duration").and_then(|v| v.as_i64())) {
                *categories_map.entry(cat.to_string()).or_insert(0) += dur;
            }
        }
        
        // 3. 获取每小时活跃趋势
        let mut hourly: Vec<serde_json::Value> = (0..24)
            .map(|i| serde_json::json!({"hour": i, "label": format!("{}:00", i), "Unclassified": 0}))
            .collect();
        
        let mut stmt_hourly = conn.prepare(
            "SELECT strftime('%H', datetime(e.start_ts/1000, 'unixepoch', 'localtime')) as hour, 
                    SUM(e.end_ts - e.start_ts) / 1000 as duration,
                    CASE WHEN e.source='offline' THEN 'Offline' ELSE COALESCE(r.category_id, 'Unclassified') END as category
             FROM events e
             LEFT JOIN category_rules r ON e.app_or_domain = r.app_or_domain
             WHERE e.start_ts >= ?1 AND e.source IN ('desktop', 'offline', 'web')
             GROUP BY hour, category"
        )?;
        
        let hourly_iter = stmt_hourly.query_map([today_start], |row| {
            Ok((
                row.get::<_, String>(0)?.parse::<usize>().unwrap_or(0),
                row.get::<_, i64>(1)?,
                row.get::<_, String>(2)?
            ))
        })?;
        
        for item in hourly_iter.filter_map(|r| r.ok()) {
            let (hour, duration, category) = item;
            if let Some(h) = hourly.get_mut(hour) {
                if let Some(obj) = h.as_object_mut() {
                    let current = obj.get(&category).and_then(|v| v.as_i64()).unwrap_or(0);
                    obj.insert(category, serde_json::json!(current + duration));
                }
            }
        }
        
        let total: i64 = stats.iter().filter_map(|s| s.get("total_duration").and_then(|v| v.as_i64())).sum();
        
        // 4. 计算总时长（跨度）
        let mut stmt_run_time = conn.prepare(
            "SELECT MIN(e.start_ts), MAX(e.end_ts) 
             FROM events e 
             WHERE e.start_ts >= ?1 AND e.source IN ('desktop', 'offline', 'web')"
        )?;
        
        let total_run_time = stmt_run_time.query_row([today_start], |row| {
             let min_ts: Option<i64> = row.get(0)?;
             let max_ts: Option<i64> = row.get(1)?;
             if let (Some(min), Some(max)) = (min_ts, max_ts) {
                 Ok((max - min) / 1000)
             } else {
                 Ok(0)
             }
        }).unwrap_or(0);

        Ok(serde_json::json!({
            "stats": stats,
            "categories": categories_map,
            "hourly": hourly,
            "total": total,
            "total_run_time": total_run_time
        }))
    }

    /// 获取指定日期的统计数据
    pub fn get_stats_by_date(&self, date_str: &str) -> Result<serde_json::Value> {
        let date = chrono::NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
            .unwrap_or_else(|_| Local::now().date_naive());
            
        let start_ts = date.and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();
        let next_day = date.succ_opt().unwrap().and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();

        let conn = self.connect()?;
        
        let mut stmt = conn.prepare(
            "SELECT 
                CASE WHEN e.source='offline' THEN '离座活动' ELSE e.app_or_domain END as app_name,
                SUM(e.end_ts - e.start_ts) / 1000 as total_duration, 
                CASE WHEN e.source='offline' THEN 'Offline' ELSE COALESCE(r.category_id, 'Unclassified') END as category, 
                MAX(e.path) as path
             FROM events e
             LEFT JOIN category_rules r ON e.app_or_domain = r.app_or_domain
             WHERE e.start_ts >= ?1 AND e.start_ts < ?2 AND e.source IN ('desktop', 'offline', 'web')
             GROUP BY app_name 
             ORDER BY total_duration DESC"
        )?;
        
        let stats_iter = stmt.query_map([start_ts, next_day], |row| {
            Ok(serde_json::json!({
                "process_name": row.get::<_, String>(0)?,
                "total_duration": row.get::<_, i64>(1)?,
                "category": row.get::<_, String>(2)?,
                "path": row.get::<_, Option<String>>(3)?
            }))
        })?;
        
        let stats: Vec<serde_json::Value> = stats_iter.filter_map(|r| r.ok()).collect();

        let mut categories_map: HashMap<String, i64> = HashMap::new();
        for s in &stats {
            if let (Some(cat), Some(dur)) = (s.get("category").and_then(|v| v.as_str()), s.get("total_duration").and_then(|v| v.as_i64())) {
                *categories_map.entry(cat.to_string()).or_insert(0) += dur;
            }
        }
        
        let mut hourly: Vec<serde_json::Value> = (0..24)
            .map(|i| serde_json::json!({"hour": i, "label": format!("{}:00", i), "Unclassified": 0}))
            .collect();
        
        let mut stmt_hourly = conn.prepare(
            "SELECT strftime('%H', datetime(e.start_ts/1000, 'unixepoch', 'localtime')) as hour, 
                    SUM(e.end_ts - e.start_ts) / 1000 as duration,
                    CASE WHEN e.source='offline' THEN 'Offline' ELSE COALESCE(r.category_id, 'Unclassified') END as category
             FROM events e
             LEFT JOIN category_rules r ON e.app_or_domain = r.app_or_domain
             WHERE e.start_ts >= ?1 AND e.start_ts < ?2 AND e.source IN ('desktop', 'offline', 'web')
             GROUP BY hour, category"
        )?;
        
        let hourly_iter = stmt_hourly.query_map([start_ts, next_day], |row| {
            Ok((
                row.get::<_, String>(0)?.parse::<usize>().unwrap_or(0),
                row.get::<_, i64>(1)?,
                row.get::<_, String>(2)?
            ))
        })?;
        
        for item in hourly_iter.filter_map(|r| r.ok()) {
            let (hour, duration, category) = item;
            if let Some(h) = hourly.get_mut(hour) {
                if let Some(obj) = h.as_object_mut() {
                    let current = obj.get(&category).and_then(|v| v.as_i64()).unwrap_or(0);
                    obj.insert(category, serde_json::json!(current + duration));
                }
            }
        }
        
        let total: i64 = stats.iter().filter_map(|s| s.get("total_duration").and_then(|v| v.as_i64())).sum();
        
        let total_run_time = conn.query_row(
            "SELECT MAX(e.end_ts) - MIN(e.start_ts) FROM events e WHERE e.start_ts >= ?1 AND e.start_ts < ?2 AND e.source IN ('desktop', 'offline', 'web')",
            [start_ts, next_day],
            |row| Ok(row.get::<_, Option<i64>>(0)?.unwrap_or(0) / 1000)
        ).unwrap_or(0);

        Ok(serde_json::json!({
            "stats": stats,
            "categories": categories_map,
            "hourly": hourly,
            "total": total,
            "total_run_time": total_run_time
        }))
    }

    /// 获取范围统计（周/月/年）
    pub fn get_stats_by_range(&self, range: &str, anchor_date: Option<String>) -> Result<serde_json::Value> {
        let now = Local::now();
        let anchor = if let Some(d_str) = anchor_date {
             chrono::NaiveDate::parse_from_str(&d_str, "%Y-%m-%d")
                .map(|naive| naive.and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap())
                .unwrap_or(now)
        } else {
             now
        };

        let (start_ts, _) = match range {
            "week" => {
                let weekday = anchor.weekday().num_days_from_monday();
                let start = (anchor - chrono::Duration::days(weekday as i64)).date_naive().and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap();
                let end = start + chrono::Duration::days(6) + chrono::Duration::hours(23) + chrono::Duration::minutes(59) + chrono::Duration::seconds(59);
                (start.timestamp_millis(), end.timestamp_millis())
            },
            "month" => {
                let start = anchor.date_naive().with_day(1).unwrap().and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap();
                
                let next_month = if anchor.month() == 12 {
                    anchor.date_naive().with_day(1).unwrap().with_year(anchor.year() + 1).unwrap().with_month(1).unwrap()
                } else {
                    anchor.date_naive().with_day(1).unwrap().with_month(anchor.month() + 1).unwrap()
                };
                let days = next_month.signed_duration_since(anchor.date_naive().with_day(1).unwrap()).num_days();
                let end = start + chrono::Duration::days(days - 1) + chrono::Duration::hours(23) + chrono::Duration::minutes(59) + chrono::Duration::seconds(59);
                (start.timestamp_millis(), end.timestamp_millis())
            },
            "year" => {
                let start = anchor.date_naive().with_month(1).unwrap().with_day(1).unwrap().and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap();
                let end = anchor.date_naive().with_month(12).unwrap().with_day(31).unwrap().and_hms_opt(23, 59, 59).unwrap().and_local_timezone(Local).unwrap();
                (start.timestamp_millis(), end.timestamp_millis())
            },
            _ => {
                 let start = anchor.date_naive().and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap();
                 let end = anchor.date_naive().and_hms_opt(23, 59, 59).unwrap().and_local_timezone(Local).unwrap();
                 (start.timestamp_millis(), end.timestamp_millis())
            }
        };

        let conn = self.connect()?;

        let mut stmt = conn.prepare(
            "SELECT 
                CASE WHEN e.source='offline' THEN 'Offline Activity' ELSE e.app_or_domain END as app_name,
                SUM(e.end_ts - e.start_ts) / 1000 as total_duration, 
                CASE WHEN e.source='offline' THEN 'Offline' ELSE COALESCE(r.category_id, 'Unclassified') END as category, 
                MAX(e.path) as path
             FROM events e
             LEFT JOIN category_rules r ON e.app_or_domain = r.app_or_domain
             WHERE e.start_ts >= ?1 AND e.source IN ('desktop', 'offline', 'web')
             GROUP BY 1 
             ORDER BY total_duration DESC"
        )?;
        
        let stats_iter = stmt.query_map([start_ts], |row| {
            Ok(serde_json::json!({
                "process_name": row.get::<_, String>(0)?,
                "total_duration": row.get::<_, i64>(1)?,
                "category": row.get::<_, String>(2)?,
                "path": row.get::<_, Option<String>>(3)?
            }))
        })?;
        let stats: Vec<serde_json::Value> = stats_iter.filter_map(|r| r.ok()).collect();
        let total: i64 = stats.iter().filter_map(|s| s.get("total_duration").and_then(|v| v.as_i64())).sum();

        let mut categories_map: HashMap<String, i64> = HashMap::new();
        for s in &stats {
            if let (Some(cat), Some(dur)) = (s.get("category").and_then(|v| v.as_str()), s.get("total_duration").and_then(|v| v.as_i64())) {
                *categories_map.entry(cat.to_string()).or_insert(0) += dur;
            }
        }

        let mut stmt_trend = conn.prepare(
            "SELECT e.start_ts, e.end_ts, 
                    CASE WHEN e.source='offline' THEN 'Offline' ELSE COALESCE(r.category_id, 'Unclassified') END as category
             FROM events e
             LEFT JOIN category_rules r ON e.app_or_domain = r.app_or_domain
             WHERE e.start_ts >= ?1 AND e.source IN ('desktop', 'offline', 'web') 
             ORDER BY e.start_ts ASC"
        )?;
        
        let events_iter = stmt_trend.query_map([start_ts], |row| {
            Ok((row.get::<_, i64>(0)?, row.get::<_, i64>(1)?, row.get::<_, String>(2)?))
        })?;

        let mut trend_map: BTreeMap<String, HashMap<String, i64>> = BTreeMap::new();
        
        // 初始化日期桶
        match range {
            "week" => {
                 let start_date = anchor - chrono::Duration::days(anchor.weekday().num_days_from_monday() as i64);
                 for i in 0..7 {
                     let d = start_date + chrono::Duration::days(i);
                     trend_map.insert(d.format("%Y-%m-%d").to_string(), HashMap::new());
                 }
            },
            "month" => {
                let start_month = anchor.date_naive().with_day(1).unwrap();
                let next_month = if anchor.month() == 12 {
                    anchor.date_naive().with_year(anchor.year() + 1).unwrap().with_month(1).unwrap()
                } else {
                    anchor.date_naive().with_month(anchor.month() + 1).unwrap()
                };
                let days = next_month.signed_duration_since(start_month).num_days();
                for i in 1..=days {
                    let d = start_month.with_day(i as u32).unwrap();
                    trend_map.insert(d.format("%Y-%m-%d").to_string(), HashMap::new());
                }
            },
            "year" => {
                for i in 1..=12 {
                     trend_map.insert(format!("{:04}-{:02}", anchor.year(), i), HashMap::new());
                }
            },
            _ => { trend_map.insert(anchor.format("%Y-%m-%d").to_string(), HashMap::new()); }
        }
        
        for (start, end, category) in events_iter.filter_map(|r| r.ok()) {
            let dt = Local.timestamp_millis_opt(start).single().unwrap_or(now);
            let duration = (end - start) / 1000;
            let key = match range {
                "year" => dt.format("%Y-%m").to_string(),
                _ => dt.format("%Y-%m-%d").to_string(),
            };
             if let Some(day_buckets) = trend_map.get_mut(&key) {
                 *day_buckets.entry(category).or_insert(0) += duration;
             }
        }

        let trend: Vec<serde_json::Value> = trend_map.into_iter().map(|(key, cats_map)| {
            let label = match range {
                "week" => {
                    if let Ok(date) = chrono::NaiveDate::parse_from_str(&key, "%Y-%m-%d") {
                        match date.weekday() {
                            chrono::Weekday::Mon => "周一", chrono::Weekday::Tue => "周二",
                            chrono::Weekday::Wed => "周三", chrono::Weekday::Thu => "周四",
                            chrono::Weekday::Fri => "周五", chrono::Weekday::Sat => "周六",
                            chrono::Weekday::Sun => "周日",
                        }.to_string()
                    } else { key.clone() }
                },
                "month" => if let Ok(date) = chrono::NaiveDate::parse_from_str(&key, "%Y-%m-%d") { format!("{:02}", date.day()) } else { key.clone() },
                "year" => if let Ok(date) = chrono::NaiveDate::parse_from_str(&format!("{}-01", key), "%Y-%m-%d") { format!("{}月", date.month()) } else { key.clone() },
                _ => key.clone()
            };

            let mut json_obj = serde_json::Map::new();
            json_obj.insert("label".to_string(), serde_json::json!(label));
            json_obj.insert("total".to_string(), serde_json::json!(cats_map.values().sum::<i64>()));
            for (cat, dur) in cats_map {
                json_obj.insert(cat, serde_json::json!(dur));
            }
            serde_json::Value::Object(json_obj)
        }).collect();

        Ok(serde_json::json!({
            "stats": stats,
            "categories": categories_map,
            "trend": trend,
            "hourly": [],
            "total": total
        }))
    }

    /// 获取热力图数据
    pub fn get_heatmap_data(&self, year: i32) -> Result<serde_json::Value> {
        let start_date = chrono::NaiveDate::from_ymd_opt(year, 1, 1).unwrap();
        let end_date = chrono::NaiveDate::from_ymd_opt(year, 12, 31).unwrap();
        let start_ts = start_date.and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();
        let end_ts = end_date.and_hms_opt(23, 59, 59).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();

        let conn = self.connect()?;
        let mut stmt = conn.prepare(
            "SELECT strftime('%Y-%m-%d', datetime(start_ts/1000, 'unixepoch', 'localtime')) as day, 
                    SUM(end_ts - start_ts) / 1000 as duration
             FROM events 
             WHERE start_ts >= ?1 AND start_ts <= ?2
             GROUP BY day"
        )?;

        let mut data = serde_json::Map::new();
        let rows = stmt.query_map([start_ts, end_ts], |row| Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?)))?;
        for r in rows.filter_map(|r| r.ok()) {
            data.insert(r.0, serde_json::json!(r.1));
        }

        Ok(serde_json::Value::Object(data))
    }
}
