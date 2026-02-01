/*
[INPUT]  ：rusqlite, serde_json
[OUTPUT] ：SQLite Database Manager
[POS]    ：Data Persistence Layer
[DECISION]：Use Rusqlite bounded mode for simple, synchronous SQLite access. Store aggregated stats in JSON for flexible schema.
*/
use rusqlite::{params, Connection, Result};
use chrono::{Local, TimeZone, Datelike};
use serde::{Deserialize, Serialize};
use tauri::AppHandle;
use tauri::Manager;

#[derive(Debug, Serialize, Deserialize)]
pub struct Event {
    pub id: Option<i64>,
    pub source: String,
    pub start_ts: i64,
    pub end_ts: i64,
    pub app_or_domain: String,
    pub title: String,
    pub url: Option<String>,
    pub path: Option<String>,
    pub page_type: Option<String>,
    pub is_redacted: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Segment {
    pub id: Option<i64>,
    pub start_ts: i64,
    pub end_ts: i64,
    pub title: String,
    pub category_id: Option<String>,
    pub confidence: f32,
    pub attribution_rule: Option<String>,
    pub event_ids: Vec<i64>,
}

#[derive(Debug, Clone)]
pub struct TaskRule {
    pub id: i64,
    pub rule_type: String, // 'domain', 'keyword', 'url_pattern'
    pub pattern: String,
    pub task_title: String,
    pub category_id: Option<String>,
    pub priority: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OfflineTag {
    pub id: String,
    pub label: String,
    pub emoji: String,
    pub color: String,
    pub is_builtin: bool,}

pub struct DbManager {
    path: String,
}

impl DbManager {
    pub fn new(app: &AppHandle) -> Self {
        let app_dir = app.path().app_data_dir().expect("failed to get app data dir");
        let path = app_dir.join("seedo.db");
        // Ensure dir exists
        if !app_dir.exists() {
            std::fs::create_dir_all(&app_dir).expect("failed to create app data dir");
        }
        
        let manager = Self { 
            path: path.to_string_lossy().to_string() 
        };
        manager.init().expect("failed to init db");
        manager
    }

    pub(crate) fn connect(&self) -> Result<Connection> {
        Connection::open(&self.path)
    }

    pub fn init(&self) -> Result<()> {
        let conn = self.connect()?;
        
        conn.execute(
            "CREATE TABLE IF NOT EXISTS events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                source TEXT NOT NULL,
                start_ts INTEGER NOT NULL,
                end_ts INTEGER NOT NULL,
                app_or_domain TEXT NOT NULL,
                title TEXT NOT NULL,
                url TEXT,
                path TEXT,
                is_redacted INTEGER DEFAULT 0,
                created_at INTEGER DEFAULT (cast(strftime('%s','now') as int))
            )",
            [],
        )?;

        // Migration: Attempt to add path column if it doesn't exist (e.g. old DB)
        // Parse error to ignore 'duplicate column name'
        let _ = conn.execute("ALTER TABLE events ADD COLUMN path TEXT", []);
        
        // Migration: Add page_type column for browser tracking enhancements
        let _ = conn.execute("ALTER TABLE events ADD COLUMN page_type TEXT DEFAULT 'unknown'", []);

        // Indexes
        let _ = conn.execute("CREATE INDEX IF NOT EXISTS idx_events_start_ts ON events(start_ts DESC)", []);
        let _ = conn.execute("CREATE INDEX IF NOT EXISTS idx_events_source_start_ts ON events(source, start_ts DESC)", []);
        
        // Categories table
        conn.execute(
            "CREATE TABLE IF NOT EXISTS categories (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                color TEXT NOT NULL,
                icon TEXT,
                icon_type TEXT DEFAULT 'emoji',
                icon_value TEXT DEFAULT '📦'
            )",
            [],
        )?;
        
        // Insert default "Unclassified" category if not exists
        conn.execute(
            "INSERT OR IGNORE INTO categories (id, name, color, icon_type, icon_value) 
             VALUES ('Unclassified', '未分类', '#94a3b8', 'emoji', '📦')",
            [],
        )?;
        
        // Insert "Offline" category
        conn.execute(
            "INSERT OR IGNORE INTO categories (id, name, color, icon_type, icon_value) 
             VALUES ('Offline', '离座活动', '#9CA3AF', 'emoji', '⏸️')",
            [],
        )?;
        
        // Category rules table (app_or_domain -> category_id mapping)
        conn.execute(
            "CREATE TABLE IF NOT EXISTS category_rules (
                app_or_domain TEXT PRIMARY KEY,
                category_id TEXT NOT NULL,
                FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
            )",
            [],
        )?;
        
        // Ensure no orphaned rules exist on startup
        conn.execute("DELETE FROM category_rules WHERE category_id NOT IN (SELECT id FROM categories)", [])?;
        
