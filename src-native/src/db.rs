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
}
