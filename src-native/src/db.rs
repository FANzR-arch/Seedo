/*
[INPUT]  : Activity Data (Process Name, Window Title, URL, Duration)
[OUTPUT] : SQLite Database File (`seedo.db`)
[POS]    : Persistence Layer
[DECISION]: 使用 Rusqlite 库直连 SQLite，表结构包含 generated column 计算 duration，索引优化查询。
*/
use rusqlite::{params, Connection, Result};
use std::path::Path;
use chrono::Local;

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

        Ok(Database { conn })
    }

    pub fn insert_activity(&self, process: &str, title: &str, url: Option<&str>, start: i64, end: i64) -> Result<()> {
        self.conn.execute(
            "INSERT INTO activities (process_name, window_title, url, start_time, end_time)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![process, title, url, start, end],
        )?;
        Ok(())
    }

    pub fn get_today_stats(&self) -> Result<serde_json::Value> {
        let now = Local::now();
        let start_of_day = now.date_naive().and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp();

        let mut stmt = self.conn.prepare(
            "SELECT process_name, SUM(duration) as total_seconds
             FROM activities
             WHERE start_time >= ?1
             GROUP BY process_name
             ORDER BY total_seconds DESC"
        )?;

        let rows = stmt.query_map([start_of_day], |row| {
             Ok((
                row.get::<_, String>(0)?,
                row.get::<_, i64>(1)?
            ))
        })?;

        let mut stats = Vec::new();
        for row in rows {
            let (name, duration) = row?;
            stats.push(serde_json::json!({
                "processName": name, // Keep camelCase for frontend compatibility
                "duration": duration
            }));
        }

        Ok(serde_json::json!(stats))
    }
}
