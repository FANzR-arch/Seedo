/*
[INPUT]  : `data/db.json` (Legacy JSON Array)
[OUTPUT] : SQLite `activities` Table
[POS]    : Migration Utility
[DECISION]: 使用流式读取或分批处理以支持大文件。由于是单次迁移，直接读入内存解析较为简单（若文件 < 100MB）。
*/
use rusqlite::Result;
use serde::Deserialize;
use std::fs;
use std::path::Path;
use std::sync::{Arc, Mutex};
use crate::db::Database;

#[derive(Deserialize, Debug)]
struct LegacyActivity {
    app: String, // Was 'app' or 'processName'? Check legacy schema. Based on user snippet it looks like "app" or "name" or "path". 
                 // Wait, from the snippet `Q","path"`, it seems it's "name" or "processName". 
                 // Let's assume a broader struct to match possible legacy fields.
    processName: Option<String>,
    windowTitle: Option<String>,
    startTime: i64,
    duration: i64, // seconds
    // category: Option<String>, 
}

// Support alternative field names if needed
#[derive(Deserialize, Debug)]
struct LegacyRecord {
    // Schema from tracker.js v3:
    // { processName, windowTitle, startTime, duration }
    processName: String,
    windowTitle: Option<String>,
    startTime: i64,
    duration: i64,
}

pub fn migrate(db: &Arc<Mutex<Database>>, json_path: &str) -> std::io::Result<usize> {
    let path = Path::new(json_path);
    if !path.exists() {
        return Ok(0);
    }

    println!("[Migration] Found legacy DB: {}", json_path);
    let content = fs::read_to_string(path)?;
    
    // Legacy format is usually an array of objects
    let records: Vec<LegacyRecord> = match serde_json::from_str(&content) {
        Ok(data) => data,
        Err(e) => {
            eprintln!("[Migration] Failed to parse JSON: {}", e);
            return Ok(0);
        }
    };

    if records.is_empty() {
        return Ok(0);
    }

    let db_lock = db.lock().unwrap();
    let mut count = 0;
    
    // SQLite transaction for speed
    // db.rs needs to expose a transaction method or we just loop insert
    // Loop insert is fine for < 100k records if we wrap in transaction in db.rs, 
    // but insert_activity is single.
    // For now, simple loop. 
    for record in records {
        let end_time = record.startTime + record.duration;
        if let Err(e) = db_lock.insert_activity(
            &record.processName,
            record.windowTitle.as_deref().unwrap_or(""),
            None,
            record.startTime,
            end_time,
        ) {
            eprintln!("[Migration] Insert error: {}", e);
        } else {
            count += 1;
        }
    }

    println!("[Migration] Migrated {} records.", count);
    
    // Rename old file
    let backup_path = format!("{}.bak", json_path);
    fs::rename(path, backup_path)?;

    Ok(count)
}
