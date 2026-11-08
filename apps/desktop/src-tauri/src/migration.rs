/*
[INPUT]  : `data/db.json` (Legacy or Excel Import)
[OUTPUT] : SQLite `events` Table
[POS]    : Migration Module
[DECISION]: Ported from src-native/legacy_import.rs. Uses serde_json::Value for flexible parsing.
*/
use tauri::Manager;
use std::fs;
use std::path::Path;
use crate::db::{DbManager, Event};
use chrono::DateTime;
use rusqlite::{Connection, params}; // [Updated]
use std::collections::HashMap; // [Added]

pub fn upgrade_db(conn: &mut Connection) -> rusqlite::Result<()> {
    let version: i32 = conn.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    
    // Version 2: Seedo v4.3 features (metadata + segments + rules)
    if version < 2 {
        let tx = conn.transaction()?; // [NEW] Transaction Protection
        println!("[Database] Upgrading to version 2 (v4.3 Schema)...");
        
        // 1. Add metadata to events (Ignore error if exists)
        let _ = tx.execute("ALTER TABLE events ADD COLUMN metadata TEXT", []);
        
        // 2. Create new tables
        tx.execute_batch(r#"
            CREATE TABLE IF NOT EXISTS segments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                start_ts INTEGER NOT NULL,
                end_ts INTEGER NOT NULL,
                title TEXT NOT NULL,
                category_id TEXT,
                confidence REAL DEFAULT 1.0,
                attribution_rule TEXT,
                created_at INTEGER DEFAULT (cast(strftime('%s','now') as int))
            );
            
            CREATE INDEX IF NOT EXISTS idx_segments_start_ts ON segments(start_ts DESC);
            CREATE INDEX IF NOT EXISTS idx_segments_category ON segments(category_id, start_ts DESC);
            
            CREATE TABLE IF NOT EXISTS segment_events (
                segment_id INTEGER NOT NULL,
                event_id INTEGER NOT NULL,
                PRIMARY KEY (segment_id, event_id),
                FOREIGN KEY (segment_id) REFERENCES segments(id) ON DELETE CASCADE,
                FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
            );
            
            CREATE TABLE IF NOT EXISTS task_rules (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                rule_type TEXT NOT NULL,
                pattern TEXT NOT NULL,
                task_title TEXT NOT NULL,
                category_id TEXT,
                priority INTEGER DEFAULT 0,
                created_by TEXT DEFAULT 'user',
                created_at INTEGER DEFAULT (cast(strftime('%s','now') as int))
            );
            
            CREATE INDEX IF NOT EXISTS idx_task_rules_pattern ON task_rules(pattern, priority DESC);
            
            PRAGMA user_version = 2;
        "#)?;
        
        tx.commit()?;
        println!("[Database] Upgrade to version 2 successful.");
    }

    // Version 3: Seedo v4.4 Smart Review (Plans & Attribution Rules)
    if version < 3 {
        let tx = conn.transaction()?;
        println!("[Database] Upgrading to version 3 (v4.4 Schema)...");

        tx.execute_batch(r#"
            CREATE TABLE IF NOT EXISTS daily_plans (
                id TEXT PRIMARY KEY,
                date TEXT NOT NULL UNIQUE,
                content TEXT,
                status TEXT DEFAULT 'active',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS attribution_rules (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                priority INTEGER DEFAULT 0,
                match_criteria TEXT NOT NULL,
                is_system BOOLEAN DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
            PRAGMA user_version = 3;
        "#)?;

        tx.commit()?;
        println!("[Database] Upgrade to version 3 successful.");
    }

    // Version 4: Seedo v4.5 Refactor (Smart Attribution)
    if version < 4 {
        let tx = conn.transaction()?;
        println!("[Database] Upgrading to version 4 (v4.5 Schema)...");
        
        // Add is_user_defined to category_rules
        // Default to 1 (true) for existing rules as they were likely created by user
        let _ = tx.execute("ALTER TABLE category_rules ADD COLUMN is_user_defined INTEGER DEFAULT 1", []);
        
        // Clear old attribution_rules table if it exists as we are moving to category_rules
        let _ = tx.execute("DROP TABLE IF EXISTS attribution_rules", []);
        let _ = tx.execute("PRAGMA user_version = 4", []);
        
        tx.commit()?;
        println!("[Database] Upgrade to version 4 successful.");
    }



    // Version 5: Merge Duplicate Categories (Fix for "Dev" vs "开发" IDs)
    if version < 5 {
        let tx = conn.transaction()?;
        println!("[Database] Upgrading to version 5 (Merge Duplicate Categories)...");
        
        // 1. Find duplicates by name
        let mut name_map: HashMap<String, Vec<String>> = HashMap::new();
        {
            let mut stmt = tx.prepare("SELECT id, name FROM categories")?;
            let rows = stmt.query_map([], |row| {
                Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
            })?;
            for r in rows.filter_map(|r| r.ok()) {
                name_map.entry(r.1).or_default().push(r.0);
            }
        }
        
        for (name, ids) in name_map {
            if ids.len() > 1 {
                println!("[Migration] Found duplicates for category '{}': {:?}", name, ids);
                let legacy_ids = vec!["Dev", "Work", "Social", "Entertainment", "Other", "Unclassified"];
                let mut target_id = ids[0].clone();
                for id in &ids {
                    if legacy_ids.contains(&id.as_str()) {
                        target_id = id.clone();
                        break;
                    }
                    if id != &name {
                        target_id = id.clone();
                    }
                }
                for id in ids {
                    if id != target_id {
                        println!("[Migration] Merging '{}' (delete) -> '{}' (keep)", id, target_id);
                        tx.execute("UPDATE category_rules SET category_id = ?1 WHERE category_id = ?2", params![target_id, id])?;
                        let _ = tx.execute("UPDATE segments SET category_id = ?1 WHERE category_id = ?2", params![target_id, id]);
                        tx.execute("DELETE FROM categories WHERE id = ?1", params![id])?;
                    }
                }
            }
        }
        let _ = tx.execute("PRAGMA user_version = 5", []);
        tx.commit()?;
        println!("[Database] Upgrade to version 5 successful.");
    }

    // Version 6: Features for AI Daily Summary
    if version < 6 {
        let tx = conn.transaction()?;
        println!("[Database] Upgrading to version 6 (Daily Summaries)...");
        
        tx.execute_batch(r#"
            CREATE TABLE IF NOT EXISTS daily_summaries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                date TEXT NOT NULL UNIQUE,
                content TEXT,
                score INTEGER,
                keywords TEXT,
                created_at INTEGER DEFAULT (cast(strftime('%s','now') as int))
            );
            
            PRAGMA user_version = 6;
        "#)?;
        
        tx.commit()?;
        println!("[Database] Upgrade to version 6 successful.");
    }

    if version < 7 {
        let tx = conn.transaction()?;
        tx.execute_batch(r#"
            CREATE TABLE IF NOT EXISTS agent_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT, agent TEXT NOT NULL, session_key TEXT NOT NULL,
                cwd TEXT, project TEXT, title TEXT, model TEXT, started_at INTEGER NOT NULL,
                last_event_at INTEGER NOT NULL, ended_at INTEGER, prompt_count INTEGER NOT NULL DEFAULT 0,
                source TEXT NOT NULL DEFAULT 'worklog-sync', UNIQUE(agent,session_key)
            );
            CREATE INDEX IF NOT EXISTS idx_agent_sessions_last ON agent_sessions(last_event_at);
            CREATE TABLE IF NOT EXISTS agent_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT NOT NULL UNIQUE,
                session_id INTEGER NOT NULL REFERENCES agent_sessions(id) ON DELETE CASCADE,
                kind TEXT NOT NULL, ts INTEGER NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_agent_events_session_ts ON agent_events(session_id,ts);
            CREATE INDEX IF NOT EXISTS idx_agent_events_ts ON agent_events(ts);
            PRAGMA user_version = 7;
        "#)?;
        tx.commit()?;
    }
    Ok(())
}

pub fn check_and_migrate_legacy_data(app: &tauri::AppHandle, db: &DbManager) {
    // [FIX] Use Tauri AppDataDir for production safety
    let app_dir = app.path().app_data_dir().expect("failed to get app data dir");
    let legacy_path = app_dir.join("db.json");

    if legacy_path.exists() {
        println!("[Migration] Found legacy DB at: {:?}", legacy_path);
        if let Ok(content) = fs::read_to_string(&legacy_path) {
            match migrate_content(db, &content) {
                Ok(count) => {
                    println!("[Migration] Successfully migrated {} records.", count);
                    // Rename to .bak
                    let new_name = legacy_path.with_extension("json.bak");
                    let _ = fs::rename(&legacy_path, &new_name);
                },
                Err(e) => eprintln!("[Migration] Failed to migrate: {}", e),
            }
        }
    } else {
        // [DEV BACKUP] Check dev path if AppData doesn't exist
        let dev_path = Path::new("data/db.json");
        if dev_path.exists() {
             println!("[Migration] Found dev legacy DB at: {:?}", dev_path);
             // ... same logic for dev migration if desired ...
        }
    }
}

fn migrate_content(db: &DbManager, content: &str) -> std::result::Result<usize, String> {
    let root: serde_json::Value = serde_json::from_str(content)
        .map_err(|e| format!("JSON parse error: {}", e))?;

    let activities = if let Some(arr) = root.get("activities").and_then(|v| v.as_array()) {
        arr
    } else if let Some(arr) = root.as_array() {
        arr
    } else {
        return Err("No 'activities' array found".to_string());
    };

    let mut events = Vec::new();
    let mut categories_to_save = Vec::new();

    // 1. Extract Activities
    for (_idx, record) in activities.iter().enumerate() {
         let process_name = record.get("processName")
            .or(record.get("app"))
            .and_then(|v| v.as_str());

        let mut title = record.get("windowTitle")
            .or(record.get("title"))
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
            
        if title == "null" { title = String::new(); }

        let duration = record.get("duration").and_then(|v| v.as_i64()).unwrap_or(0);
        let start_time_str = record.get("startTime").and_then(|v| v.as_str());
        
        if process_name.is_none() || start_time_str.is_none() {
            continue;
        }

        let start_ts = match DateTime::parse_from_rfc3339(start_time_str.unwrap()) {
            Ok(dt) => dt.timestamp_millis(),
            Err(_) => continue,
        };
        
        let end_ts = start_ts + (duration * 1000);
        let app_name = process_name.unwrap().to_string();

        // Check for category in record to build rules
        if let Some(cat) = record.get("category").and_then(|v| v.as_str()) {
             // We can't insert rules easily in batch here without IDs. 
             // But we can persist the rule later.
             // For now, let's just make sure the category exists.
             if cat != "Unclassified" {
                categories_to_save.push(serde_json::json!({
                    "id": cat,
                    "name": cat, // Use ID as name for import
                    "color": "#888888" // Default color
                }));
                // Rules need to be set separately. 
                // We'll trust the Dashboard to manage categories, 
                // but we SHOULD import the category association if possible.
                // The DB `insert_events_batch` does NOT take category.
                // It relies on `category_rules`.
                // So we must upsert rule: app -> category
                let _ = db.set_category_rule(&app_name, cat);
             }
        }

        events.push(Event {
            id: None,
            source: "desktop".to_string(),
            start_ts,
            end_ts,
            app_or_domain: app_name,
            title,
            url: None,
            path: None,
            page_type: None,
            is_redacted: false
        });
    }

    // 2. Import Categories (if present in root)
    if let Some(cats) = root.get("categories").and_then(|v| v.as_object()) {
        for (process, cat_val) in cats {
            if let Some(cat_str) = cat_val.as_str() {
                 let _ = db.set_category_rule(process, cat_str);
                 categories_to_save.push(serde_json::json!({
                    "id": cat_str,
                    "name": cat_str,
                    "color": "#888888"
                }));
            }
        }
    }
    
    // Save minimal category definitions so rules work
    if !categories_to_save.is_empty() {
        let _ = db.save_categories(categories_to_save);
    }

    println!("[Migration] Parsed {} events. Inserting...", events.len());
    
    // Batch insert (chunked to avoid SQLite limits if necessary, though 12k is fine)
    db.insert_events_batch(&events).map_err(|e: rusqlite::Error| e.to_string())
}