        // [NEW v4.4] Offline Tags logic
        conn.execute(
            "CREATE TABLE IF NOT EXISTS offline_tags (
                id TEXT PRIMARY KEY,
                label TEXT NOT NULL,
                emoji TEXT NOT NULL,
                color TEXT NOT NULL,
                is_builtin INTEGER DEFAULT 0,
                created_at INTEGER DEFAULT (cast(strftime('%s','now') as int))
            )",
            [],
        )?;

        // [NEW] Run v4.3 Migration (Schema Upgrade)
        // Make sure to commit existing transaction if any (none here, execute is auto-commit in bounded mode)
        crate::migration::upgrade_db(&conn)?;

        // [NEW v4.4] Seed default rules if empty
        self.seed_default_rules(&conn)?;
        self.seed_offline_tags(&conn)?;
        
        // [NEW v4.4] Force rename legacy categories to Chinese (Cleanup)
        // This ensures "Dev" becomes "开发" even for existing users.
        let _ = conn.execute("UPDATE categories SET name = '开发' WHERE id = 'Dev' OR name = 'Dev'", []);
        let _ = conn.execute("UPDATE categories SET name = '工作' WHERE id = 'Work' OR name = 'Work'", []);
        let _ = conn.execute("UPDATE categories SET name = '娱乐' WHERE id = 'Entertainment' OR name = 'Entertainment'", []);
        let _ = conn.execute("UPDATE categories SET name = '社交' WHERE id = 'Social' OR name = 'Social'", []);
        let _ = conn.execute("UPDATE categories SET name = '其他' WHERE id = 'Other' OR name = 'Other'", []);
        let _ = conn.execute("UPDATE categories SET name = '未分类' WHERE id = 'Unclassified' OR name = 'Unclassified'", []);
        
        Ok(())
    }

    pub fn seed_default_rules(&self, conn: &Connection) -> Result<()> {
        // Check if system rules exist
        let count: i64 = conn.query_row("SELECT COUNT(*) FROM category_rules WHERE is_user_defined = 0", [], |row| row.get(0)).unwrap_or(0);
        
        if count == 0 {
            // Seed defaults with Chinese Category Names
            // (Process Name, Category Name)
            let defaults = vec![
                ("Code.exe", "开发"), ("idea64.exe", "开发"), ("devenv.exe", "开发"), ("WindowsTerminal.exe", "开发"),
                ("cursor.exe", "开发"), ("git.exe", "开发"), ("node.exe", "开发"), 
                
                ("chrome.exe", "工作"), ("msedge.exe", "工作"), ("Slack.exe", "工作"), ("Teams.exe", "工作"), ("Zoom.exe", "工作"),
                ("Lark.exe", "工作"), ("Feishu.exe", "工作"), ("WeChat.exe", "工作"), ("DingTalk.exe", "工作"),
                
                ("Spotify.exe", "娱乐"), ("steam.exe", "娱乐"), ("Discord.exe", "社交"),
                ("PotPlayerMicro64.exe", "娱乐"), ("VLC.exe", "娱乐")
            ];

            let mut stmt = conn.prepare(
                "INSERT INTO category_rules (app_or_domain, category_id, is_user_defined) 
                 VALUES (?1, ?2, 0)
                 ON CONFLICT(app_or_domain) DO NOTHING"
            )?;

            for (name, cat) in defaults {
                // Ensure Category Exists (Upsert with Chinese name if needed, but categories usually exist from init)
                 conn.execute(
                    "INSERT INTO categories (id, name, color, icon_type, icon_value) 
                     VALUES (?1, ?1, '#cbd5e1', 'emoji', '📦')
                     ON CONFLICT(id) DO UPDATE SET name=excluded.name",
                    params![cat]
                )?;

                stmt.execute(params![name, cat])?;
            }
        }
        Ok(())
    }

    pub fn seed_offline_tags(&self, conn: &Connection) -> Result<()> {
        let count: i64 = conn.query_row("SELECT COUNT(*) FROM offline_tags", [], |row| row.get(0)).unwrap_or(0);
        
        if count == 0 {
            // (id, label, emoji, color)
            let defaults = vec![
                ("rest", "休息", "🛌", "#a7f3d0"),
                ("meeting", "会议", "💬", "#fbcfe8"),
                ("food", "吃饭", "🍽️", "#fde68a"),
                ("exercise", "健身", "🏃", "#bfdbfe"),
                ("phone", "手机", "📱", "#fef3c7"),
                ("thinking", "思考", "💡", "#e0e7ff"),
                ("commute", "通勤", "🚗", "#cbd5e1"),
                ("study", "学习", "📚", "#d8b4fe"),
            ];

            let mut stmt = conn.prepare(
                "INSERT INTO offline_tags (id, label, emoji, color, is_builtin) 
                 VALUES (?1, ?2, ?3, ?4, 1)"
            )?;

            for (id, label, emoji, color) in defaults {
                stmt.execute(params![id, label, emoji, color])?;
            }
        }
        Ok(())
    }

    pub fn get_offline_tags(&self) -> Result<Vec<OfflineTag>> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare("SELECT id, label, emoji, color, is_builtin FROM offline_tags ORDER BY created_at")?;
        
        let iter = stmt.query_map([], |row| {
             Ok(OfflineTag {
                 id: row.get(0)?,
                 label: row.get(1)?,
                 emoji: row.get(2)?,
                 color: row.get(3)?,
                 is_builtin: row.get::<_, i32>(4)? != 0,
             })
        })?;
        
        let tags: Vec<OfflineTag> = iter.filter_map(|r| r.ok()).collect();
        Ok(tags)
    }

    pub fn add_offline_tag(&self, label: String, emoji: String, color: String) -> Result<()> {
        let conn = self.connect()?;
        // ID generation: timestamp based
        let id = format!("custom_{}", chrono::Local::now().timestamp_millis());
        
        conn.execute(
            "INSERT INTO offline_tags (id, label, emoji, color, is_builtin) VALUES (?1, ?2, ?3, ?4, 0)",
            params![id, label, emoji, color]
        )?;
        Ok(())
    }

    pub fn delete_offline_tag(&self, id: String) -> Result<()> {
        let conn = self.connect()?;
        conn.execute("DELETE FROM offline_tags WHERE id = ?1 AND is_builtin = 0", params![id])?;
        Ok(())
    }
    
    pub fn update_offline_event_tag(&self, event_id: i64, new_tag_id: String) -> Result<()> {
        let conn = self.connect()?;
        // Fetch tag info to update title
        let tag_label: String = conn.query_row(
            "SELECT label FROM offline_tags WHERE id = ?1", 
            params![new_tag_id], 
            |row| row.get(0)
        ).unwrap_or(new_tag_id.clone());

        conn.execute(
            "UPDATE events SET app_or_domain = ?1, title = ?2 WHERE id = ?3 AND source = 'offline'",
            params![new_tag_id, format!("Offline: {}", tag_label), event_id]
        )?;
        Ok(())
    }

    pub fn get_offline_activities(&self, date_str: &str) -> Result<Vec<serde_json::Value>> {
        let date = chrono::NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
            .unwrap_or_else(|_| Local::now().date_naive());
        let start_ts = date.and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();
        let next_day = date.succ_opt().unwrap().and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();

        let conn = self.connect()?;
        let mut stmt = conn.prepare(
            "SELECT e.id, e.start_ts, e.end_ts, (e.end_ts - e.start_ts)/1000 as duration, 
                    e.app_or_domain, 
                    COALESCE(t.label, e.app_or_domain) as label,
                    COALESCE(t.emoji, '⏸️') as emoji,
                    COALESCE(t.color, '#9CA3AF') as color
             FROM events e
             LEFT JOIN offline_tags t ON e.app_or_domain = t.id
             WHERE e.source = 'offline' AND e.start_ts >= ?1 AND e.start_ts < ?2
             ORDER BY e.start_ts DESC"
        )?;

        let iter = stmt.query_map([start_ts, next_day], |row| {
             Ok(serde_json::json!({
                 "id": row.get::<_, i64>(0)?,
                 "start_ts": row.get::<_, i64>(1)?,
                 "end_ts": row.get::<_, i64>(2)?,
                 "duration": row.get::<_, i64>(3)?,
                 "tag_id": row.get::<_, String>(4)?,
                 "label": row.get::<_, String>(5)?,
                 "emoji": row.get::<_, String>(6)?,
                 "color": row.get::<_, String>(7)?
             }))
        })?;

        let list: Vec<serde_json::Value> = iter.filter_map(|r| r.ok()).collect();
        Ok(list)
    }

    
    pub fn get_categories(&self) -> Result<Vec<serde_json::Value>> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare("SELECT id, name, color, icon, icon_type, icon_value FROM categories ORDER BY name")?;
        
        let cats_iter = stmt.query_map([], |row| {
            Ok(serde_json::json!({
                "id": row.get::<_, String>(0)?,
                "name": row.get::<_, String>(1)?,
                "color": row.get::<_, String>(2)?,
                "icon": row.get::<_, Option<String>>(3)?.unwrap_or_default(),
                "iconType": row.get::<_, String>(4)?,
                "iconValue": row.get::<_, String>(5)?
            }))
        })?;
        
        let cats: Vec<serde_json::Value> = cats_iter.filter_map(|r| r.ok()).collect();
        Ok(cats)
    }
    
    pub fn save_categories(&self, categories: Vec<serde_json::Value>) -> Result<()> {
        let mut conn = self.connect()?;
        let tx = conn.transaction()?;
        
        // 1. Collect IDs that should exist
        let mut new_ids = Vec::new();

        // 2. UPSERT existing/new categories
        {
            let mut stmt = tx.prepare(
                "INSERT INTO categories (id, name, color, icon, icon_type, icon_value) 
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6) 
                 ON CONFLICT(id) DO UPDATE SET 
                    name=excluded.name, 
                    color=excluded.color, 
                    icon=excluded.icon, 
                    icon_type=excluded.icon_type, 
                    icon_value=excluded.icon_value"
            )?;

            for cat in &categories {
                let id = cat.get("id").and_then(|v| v.as_str()).unwrap_or("");
                let name = cat.get("name").and_then(|v| v.as_str()).unwrap_or("");
                
                if !id.is_empty() && !name.is_empty() {
                    new_ids.push(id.to_string());
                    
                    let color = cat.get("color").and_then(|v| v.as_str()).unwrap_or("#ffffff");
                    let icon = cat.get("icon").and_then(|v| v.as_str()).unwrap_or("");
                    let icon_type = cat.get("iconType").and_then(|v| v.as_str()).unwrap_or("emoji");
                    let icon_value = cat.get("iconValue").and_then(|v| v.as_str()).unwrap_or("📦");
                    
                    stmt.execute(params![id, name, color, icon, icon_type, icon_value])?;
                }
            }
        }

        // 3. Delete categories that are no longer in the list
        // Safest approach: query all IDs, check if in new_ids, delete if not.
        {
            let mut id_stmt = tx.prepare("SELECT id FROM categories")?;
            let existing_ids: Vec<String> = id_stmt.query_map([], |row| row.get(0))?
                .filter_map(|r| r.ok())
                .collect();

            let mut delete_stmt = tx.prepare("DELETE FROM categories WHERE id = ?")?;
            for existing_id in existing_ids {
                if !new_ids.contains(&existing_id) {
                    delete_stmt.execute(params![existing_id])?;
                }
            }
        }

        // 4. Cleanup orphaned rules
        tx.execute("DELETE FROM category_rules WHERE category_id NOT IN (SELECT id FROM categories)", [])?;
        
        tx.commit()?;
        Ok(())
    }
    
    pub fn set_category_rule(&self, app_or_domain: &str, category_id: &str) -> Result<()> {
        let conn = self.connect()?;
        conn.execute(
            "INSERT INTO category_rules (app_or_domain, category_id, is_user_defined) VALUES (?1, ?2, 1)
             ON CONFLICT(app_or_domain) DO UPDATE SET category_id = excluded.category_id, is_user_defined = 1",
            params![app_or_domain, category_id],
        )?;
        Ok(())
    }


    pub fn insert_events_batch(&self, events: &Vec<Event>) -> Result<usize> {
        let mut conn = self.connect()?;
        let tx = conn.transaction()?;
        let mut count = 0;

        {
            let mut stmt = tx.prepare(
                "INSERT INTO events (source, start_ts, end_ts, app_or_domain, title, url, path, page_type, is_redacted)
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
    
    /// Get detailed activities for a specific date (includes url and page_type)
    /// Returns up to 1000 activities ordered by start time (newest first)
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
             LIMIT 1000"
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

    // [NEW] Task 3.1 AI Data Source - Smart Aggregation
    pub fn get_activities_for_ai(&self, date_str: &str) -> Result<serde_json::Value> {
        let date = chrono::NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
            .unwrap_or_else(|_| Local::now().date_naive());
            
        let start_ts = date.and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();
        let next_day = date.succ_opt().unwrap().and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();

        let conn = self.connect()?;
        let mut stmt = conn.prepare(
            "SELECT app_or_domain, (end_ts - start_ts) / 1000 as duration, title, url, page_type, COALESCE(r.category_id, 'Unclassified') as category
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

        // Map: AppName -> (Category, TotalDuration, PagesMap)
        // PagesMap: Title -> (Duration, Url, PageType)
        let mut app_map: std::collections::HashMap<String, (String, i64, std::collections::HashMap<String, (i64, Option<String>, Option<String>)>)> = std::collections::HashMap::new();

        for r in rows {
            if let Ok((app, dur, title, url, ptype, cat)) = r {
                let entry = app_map.entry(app.clone()).or_insert((cat, 0, std::collections::HashMap::new()));
                entry.1 += dur; // Add to total duration of app
                
                // Aggregate pages by Title
                if !title.is_empty() {
                    let page_entry = entry.2.entry(title.clone()).or_insert((0, url, ptype));
                    page_entry.0 += dur; // Add to duration of specific page/title
                }
            }
        }

        // Convert to Final JSON
        let mut result = Vec::new();
        for (app, (cat, total, pages_map)) in app_map {
            // Sort pages by duration
            let mut pages: Vec<serde_json::Value> = pages_map.into_iter().map(|(title, (dur, url, ptype))| {
                serde_json::json!({
                    "title": title,
                    "duration": dur,
                    "url": url,
                    "page_type": ptype
                })
            }).collect();
            
            // Sort pages: Descending duration
            pages.sort_by(|a, b| {
                let da = a["duration"].as_i64().unwrap_or(0);
                let db = b["duration"].as_i64().unwrap_or(0);
                db.cmp(&da)
            });
            
            // Keep top 10 pages per app to avoid token overflow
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

        // Sort apps by duration
        result.sort_by(|a, b| {
            let dur_a = a["duration"].as_i64().unwrap_or(0);
            let dur_b = b["duration"].as_i64().unwrap_or(0);
            dur_b.cmp(&dur_a)
        });

        // Limit to top 20 apps
        if result.len() > 20 {
            result.truncate(20);
        }

        Ok(serde_json::Value::Array(result))
    }
    
    // Debug Helper


    // Statistics: Today's aggregated data
    pub fn get_today_stats(&self) -> Result<serde_json::Value> {
        let now = Local::now();
        let today_start = now.date_naive().and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();
        
        let conn = self.connect()?;
        
        // Debug: Show sample events
        println!("[DB] get_today_stats: Checking events table...");
        let mut debug_stmt = conn.prepare(
            "SELECT DISTINCT e.app_or_domain FROM events e WHERE e.start_ts >= ?1 LIMIT 5"
        )?;
        let apps: Vec<String> = debug_stmt.query_map([today_start], |row| row.get(0))?.filter_map(|r| r.ok()).collect();
        println!("[DB] Sample app_or_domain values in events: {:?}", apps);
        
        // Get per-app stats with category info
        // [MODIFIED] Group all offline events into 'Offline Activity' and 'Offline' category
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
            let app_name: String = row.get(0)?;
            let category: String = row.get(2)?;
            println!("[DB] Query result: app='{}', category='{}'", app_name, category);
            
            Ok(serde_json::json!({
                "process_name": app_name,
                "total_duration": row.get::<_, i64>(1)?,
                "category": row.get::<_, String>(2)?,
                "path": row.get::<_, Option<String>>(3)?
            }))
        })?;
        
        let stats: Vec<serde_json::Value> = stats_iter.filter_map(|r| r.ok()).collect();

        // Aggregate categories from stats
        let mut categories_map: std::collections::HashMap<String, i64> = std::collections::HashMap::new();
        for s in &stats {
            if let (Some(cat), Some(dur)) = (s.get("category").and_then(|v| v.as_str()), s.get("total_duration").and_then(|v| v.as_i64())) {
                *categories_map.entry(cat.to_string()).or_insert(0) += dur;
            }
        }
        
        // Get hourly distribution with category breakdown
        let mut hourly: Vec<serde_json::Value> = (0..24)
            .map(|i| serde_json::json!({"hour": i, "label": format!("{}:00", i), "Unclassified": 0}))
            .collect();
        
        // Query hourly with category info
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
                    let current = obj.get(&category)
                        .and_then(|v| v.as_i64())
                        .unwrap_or(0);
                    obj.insert(category, serde_json::json!(current + duration));
                }
            }
        }
        
        let total: i64 = stats.iter()
            .filter_map(|s| s.get("total_duration").and_then(|v| v.as_i64()))
            .sum();
        
        
        // Calculate Total Run Time (Wall Clock Span) from Today Start
        let mut stmt_run_time = conn.prepare(
            "SELECT MIN(e.start_ts), MAX(e.end_ts) 
             FROM events e 
             WHERE e.start_ts >= ?1 AND e.source IN ('desktop', 'offline', 'web')"
        )?;
        
        let mut total_run_time = 0;
        let run_time_iter = stmt_run_time.query_map([today_start], |row| {
             let min_ts: Option<i64> = row.get(0)?;
             let max_ts: Option<i64> = row.get(1)?;
             if let (Some(min), Some(max)) = (min_ts, max_ts) {
                 Ok((max - min) / 1000)
             } else {
                 Ok(0)
             }
        })?;
        
        if let Some(Ok(rt)) = run_time_iter.into_iter().next() {
            total_run_time = rt;
        }

        


        Ok(serde_json::json!({
            "stats": stats,
            "categories": categories_map,
            "hourly": hourly,
            "total": total,
            "total_run_time": total_run_time
        }))
    }

    pub fn get_stats_by_date(&self, date_str: &str) -> Result<serde_json::Value> {
        let date = chrono::NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
            .unwrap_or_else(|_| Local::now().date_naive());
            
        let start_ts = date.and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();
        // End of the day is start of next day for logic, but here we just need start_ts for filtering >= start
        // Wait, get_today_stats filters >= start_ts. For a specific historical date, we need >= start AND < end (next day).
        let next_day = date.succ_opt().unwrap().and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();

        let conn = self.connect()?;
        
        // 1. App Stats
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

        // 2. Category Map
        let mut categories_map: std::collections::HashMap<String, i64> = std::collections::HashMap::new();
        for s in &stats {
            if let (Some(cat), Some(dur)) = (s.get("category").and_then(|v| v.as_str()), s.get("total_duration").and_then(|v| v.as_i64())) {
                *categories_map.entry(cat.to_string()).or_insert(0) += dur;
            }
        }
        
        // 3. Hourly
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
                    let current = obj.get(&category)
                        .and_then(|v| v.as_i64())
                        .unwrap_or(0);
                    obj.insert(category, serde_json::json!(current + duration));
                }
            }
        }
        
        let total: i64 = stats.iter()
            .filter_map(|s| s.get("total_duration").and_then(|v| v.as_i64()))
            .sum();
        
        // Calculate Total Run Time (Wall Clock Span)
        let mut stmt_run_time = conn.prepare(
            "SELECT MIN(e.start_ts), MAX(e.end_ts) 
             FROM events e 
             WHERE e.start_ts >= ?1 AND e.start_ts < ?2 AND e.source IN ('desktop', 'offline', 'web')"
        )?;
        
        let mut total_run_time = 0;
        let run_time_iter = stmt_run_time.query_map([start_ts, next_day], |row| {
             let min_ts: Option<i64> = row.get(0)?;
             let max_ts: Option<i64> = row.get(1)?;
             if let (Some(min), Some(max)) = (min_ts, max_ts) {
                 Ok((max - min) / 1000)
             } else {
                 Ok(0)
             }
        })?;
        
        if let Some(Ok(rt)) = run_time_iter.into_iter().next() {
            total_run_time = rt;
        }

        Ok(serde_json::json!({
            "stats": stats,
            "categories": categories_map,
            "hourly": hourly,
            "total": total,
            "total_run_time": total_run_time
        }))
    }

    pub fn get_stats_by_range(&self, range: &str, anchor_date: Option<String>) -> Result<serde_json::Value> {
        let now = Local::now();
        
        let anchor = if let Some(d_str) = anchor_date {
             if let Ok(naive) = chrono::NaiveDate::parse_from_str(&d_str, "%Y-%m-%d") {
                 naive.and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap()
             } else {
                 now
             }
        } else {
             now
        };

        let (start_ts, _) = match range {
            "week" => {
                let weekday = anchor.weekday().num_days_from_monday();
                let start_naive = (anchor - chrono::Duration::days(weekday as i64))
                    .date_naive().and_hms_opt(0, 0, 0).unwrap();
                // Safe conversion: if 00:00:00 is invalid in Local, fall back to anchor
                let start = start_naive.and_local_timezone(Local).single().unwrap_or(anchor);
                
                let end = start + chrono::Duration::days(6) + chrono::Duration::hours(23) + chrono::Duration::minutes(59) + chrono::Duration::seconds(59);
                (start.timestamp_millis(), end.timestamp_millis())
            },
            "month" => {
                // 1. Get 1st of current month
                let start_naive = anchor.date_naive().with_day(1).unwrap()
                     .and_hms_opt(0, 0, 0).unwrap();
                let start_dt = start_naive.and_local_timezone(Local).single().unwrap_or(anchor);
                
                // 2. Get 1st of NEXT month (safely, starting from day 1)
                let next_month_naive = if anchor.month() == 12 {
                    anchor.date_naive().with_day(1).unwrap().with_year(anchor.year() + 1).unwrap().with_month(1).unwrap()
                } else {
                    anchor.date_naive().with_day(1).unwrap().with_month(anchor.month() + 1).unwrap()
                };
                
                // 3. Days in month
                let days_in_month = next_month_naive.signed_duration_since(anchor.date_naive().with_day(1).unwrap()).num_days();
                
                let end_dt = start_dt + chrono::Duration::days(days_in_month - 1) + chrono::Duration::hours(23) + chrono::Duration::minutes(59) + chrono::Duration::seconds(59);
                (start_dt.timestamp_millis(), end_dt.timestamp_millis())
            },
            "year" => {
                let start_naive = anchor.date_naive().with_month(1).unwrap().with_day(1).unwrap()
                    .and_hms_opt(0, 0, 0).unwrap();
                let start = start_naive.and_local_timezone(Local).single().unwrap_or(anchor);

                let end_naive = anchor.date_naive().with_month(12).unwrap().with_day(31).unwrap()
                    .and_hms_opt(23, 59, 59).unwrap();
                let end = end_naive.and_local_timezone(Local).single().unwrap_or(anchor);
                
                (start.timestamp_millis(), end.timestamp_millis())
            },
            // Default to the specific day
            _ => {
                 let start_naive = anchor.date_naive().and_hms_opt(0, 0, 0).unwrap();
                 let start = start_naive.and_local_timezone(Local).single().unwrap_or(anchor);
                 
                 let end_naive = anchor.date_naive().and_hms_opt(23, 59, 59).unwrap();
                 let end = end_naive.and_local_timezone(Local).single().unwrap_or(anchor);
                 
                 (start.timestamp_millis(), end.timestamp_millis())
            }
        };

        let conn = self.connect()?;

        // 1. Total & App Stats with category info
        // [Fix] Include 'web' source to ensure all data is aggregated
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
        let total: i64 = stats.iter()
            .filter_map(|s| s.get("total_duration").and_then(|v| v.as_i64()))
            .sum();

        // 3. Category Map (Derived from stats)
        let mut categories_map: std::collections::HashMap<String, i64> = std::collections::HashMap::new();
        for s in &stats {
            if let (Some(cat), Some(dur)) = (s.get("category").and_then(|v| v.as_str()), s.get("total_duration").and_then(|v| v.as_i64())) {
                *categories_map.entry(cat.to_string()).or_insert(0) += dur;
            }
        }

        // 4. Trend Analysis
        // We need to fetch all events and aggregate in Rust to ensure timezone correctness
        // Update: Join category rules to get breakdowns
        // 4. Trend Analysis
        // Update: Join category rules to get breakdowns, include 'web' source
        let mut stmt = conn.prepare(
            "SELECT e.start_ts, e.end_ts, 
                    CASE WHEN e.source='offline' THEN 'Offline' ELSE COALESCE(r.category_id, 'Unclassified') END as category
             FROM events e
             LEFT JOIN category_rules r ON e.app_or_domain = r.app_or_domain
             WHERE e.start_ts >= ?1 AND e.source IN ('desktop', 'offline', 'web') 
             ORDER BY e.start_ts ASC"
        )?;
        
        let events_iter = stmt.query_map([start_ts], |row| {
            Ok((
                row.get::<_, i64>(0)?, 
                row.get::<_, i64>(1)?,
                row.get::<_, String>(2)?
            ))
        })?;

        // Use a BTreeMap to keep keys sorted
        use std::collections::BTreeMap;
        use std::collections::HashMap;
        let mut trend_map: BTreeMap<String, HashMap<String, i64>> = BTreeMap::new();

        // Initialize trend keys based on range
        match range {
            "week" => {
                 let weekday = anchor.weekday().num_days_from_monday() as i64;
                 let start_date = anchor - chrono::Duration::days(weekday);
                 for i in 0..7 {
                     let d = start_date + chrono::Duration::days(i);
                     trend_map.insert(d.format("%Y-%m-%d").to_string(), HashMap::new());
                 }
            },
            "month" => {
                let start_month = anchor.date_naive().with_day(1).unwrap();
                let days_in_month = if anchor.month() == 12 {
                    31
                } else {
                    // Fix: Ensure we work with day 1 before changing month to avoid "Feb 30" panics
                    let next_month_start = anchor.date_naive()
                        .with_day(1).expect("Day 1 always exists")
                        .with_month(anchor.month() + 1).expect("Next month should exist");
                    
                    next_month_start.signed_duration_since(start_month).num_days()
                };

                for i in 1..=days_in_month {
                    if let Some(d) = anchor.date_naive().with_day(i as u32) {
                         trend_map.insert(d.format("%Y-%m-%d").to_string(), HashMap::new());
                    }
                }
            },
            "year" => {
                // Show months 01 to 12 of the anchor year
                for i in 1..=12 {
                     trend_map.insert(format!("{:04}-{:02}", anchor.year(), i), HashMap::new());
                }
            },
            _ => {
                // Single day, maybe hourly breakdown for trend? 
                // Or just separate "day" logic.
                // For now, if range is not one of above, trend map might be just that day?
                trend_map.insert(anchor.format("%Y-%m-%d").to_string(), HashMap::new());
            }
        }
        
        for event in events_iter.filter_map(|r| r.ok()) {
            let dt = Local.timestamp_millis_opt(event.0).single().unwrap_or(now);
            let duration = (event.1 - event.0) / 1000;
            let category = event.2;
            
            let key = match range {
                "year" => dt.format("%Y-%m").to_string(),
                _ => dt.format("%Y-%m-%d").to_string(),
            };
            
            // Integrate into map
             let day_buckets = trend_map.entry(key).or_insert_with(HashMap::new);
             *day_buckets.entry(category).or_insert(0) += duration;
        }

        // Convert Map to Vec for frontend with custom labels
        let trend: Vec<serde_json::Value> = trend_map.into_iter().map(|(key, cats_map)| {
            let label = match range {
                "week" => {
                    // key is YYYY-MM-DD
                    if let Ok(date) = chrono::NaiveDate::parse_from_str(&key, "%Y-%m-%d") {
                        match date.weekday() {
                            chrono::Weekday::Mon => "周一",
                            chrono::Weekday::Tue => "周二",
                            chrono::Weekday::Wed => "周三",
                            chrono::Weekday::Thu => "周四",
                            chrono::Weekday::Fri => "周五",
                            chrono::Weekday::Sat => "周六",
                            chrono::Weekday::Sun => "周日",
                        }.to_string()
                    } else {
                        key.clone()
                    }
                },
                "month" => {
                    // key is YYYY-MM-DD, we want "01", "02"
                     if let Ok(date) = chrono::NaiveDate::parse_from_str(&key, "%Y-%m-%d") {
                        format!("{:02}", date.day())
                    } else {
                        key.clone()
                    }
                },
                "year" => {
                    // key is YYYY-MM, we want "1月", "12月"
                    // Parse loosely
                    if let Ok(year_month) = chrono::NaiveDate::parse_from_str(&format!("{}-01", key), "%Y-%m-%d") {
                        format!("{}月", year_month.month())
                    } else {
                        key.clone()
                    }
                },
                _ => key.clone()
            };

            // Calculate daily total
            let total_day: i64 = cats_map.values().sum();
            
            // Construct JSON object: { label: "...", total: 100, "Dev": 50, ... }
            let mut json_obj = serde_json::Map::new();
            json_obj.insert("label".to_string(), serde_json::json!(label));
            json_obj.insert("total".to_string(), serde_json::json!(total_day));
            
            for (cat, dur) in cats_map {
                json_obj.insert(cat, serde_json::json!(dur));
            }

            serde_json::Value::Object(json_obj)
        }).collect();

        Ok(serde_json::json!({
            "stats": stats,
            "categories": categories_map,
            "trend": trend,
            "hourly": [], // Not needed for range view usually
            "total": total
        }))
    }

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

        let rows = stmt.query_map([start_ts, end_ts], |row| {
             Ok((
                 row.get::<_, String>(0)?,
                 row.get::<_, i64>(1)?
             ))
        })?;

        let mut data = serde_json::Map::new();
        for r in rows.filter_map(|r| r.ok()) {
            data.insert(r.0, serde_json::json!(r.1));
        }

        Ok(serde_json::Value::Object(data))
    }

    pub fn submit_offline_activity(&self, start_ts: i64, duration_secs: i64, label: String) -> Result<()> {
        let conn = self.connect()?;
        let end_ts = start_ts + duration_secs * 1000;
        
        conn.execute(
             "INSERT INTO events (source, start_ts, end_ts, app_or_domain, title, url, path, is_redacted)
              VALUES ('offline', ?1, ?2, ?3, ?4, NULL, NULL, 0)",
             params![start_ts, end_ts, label, format!("Offline: {}", label)]
        )?;
        Ok(())
    }

    // ==================================================================================
    //  Aggregation Engine (v4.3)
    // ==================================================================================

    pub fn aggregate_segments(&self, start_ts: i64, end_ts: i64) -> Result<Vec<Segment>> {
        let conn = self.connect()?;
        
        let mut stmt = conn.prepare(
            "SELECT id, start_ts, end_ts, app_or_domain, title, url 
             FROM events 
             WHERE start_ts >= ?1 AND start_ts < ?2 
             AND source IN ('desktop', 'web')
             ORDER BY start_ts ASC"
        )?;
        
        let events: Vec<(i64, i64, i64, String, String, Option<String>)> = stmt
            .query_map([start_ts, end_ts], |row| {
                Ok((
                    row.get(0)?, row.get(1)?, row.get(2)?,
                    row.get(3)?, row.get(4)?, row.get(5)?
                ))
            })?
            .filter_map(|r| r.ok())
            .collect();
        
        let task_rules = self.load_task_rules()?;
        
        // Sliding Window
        let mut segments = Vec::new();
        let mut current_segment: Option<Segment> = None;
        
        for (event_id, event_start, event_end, app, title, url) in events {
            let matched_rule = self.match_rule(&app, url.as_deref(), &title, &task_rules);
            
            let should_merge = if let Some(ref curr) = current_segment {
                let time_gap = event_start - curr.end_ts;
                let same_task = matched_rule.as_ref()
                    .map(|r| Some(&r.task_title) == Some(&curr.title))
                    .unwrap_or(false);
                
                if let Some(_) = matched_rule {
                    same_task && time_gap < 10 * 60 * 1000
                } else {
                    curr.title.contains(&app) && time_gap < 5 * 60 * 1000
                }
            } else {
                false
            };
            
            if should_merge {
                if let Some(ref mut curr) = current_segment {
                    curr.end_ts = event_end;
                    curr.event_ids.push(event_id);
                }
            } else {
                if let Some(seg) = current_segment.take() {
                    segments.push(seg);
                }
                
                let (task_title, category, rule_id, confidence) = if let Some(rule) = matched_rule {
                    (rule.task_title.clone(), rule.category_id.clone(), 
                     Some(rule.id.to_string()), 1.0)
                } else {
                    (app.clone(), None, None, 0.5)
                };
                
                current_segment = Some(Segment {
                    id: None,
                    start_ts: event_start,
                    end_ts: event_end,
                    title: task_title,
                    category_id: category,
                    confidence,
                    attribution_rule: rule_id,
                    event_ids: vec![event_id],
                });
            }
        }
        
        if let Some(seg) = current_segment {
            segments.push(seg);
        }
        
        self.save_segments(&segments)?;
        Ok(segments)
    }

    fn match_rule(&self, app: &str, url: Option<&str>, title: &str, rules: &[TaskRule]) -> Option<TaskRule> {
        for rule in rules {
            let matched = match rule.rule_type.as_str() {
                "domain" | "app" => app.eq_ignore_ascii_case(&rule.pattern),
                "keyword" => {
                    let combined = format!("{} {}", app, title);
                    combined.to_lowercase().contains(&rule.pattern.to_lowercase())
                },
                "url_pattern" => {
                    if let Some(u) = url {
                        u.contains(&rule.pattern)
                    } else {
                        false
                    }
                },
                _ => false
            };
            
            if matched {
                return Some(rule.clone());
            }
        }
        None
    }

    fn load_task_rules(&self) -> Result<Vec<TaskRule>> {
        let conn = self.connect()?;
        let stmt = conn.prepare(
            "SELECT id, rule_type, pattern, task_title, category_id, priority 
             FROM task_rules 
             ORDER BY priority DESC, created_at DESC"
        );
        
        match stmt {
            Ok(mut s) => {
                let rules = s.query_map([], |row| {
                    Ok(TaskRule {
                        id: row.get(0)?,
                        rule_type: row.get(1)?,
                        pattern: row.get(2)?,
                        task_title: row.get(3)?,
                        category_id: row.get(4)?,
                        priority: row.get(5)?,
                    })
                })?
                .filter_map(|r| r.ok())
                .collect();
                Ok(rules)
            },
            Err(_) => Ok(Vec::new()),
        }
    }

    fn save_segments(&self, segments: &[Segment]) -> Result<()> {
        let mut conn = self.connect()?;
        let tx = conn.transaction()?;
        
        // In a real scenario, we might want to clear existing segments in this range first
        // But for MVP we append (and rely on frontend or periodic cleanup)
        // Or better: DELETE FROM segments WHERE start_ts >= min AND start_ts <= max?
        // Let's implement delete for idempotency of this specific aggregation run
        if let (Some(first), Some(last)) = (segments.first(), segments.last()) {
             tx.execute("DELETE FROM segments WHERE start_ts >= ?1 AND start_ts <= ?2", 
                params![first.start_ts, last.end_ts])?;
        }

        for seg in segments {
            tx.execute(
                "INSERT INTO segments 
                 (start_ts, end_ts, title, category_id, confidence, attribution_rule) 
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![seg.start_ts, seg.end_ts, &seg.title, 
                        &seg.category_id, seg.confidence, &seg.attribution_rule]
            )?;
            
            let segment_id = tx.last_insert_rowid();
            
            for event_id in &seg.event_ids {
                tx.execute(
                    "INSERT INTO segment_events (segment_id, event_id) VALUES (?1, ?2)",
                    params![segment_id, event_id]
                )?;
            }
        }
        
        tx.commit()?;
        Ok(())
    }
}

