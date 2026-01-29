/*
[INPUT]  : `data/db.json` (Legacy JSON Array or Object)
[OUTPUT] : SQLite `activities` Table
[POS]    : Migration Utility
[DECISION]: 使用 Value 进行弱类型解析，兼容 `title` / `windowTitle` 等字段差异，避免因单条数据损坏导致整体失败。
*/
use log::{info, error};
use std::fs;
use std::path::Path;
use std::sync::{Arc, Mutex};
use crate::db::Database;

pub fn migrate(db: &Arc<Mutex<Database>>, json_path: &str) -> std::io::Result<usize> {
    let path = Path::new(json_path);
    if !path.exists() {
        return Ok(0);
    }

    info!("[Migration] Found legacy DB: {}", json_path);
    let content = fs::read_to_string(path)?;
    
    // Parse to generic Value first
    let root: serde_json::Value = match serde_json::from_str(&content) {
        Ok(v) => v,
        Err(e) => {
            error!("[Migration] Failed to parse JSON structure: {}", e);
            return Ok(0);
        }
    };

    let activities = if let Some(arr) = root.get("activities").and_then(|v| v.as_array()) {
        arr
    } else if let Some(arr) = root.as_array() {
        // Direct array format support
        arr
    } else {
        error!("[Migration] 'activities' field not found or not an array.");
        return Ok(0);
    };

    // Import categories if present
    let db_lock = db.lock().unwrap();
    if let Some(cats) = root.get("categories").and_then(|v| v.as_object()) {
        info!("[Migration] Importing {} categories...", cats.len());
        for (process, cat_val) in cats {
            if let Some(cat_str) = cat_val.as_str() {
                 let _ = db_lock.upsert_app_category(process, cat_str);
            }
        }
    }

    info!("[Migration] Migrating {} activity records...", activities.len());
    let mut count = 0;
    
    let mut skipped = 0;
    for (idx, record) in activities.iter().enumerate() {
        // Flexible field extraction
        let process_name = record.get("processName").or(record.get("app")).and_then(|v| v.as_str());
        let mut window_title = record.get("windowTitle").or(record.get("title")).and_then(|v| v.as_str()).unwrap_or("");
        
        // Fix for "null" title
        if window_title == "null" { window_title = ""; }

        let duration = record.get("duration").and_then(|v| v.as_i64()).unwrap_or(0);
        
        // Flexible Date Parsing
        let start_time_str = record.get("startTime").and_then(|v| v.as_str());
        
        if process_name.is_none() || start_time_str.is_none() {
            skipped += 1;
            continue;
        }

        let start_time_ts = match chrono::DateTime::parse_from_rfc3339(start_time_str.unwrap()) {
             Ok(dt) => dt.timestamp(),
             Err(_) => {
                 // Try loose parsing if needed, or just skip
                 skipped += 1;
                 continue;
             },
        };

        // Also import category per item if categories dict was missing
        if let Some(cat) = record.get("category").and_then(|v| v.as_str()) {
             // Only update if not "Unclassified"? No, update anyway.
             // But map insert is better. Here just ignore for perf, relying on category map?
             // Seedo logic: App-level category > Record-level category cache. 
             // Let's upsert for now to be safe.
             let _ = db_lock.upsert_app_category(process_name.unwrap(), cat);
        }
        
        let path = record.get("path").and_then(|v| v.as_str());
        if let Some(p) = path {
            if !p.is_empty() {
                 let _ = db_lock.upsert_app_path(process_name.unwrap(), p);
            }
        }

        let end_time = start_time_ts + duration;

        if let Err(e) = db_lock.insert_activity(
            process_name.unwrap(),
            window_title,
            None,        // url (legacy data doesn't have URLs)
            None,        // page_type (NEW: legacy data doesn't have page type)
            start_time_ts,
            end_time,
        ) {
            error!("[Migration] Insert error at index {}: {}", idx, e);
        } else {
            count += 1;
        }
    }

    info!("[Migration] Migrated {} records (Skipped {} bad records).", count, skipped);
    
    // Rename old file only if backup doesn't exist
    let backup_path = format!("{}.bak", json_path);
    // Explicitly overwrite or create unique backup? 
    // Let's force rename to ensure we don't migrate again on next boot
    let _ = fs::rename(path, &backup_path);
    info!("[Migration] Renamed {} to {}", json_path, backup_path);

    Ok(count)
}
