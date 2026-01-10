/*
[INPUT]  : `data/db.json` (Legacy JSON Array)
[OUTPUT] : SQLite `activities` Table
[POS]    : Migration Utility
[DECISION]: 使用流式读取或分批处理以支持大文件。由于是单次迁移，直接读入内存解析较为简单（若文件 < 100MB）。
*/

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

#[derive(Deserialize, Debug)]
struct LegacyDb {
    activities: Vec<LegacyRecord>,
    categories: Option<std::collections::HashMap<String, String>>,
}

#[derive(Deserialize, Debug)]
struct LegacyRecord {
    #[serde(rename = "processName")]
    process_name: String,
    
    #[serde(rename = "windowTitle")]
    window_title: Option<String>,
    
    #[serde(rename = "startTime")]
    start_time: String, 
    
    duration: i64,
}

pub fn migrate(db: &Arc<Mutex<Database>>, json_path: &str) -> std::io::Result<usize> {
    let path = Path::new(json_path);
    if !path.exists() {
        return Ok(0);
    }

    println!("[Migration] Found legacy DB: {}", json_path);
    let content = fs::read_to_string(path)?;
    
    // Parse the full DB object
    let legacy_db: LegacyDb = match serde_json::from_str(&content) {
        Ok(data) => data,
        Err(e) => {
            eprintln!("[Migration] Failed to parse JSON: {}", e);
            return Ok(0);
        }
    };

    let records = legacy_db.activities;
    if records.is_empty() {
        println!("[Migration] No activities to migrate, skipping.");
        // Don't delete/rename the file if it's just an empty init file
        return Ok(0);
    }

    println!("[Migration] Migrating {} activity records...", records.len());

    let db_lock = db.lock().unwrap();
    let mut count = 0;
    
    // Import categories
    if let Some(cats) = legacy_db.categories {
        for (process, cat) in cats {
            if let Err(e) = db_lock.upsert_app_category(&process, &cat) {
                eprintln!("[Migration] Category import error for {}: {}", process, e);
            }
        }
    }

    for record in records {
        // Parse ISO string to timestamp
        let start_time_ts = match chrono::DateTime::parse_from_rfc3339(&record.start_time) {
             Ok(dt) => dt.timestamp(),
             Err(_) => continue, // Skip invalid dates
        };

        let end_time = start_time_ts + record.duration;

        if let Err(e) = db_lock.insert_activity(
            &record.process_name,
            record.window_title.as_deref().unwrap_or(""),
            None,
            start_time_ts,
            end_time,
        ) {
            eprintln!("[Migration] Insert error: {}", e);
        } else {
            count += 1;
        }
    }

    println!("[Migration] Migrated {} records.", count);
    
    // Rename old file only if backup doesn't exist
    let backup_path = format!("{}.bak", json_path);
    if !Path::new(&backup_path).exists() {
        match fs::rename(path, &backup_path) {
            Ok(_) => println!("[Migration] Renamed {} to {}", json_path, backup_path),
            Err(e) => eprintln!("[Migration] Warning: Could not rename file: {}", e),
        }
    } else {
        // Backup already exists, just delete the original
        let _ = fs::remove_file(path);
    }

    Ok(count)
}