// ==================================================================================
//  v4.4 Smart Review & Auto-Attribution
// ==================================================================================

#[derive(Debug, Serialize, Deserialize)]
pub struct DailyPlan {
    pub id: String,
    pub date: String,
    pub content: String,
    pub status: String,
    pub created_at: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct DailySummary {
    pub id: Option<i64>,
    pub date: String,
    pub content: String,
    pub score: i32,
    pub keywords: String,
    pub created_at: Option<i64>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AttributionRule {
    pub id: String,
    pub name: String,
    pub category: String,
    pub priority: i32,
    pub match_criteria: String, // JSON String
    pub is_system: bool,
}

impl DbManager {
    pub fn save_daily_plan(&self, date: String, content: String) -> Result<DailyPlan> {
        let conn = self.connect()?;
        let id = uuid::Uuid::new_v4().to_string();
        
        conn.execute(
            "INSERT INTO daily_plans (id, date, content, status) 
             VALUES (?1, ?2, ?3, 'active')
             ON CONFLICT(date) DO UPDATE SET 
                content=excluded.content,
                updated_at=CURRENT_TIMESTAMP",
            params![id, date, content],
        )?;
        
        self.get_daily_plan(&date).map(|opt| opt.expect("Plan should exist"))
    }

    // --- AI Daily Summary ---
    pub fn save_daily_summary(&self, date: String, content: String, score: i32, keywords: String) -> Result<DailySummary> {
        let conn = self.connect()?;
        
        conn.execute(
            "INSERT INTO daily_summaries (date, content, score, keywords) 
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(date) DO UPDATE SET 
                content=excluded.content,
                score=excluded.score,
                keywords=excluded.keywords,
                created_at=(cast(strftime('%s','now') as int))",
            params![date, content, score, keywords],
        )?;

        // Fetch back to return complete object
        self.get_daily_summary(&date).map(|opt| opt.expect("Summary should exist"))
    }
    
    pub fn get_daily_summary(&self, date: &str) -> Result<Option<DailySummary>> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare("SELECT id, date, content, score, keywords, created_at FROM daily_summaries WHERE date = ?1")?;
        
        let mut rows = stmt.query_map([date], |row| {
             Ok(DailySummary {
                id: row.get(0)?,
                date: row.get(1)?,
                content: row.get(2)?,
                score: row.get(3)?,
                keywords: row.get(4)?,
                created_at: row.get(5)?,
             })
        })?;
        
        if let Some(row) = rows.next() {
            Ok(Some(row?))
        } else {
            Ok(None)
        }
    }

    // --- History Review Calendar Support (v1.1.0) ---

    pub fn get_daily_review_composite(&self, date: &str) -> Result<serde_json::Value> {
        let plan = self.get_daily_plan(date)?;
        let summary = self.get_daily_summary(date)?;
        
        Ok(serde_json::json!({
            "date": date,
            "plan": plan,
            "summary": summary
        }))
    }

    pub fn get_monthly_review_stats(&self, year: i32, month: i32) -> Result<Vec<serde_json::Value>> {
        let start_date = chrono::NaiveDate::from_ymd_opt(year, month as u32, 1).unwrap();
        let next_month = if month == 12 {
            chrono::NaiveDate::from_ymd_opt(year + 1, 1, 1).unwrap()
        } else {
             chrono::NaiveDate::from_ymd_opt(year, (month + 1) as u32, 1).unwrap()
        };
        
        let start_ts = start_date.and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();
        let end_ts = next_month.and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();

        let conn = self.connect()?;

        // 1. Get Days with Activity (Events)
        let mut stmt_events = conn.prepare(
            "SELECT DISTINCT strftime('%Y-%m-%d', datetime(start_ts/1000, 'unixepoch', 'localtime')) as day 
             FROM events 
             WHERE start_ts >= ?1 AND start_ts < ?2"
        )?;
        let activity_days: std::collections::HashSet<String> = stmt_events.query_map([start_ts, end_ts], |row| row.get(0))?
            .filter_map(|r| r.ok())
            .collect();

        // 2. Get Days with AI Summary
        // Note: daily_summaries stores date as 'YYYY-MM-DD' string
        let start_str = start_date.format("%Y-%m-%d").to_string();
        let end_str = next_month.format("%Y-%m-%d").to_string();
        
        let mut stmt_summaries = conn.prepare(
            "SELECT date, score FROM daily_summaries WHERE date >= ?1 AND date < ?2"
        )?;
        let summary_map: std::collections::HashMap<String, i32> = stmt_summaries.query_map([start_str, end_str], |row| {
             Ok((row.get::<_, String>(0)?, row.get::<_, i32>(1)?))
        })?
        .filter_map(|r| r.ok())
        .collect();

        // 3. Get Days with Intention (Plan)
        // Note: daily_plans stores date as 'YYYY-MM-DD' string
        // Re-prepare statement (simplest)
        let mut stmt_plans = conn.prepare(
            "SELECT date FROM daily_plans WHERE date >= ?1 AND date < ?2"
        )?;
        let plan_days: std::collections::HashSet<String> = stmt_plans.query_map([start_date.format("%Y-%m-%d").to_string(), next_month.format("%Y-%m-%d").to_string()], |row| row.get(0))?
            .filter_map(|r| r.ok())
            .collect();


        // 4. Merge
        let mut result = Vec::new();
        let days_in_month = next_month.signed_duration_since(start_date).num_days();

        for i in 0..days_in_month {
            let d = start_date + chrono::Duration::days(i);
            let d_str = d.format("%Y-%m-%d").to_string();
            
            let has_activity = activity_days.contains(&d_str);
            let has_summary = summary_map.contains_key(&d_str);
            let has_plan = plan_days.contains(&d_str);
            let score = summary_map.get(&d_str).cloned().unwrap_or(0);
            
            if has_activity || has_summary || has_plan {
                result.push(serde_json::json!({
                    "date": d_str,
                    "has_activity": has_activity,
                    "has_summary": has_summary,
                    "has_plan": has_plan,
                    "score": score
                }));
            }
        }

        Ok(result)
    }

    pub fn get_daily_plan(&self, date: &str) -> Result<Option<DailyPlan>> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare("SELECT id, date, content, status, created_at FROM daily_plans WHERE date = ?1")?;
        
        let mut rows = stmt.query_map([date], |row| {
            Ok(DailyPlan {
                id: row.get(0)?,
                date: row.get(1)?,
                content: row.get(2)?,
                status: row.get(3)?,
                created_at: row.get(4)?,
            })
        })?;
        
        if let Some(row) = rows.next() {
            Ok(Some(row?))
        } else {
            Ok(None)
        }
    }
    
