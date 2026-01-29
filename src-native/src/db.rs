/*
[INPUT]  : Activity Data (Process Name, Window Title, URL, Duration)
[OUTPUT] : SQLite Database File (`seedo.db`)
[POS]    : Persistence Layer
[DECISION]: 使用 Rusqlite 库直连 SQLite，表结构包含 generated column 计算 duration，索引优化查询。
*/
use rusqlite::{params, Connection, Result};

use chrono::{Local, Datelike};

pub struct Database {
    conn: Connection,
}

impl Database {
    pub fn init(db_path: &str) -> Result<Self> {
        let conn = Connection::open(db_path)?;
        
        // 1. Create Activities Table
        conn.execute(
            "CREATE TABLE IF NOT EXISTS activities (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                process_name TEXT NOT NULL,
                window_title TEXT,
                url TEXT,
                start_time INTEGER NOT NULL,
                end_time INTEGER NOT NULL,
                duration INTEGER GENERATED ALWAYS AS (end_time - start_time) VIRTUAL,
                category_id TEXT,
                is_afk BOOLEAN DEFAULT 0
            )",
            [],
        )?;

        // 2. Add Indexes
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_time ON activities(start_time)",
            [],
        )?;
        
        // 3. Create Apps Metadata Table
        conn.execute(
            "CREATE TABLE IF NOT EXISTS apps (
                process_name TEXT PRIMARY KEY,
                display_name TEXT,
                icon_path TEXT,
                category_id TEXT
            )",
            [],
        )?;

        // 4. Add page_type column (backward compatible)
        let _ = conn.execute(
            "ALTER TABLE activities ADD COLUMN page_type TEXT DEFAULT 'unknown'",
            [],
        ); // Ignore error if column already exists

        Ok(Database { conn })
    }

    pub fn insert_activity(
        &self, 
        process: &str, 
        title: &str, 
        url: Option<&str>,
        page_type: Option<&str>,  // NEW
        start: i64, 
        end: i64
    ) -> Result<()> {
        self.conn.execute(
            "INSERT INTO activities (process_name, window_title, url, page_type, start_time, end_time)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![process, title, url, page_type.unwrap_or("unknown"), start, end],
        )?;
        Ok(())
    }

    pub fn upsert_app_category(&self, process: &str, category: &str) -> Result<()> {
        // Also update activities? Yes, for consistency. But usually we join on read.
        // However, updating app metadata is the source of truth.
        self.conn.execute(
            "INSERT INTO apps (process_name, category_id) VALUES (?1, ?2)
             ON CONFLICT(process_name) DO UPDATE SET category_id = ?2",
            params![process, category],
        )?;
        Ok(())
    }

    pub fn upsert_app_path(&self, process: &str, path: &str) -> Result<()> {
        self.conn.execute(
            "INSERT INTO apps (process_name, icon_path) VALUES (?1, ?2)
             ON CONFLICT(process_name) DO UPDATE SET icon_path = ?2",
            params![process, path],
        )?;
        Ok(())
    }

    pub fn get_stats_by_date(&self, date_str: &str) -> Result<serde_json::Value> {
        // Parse date_str "YYYY-MM-DD" to timestamp range
        let start_of_day = chrono::NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
            .unwrap_or(chrono::Local::now().date_naive())
            .and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp();
        
        let end_of_day = start_of_day + 86400;

        self.get_stats_internal(start_of_day, end_of_day)
    }

    pub fn get_today_stats(&self) -> Result<serde_json::Value> {
        let now = Local::now();
        let start_of_day = now.date_naive().and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp();
        // Today until now (or end of day)
        self.get_stats_internal(start_of_day, start_of_day + 86400 * 2) // Future buffer
    }

    // DRY Helper for daily stats
    fn get_stats_internal(&self, start_ts: i64, end_ts: i64) -> Result<serde_json::Value> {
        // 1. Stats List
        let mut stmt = self.conn.prepare(
            "SELECT a.process_name, SUM(a.duration) as total_seconds, COALESCE(apps.category_id, 'Unclassified'), apps.icon_path
             FROM activities a
             LEFT JOIN apps ON a.process_name = apps.process_name
             WHERE a.start_time >= ?1 AND a.start_time < ?2
             GROUP BY a.process_name
             ORDER BY total_seconds DESC"
        )?;

        let rows = stmt.query_map([start_ts, end_ts], |row| {
             Ok(serde_json::json!({
                "process_name": row.get::<_, String>(0)?,
                "total_duration": row.get::<_, i64>(1)?,
                "category": row.get::<_, String>(2)?,
                "path": row.get::<_, Option<String>>(3)?
            }))
        })?;

        let mut stats_list = Vec::new();
        let mut category_map: std::collections::HashMap<String, i64> = std::collections::HashMap::new();
        let mut total_duration = 0;

        for row in rows {
            let stat = row?;
            let duration = stat["total_duration"].as_i64().unwrap_or(0);
            let category = stat["category"].as_str().unwrap_or("Unclassified").to_string();
            
            total_duration += duration;
            *category_map.entry(category).or_insert(0) += duration;
            
            if stats_list.len() < 20 {
                stats_list.push(stat);
            }
        }

        // 2. Hourly Stats
        let mut hourly_stats: Vec<serde_json::Value> = (0..24).map(|h| {
            serde_json::json!({ "hour": h })
        }).collect();

        let mut hourly_stmt = self.conn.prepare(
            "SELECT 
                CAST(strftime('%H', datetime(start_time, 'unixepoch', 'localtime')) AS INTEGER) as hour,
                COALESCE(apps.category_id, 'Unclassified') as category,
                SUM(duration)
             FROM activities
             LEFT JOIN apps ON activities.process_name = apps.process_name
             WHERE start_time >= ?1 AND start_time < ?2
             GROUP BY hour, category"
        )?;

        let h_rows = hourly_stmt.query_map([start_ts, end_ts], |row| {
            Ok((
                row.get::<_, i32>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, i64>(2)?
            ))
        })?;

        for h_row in h_rows {
            let (hour, category, duration) = h_row?;
            if hour >= 0 && hour < 24 {
                if let Some(obj) = hourly_stats[hour as usize].as_object_mut() {
                    obj.insert(category, serde_json::Value::Number(duration.into()));
                }
            }
        }

        Ok(serde_json::json!({
            "stats": stats_list,
            "categories": category_map,
            "hourly": hourly_stats,
            "total": total_duration,
            "webCount": 0
        }))
    }

    pub fn get_stats_by_range(&self, range: &str) -> Result<serde_json::Value> {
        let now = Local::now();
        let start_time = match range {
            "week" => now.date_naive() - chrono::Duration::days(7),
            "month" => now.date_naive() - chrono::Duration::days(30),
            "year" => chrono::NaiveDate::from_ymd_opt(now.year(), 1, 1).unwrap(),
            _ => now.date_naive()
        }.and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp();
        
        let end_time = now.timestamp();

        // 1. Stats List
        let mut stmt = self.conn.prepare(
            "SELECT a.process_name, SUM(a.duration) as total_seconds, COALESCE(apps.category_id, 'Unclassified'), apps.icon_path
             FROM activities a
             LEFT JOIN apps ON a.process_name = apps.process_name
             WHERE a.start_time >= ?1
             GROUP BY a.process_name
             ORDER BY total_seconds DESC
             LIMIT 50"
        )?;

        let mut stats_list = Vec::new();
        let mut category_map: std::collections::HashMap<String, i64> = std::collections::HashMap::new();
        let rows = stmt.query_map([start_time], |row| {
             Ok(serde_json::json!({
                "process_name": row.get::<_, String>(0)?,
                "total_duration": row.get::<_, i64>(1)?,
                "category": row.get::<_, String>(2)?,
                "path": row.get::<_, Option<String>>(3)?
            }))
        })?;

        for row in rows {
            let stat = row?;
            let duration = stat["total_duration"].as_i64().unwrap_or(0);
            let category = stat["category"].as_str().unwrap_or("Unclassified").to_string();
            
            *category_map.entry(category).or_insert(0) += duration;
            stats_list.push(stat);
        }

        // 2. Trend (Daily or Monthly)
        // For 'year', group by month. For 'week'/'month', group by day.
        
        let mut trend = Vec::new();
        
        if range == "year" {
             // Group by Month (0-11)
            let mut trend_stmt = self.conn.prepare(
                "SELECT 
                    CAST(strftime('%m', datetime(start_time, 'unixepoch', 'localtime')) AS INTEGER) as month,
                    COALESCE(apps.category_id, 'Unclassified') as category,
                    SUM(duration)
                FROM activities
                LEFT JOIN apps ON activities.process_name = apps.process_name
                WHERE start_time >= ?1
                GROUP BY month, category"
            )?;
            
            // ... (Simplified: use frontend logic to fill gaps, just return raw points?)
            // Actually frontend expects: [{ label: 'Jan', Dev: 100, Work: 200 }, ...]
            // Let's build a map first.
            let mut month_map: std::collections::HashMap<i32, serde_json::Map<String, serde_json::Value>> = std::collections::HashMap::new();
            
            let t_rows = trend_stmt.query_map([start_time], |row| {
                Ok((row.get::<_, i32>(0)?, row.get::<_, String>(1)?, row.get::<_, i64>(2)?))
            })?;
            
            for r in t_rows {
                let (month, cat, dur) = r?; // month 01-12
                let idx = month - 1;
                let entry = month_map.entry(idx).or_insert_with(|| serde_json::Map::new());
                entry.insert(cat, serde_json::Value::Number(dur.into()));
            }

            let months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
            for (i, label) in months.iter().enumerate() {
                let mut obj = month_map.get(&(i as i32)).cloned().unwrap_or_else(|| serde_json::Map::new());
                obj.insert("label".to_string(), serde_json::Value::String(label.to_string()));
                trend.push(serde_json::Value::Object(obj));
            }

        } else {
             // Group by Date (YYYY-MM-DD)
             let mut trend_stmt = self.conn.prepare(
                "SELECT 
                    date(start_time, 'unixepoch', 'localtime') as day,
                    COALESCE(apps.category_id, 'Unclassified') as category,
                    SUM(duration)
                FROM activities
                LEFT JOIN apps ON activities.process_name = apps.process_name
                WHERE start_time >= ?1
                GROUP BY day, category"
            )?;
            
            let mut day_map: std::collections::HashMap<String, serde_json::Map<String, serde_json::Value>> = std::collections::HashMap::new();

            let t_rows = trend_stmt.query_map([start_time], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?, row.get::<_, i64>(2)?))
            })?;

            for r in t_rows {
                let (day, cat, dur) = r?;
                let entry = day_map.entry(day).or_insert_with(|| serde_json::Map::new());
                entry.insert(cat, serde_json::Value::Number(dur.into()));
            }

            // Fill gaps? The frontend might handle it, but better to be sequential.
            // Simplified: Just sort by keys and return
            let mut sorted_keys: Vec<_> = day_map.keys().cloned().collect();
            sorted_keys.sort();
            
            for key in sorted_keys {
                let mut obj = day_map.get(&key).cloned().unwrap();
                // Format label: "MM-DD" or "Weekday"
                // For now just use YYYY-MM-DD or simple date
                obj.insert("label".to_string(), serde_json::Value::String(key));
                trend.push(serde_json::Value::Object(obj));
            }
        }

        Ok(serde_json::json!({
            "stats": stats_list,
            "categories": category_map,
            "trend": trend,
            "total": category_map.values().sum::<i64>()
        }))
    }

    pub fn get_heatmap_stats(&self) -> Result<serde_json::Value> {
        let now = Local::now();
        let start_of_year = chrono::NaiveDate::from_ymd_opt(now.year(), 1, 1).unwrap()
            .and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp();

        let mut stmt = self.conn.prepare(
            "SELECT 
                date(start_time, 'unixepoch', 'localtime') as day,
                SUM(duration)
             FROM activities
             WHERE start_time >= ?1
             GROUP BY day"
        )?;

        let rows = stmt.query_map([start_of_year], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
        })?;

        let mut map = serde_json::Map::new();
        for r in rows {
            let (day, dur) = r?;
            map.insert(day, serde_json::Value::Number(dur.into()));
        }
        
        Ok(serde_json::Value::Object(map))
    }
}