    // --- Attribution Rules ---

    pub fn create_rule(&self, name: String, category: String, priority: i32, match_criteria: String) -> Result<AttributionRule> {
        let conn = self.connect()?;
        let id = uuid::Uuid::new_v4().to_string();
        
        conn.execute(
            "INSERT INTO attribution_rules (id, name, category, priority, match_criteria, is_system) 
             VALUES (?1, ?2, ?3, ?4, ?5, 0)",
            params![id, name, category, priority, match_criteria],
        )?;
        
        Ok(AttributionRule {
            id,
            name,
            category,
            priority,
            match_criteria,
            is_system: false,
        })
    }

    pub fn update_rule(&self, id: String, name: Option<String>, category: Option<String>, priority: Option<i32>, match_criteria: Option<String>) -> Result<()> {
        let conn = self.connect()?;
        
        // Dynamic update is tricky with rusqlite without building string, simplified for MVP:
        // Using explicit updates usually better but verbose.
        // Let's assume frontend sends full object or we fetch first. 
        // For efficiency, let's just use COALESCE in SQL if possible or just multiple statements.
        // Actually, simplest is to fetch, merge, save. But here we just take params.
        
        if let Some(n) = name {
            conn.execute("UPDATE attribution_rules SET name = ?1 WHERE id = ?2", params![n, id])?;
        }
        if let Some(c) = category {
            conn.execute("UPDATE attribution_rules SET category = ?1 WHERE id = ?2", params![c, id])?;
        }
        if let Some(p) = priority {
            conn.execute("UPDATE attribution_rules SET priority = ?1 WHERE id = ?2", params![p, id])?;
        }
        if let Some(m) = match_criteria {
            conn.execute("UPDATE attribution_rules SET match_criteria = ?1 WHERE id = ?2", params![m, id])?;
        }
        
        Ok(())
    }

    pub fn delete_rule(&self, id: String) -> Result<()> {
        let conn = self.connect()?;
        conn.execute("DELETE FROM attribution_rules WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn get_attribution_rules(&self) -> Result<Vec<AttributionRule>> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare("SELECT id, name, category, priority, match_criteria, is_system FROM attribution_rules ORDER BY priority DESC")?;
        
        let rules_iter = stmt.query_map([], |row| {
            Ok(AttributionRule {
                id: row.get(0)?,
                name: row.get(1)?,
                category: row.get(2)?,
                priority: row.get(3)?,
                match_criteria: row.get(4)?,
                is_system: row.get(5)?,
            })
        })?;
        
        let rules: Vec<AttributionRule> = rules_iter.filter_map(|r| r.ok()).collect();
        Ok(rules)
    }

    // High-Level Calculation
    pub fn get_stats_with_attribution(&self, date_str: &str) -> Result<serde_json::Value> {
        let date = chrono::NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
            .unwrap_or_else(|_| Local::now().date_naive());
            
        let start_ts = date.and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();
        // End of the day is start of next day for logic
        let next_day = date.succ_opt().unwrap().and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();

        let conn = self.connect()?;
        
        // 1. App Stats with Category Lookup
        // We use LEFT JOIN to get the category directly from category_rules table
        // This leverages the new simplified schema where rules are direct "App -> Category" mappings
        let mut stmt = conn.prepare(
            "SELECT e.app_or_domain, SUM(e.end_ts - e.start_ts) / 1000 as total_duration, 
                    COALESCE(r.category_id, 'Unclassified') as category,
                    MAX(e.path) as path
             FROM events e
             LEFT JOIN category_rules r ON e.app_or_domain = r.app_or_domain
             WHERE e.start_ts >= ?1 AND e.start_ts < ?2 AND e.source IN ('desktop', 'offline', 'web')
             GROUP BY e.app_or_domain 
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

        // 2. Category Map
        let mut categories_map: std::collections::HashMap<String, i64> = std::collections::HashMap::new();
        for s in &stats {
            if let (Some(cat), Some(dur)) = (s.get("category").and_then(|v| v.as_str()), s.get("total_duration").and_then(|v| v.as_i64())) {
                *categories_map.entry(cat.to_string()).or_insert(0) += dur;
            }
        }
        
        // 3. Hourly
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
                    let current = obj.get(&category)
                        .and_then(|v| v.as_i64())
                        .unwrap_or(0);
                    obj.insert(category, serde_json::json!(current + duration));
                }
            }
        }
        
        let total: i64 = stats.iter()
            .filter_map(|s| s.get("total_duration").and_then(|v| v.as_i64()))
            .sum();

        // Calculate Total Run Time (Wall Clock Span)
        let mut stmt_run_time = conn.prepare(
            "SELECT MIN(e.start_ts), MAX(e.end_ts) 
             FROM events e 
             WHERE e.start_ts >= ?1 AND e.start_ts < ?2 AND e.source IN ('desktop', 'offline', 'web')"
        )?;
        
        let mut total_run_time = 0;
        let run_time_iter = stmt_run_time.query_map([start_ts, next_day], |row| {
             let min_ts: Option<i64> = row.get(0)?;
             let max_ts: Option<i64> = row.get(1)?;
             if let (Some(min), Some(max)) = (min_ts, max_ts) {
                 Ok((max - min) / 1000)
             } else {
                 Ok(0)
             }
        })?;
        
        if let Some(Ok(rt)) = run_time_iter.into_iter().next() {
            total_run_time = rt;
        }
        
        Ok(serde_json::json!({
            "stats": stats,
            "categories": categories_map,
            "hourly": hourly,
            "total": total,
            "total_run_time": total_run_time
        }))
    }
    pub fn debug_insert_fake_data(&self) -> Result<()> {
        let now = chrono::Local::now();
        let today = now.date_naive().and_hms_opt(0, 0, 0).unwrap();
        let start_of_day = today.and_local_timezone(chrono::Local).unwrap().timestamp_millis();
        
        // 1. 15:00 - 16:30 Rest (90 mins)
        // 15 hours * 3600 * 1000
        let t1 = start_of_day + 15 * 3600 * 1000;
        self.submit_offline_activity(t1, 90 * 60, "rest".to_string())?;

        // 2. 10:00 - 10:15 Phone
        let t2 = start_of_day + 10 * 3600 * 1000;
        self.submit_offline_activity(t2, 15 * 60, "phone".to_string())?;

        // 3. 12:00 - 12:30 Food
        let t3 = start_of_day + 12 * 3600 * 1000;
        self.submit_offline_activity(t3, 30 * 60, "food".to_string())?;
        
        // 4. 14:00 - 14:20 Thinking
        let t4 = start_of_day + 14 * 3600 * 1000;
        self.submit_offline_activity(t4, 20 * 60, "thinking".to_string())?;

        Ok(()) 
    }

    // Clear offline activities for today (or all)
    pub fn clear_offline_activities(&self) -> Result<()> {
        let conn = self.connect()?;
        conn.execute("DELETE FROM events WHERE source = 'offline'", [])?;
        Ok(())
    }

    pub fn delete_offline_activity(&self, id: i64) -> Result<()> {
        let conn = self.connect()?;
        conn.execute("DELETE FROM events WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn update_offline_activity(&self, id: i64, tag_id: String, start_ts: i64, duration_secs: i64) -> Result<()> {
        let conn = self.connect()?;
        let end_ts = start_ts + duration_secs * 1000;
        let title = format!("Offline: {}", tag_id);
        conn.execute(
            "UPDATE events SET app_or_domain = ?1, title = ?2, start_ts = ?3, end_ts = ?4 WHERE id = ?5",
            params![tag_id, title, start_ts, end_ts, id]
        )?;
        Ok(())
    }
}
