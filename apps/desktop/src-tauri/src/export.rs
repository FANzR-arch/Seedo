/*
[INPUT]  : DbManager, time range, redact toggle
[OUTPUT] : Standardized JSON export package
[POS]    : Desktop Backend > Export Logic
[DECISION]: Provide one stable, tool-friendly JSON contract instead of a mode/format matrix.
*/
use crate::db::DbManager;
use chrono::Local;
use serde::Serialize;
use std::collections::HashMap;

#[derive(Debug, Serialize)]
pub struct ExportRange {
    pub preset: String,
    pub start_ts: i64,
    pub end_ts: i64,
    pub timezone: String,
}

#[derive(Debug, Serialize)]
pub struct ExportCategory {
    pub id: String,
    pub name: String,
    pub color: String,
}

#[derive(Debug, Serialize)]
pub struct ExportEvent {
    pub id: i64,
    pub start_ts: i64,
    pub end_ts: i64,
    /// Raw length of the stored record.
    pub duration_sec: i64,
    /// Part of the record inside the exported range.
    pub clipped_start_ts: i64,
    pub clipped_end_ts: i64,
    /// Seconds counted in the summary after overlap resolution (matches stats).
    pub effective_sec: i64,
    pub source: String,
    pub app_or_domain: String,
    pub title: Option<String>,
    pub url: Option<String>,
    pub page_type: String,
    pub category_id: String,
}

#[derive(Debug, Serialize)]
pub struct SummaryByCategory {
    pub category_id: String,
    pub duration_sec: i64,
}

#[derive(Debug, Serialize)]
pub struct SummaryByApp {
    pub app_or_domain: String,
    pub duration_sec: i64,
}

#[derive(Debug, Serialize)]
pub struct ExportSummary {
    pub event_count: usize,
    pub total_duration_sec: i64,
    pub by_category: Vec<SummaryByCategory>,
    pub by_app: Vec<SummaryByApp>,
}

#[derive(Debug, Serialize)]
pub struct StandardExportPackage {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub agent_sessions: Option<Vec<serde_json::Value>>,
    pub version: u32,
    pub exported_at: String,
    pub range: ExportRange,
    pub redact: bool,
    pub categories: Vec<ExportCategory>,
    pub events: Vec<ExportEvent>,
    pub summary: ExportSummary,
}

fn local_timezone_name() -> String {
    std::env::var("TZ").unwrap_or_else(|_| Local::now().offset().to_string())
}

pub fn export_standard_package(
    db: &DbManager,
    start_ts: i64,
    end_ts: i64,
    range_preset: &str,
    redact: bool,
) -> Result<String, String> {
    let conn = db.connect().map_err(|e| e.to_string())?;

    let mut category_stmt = conn
        .prepare("SELECT id, name, color FROM categories ORDER BY name ASC")
        .map_err(|e| e.to_string())?;
    let categories: Vec<ExportCategory> = category_stmt
        .query_map([], |row| {
            Ok(ExportCategory {
                id: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|row| row.ok())
        .collect();

    drop(category_stmt);
    drop(conn);

    // Events that overlap the range (cross-midnight rows included), classified
    // and overlap-resolved exactly like the overview. Summary totals use the
    // effective seconds so they match the stats page; `duration_sec` stays the
    // raw event length for tools that want the original record.
    let detailed = db
        .detailed_events_in_range(start_ts, end_ts)
        .map_err(|e| e.to_string())?;

    let mut events: Vec<ExportEvent> = detailed
        .into_iter()
        .map(|item| {
            let event = item.event;
            ExportEvent {
                id: event.id.unwrap_or_default(),
                start_ts: event.start_ts,
                end_ts: event.end_ts,
                duration_sec: ((event.end_ts - event.start_ts) / 1000).max(0),
                clipped_start_ts: item.clipped_start_ts,
                clipped_end_ts: item.clipped_end_ts,
                effective_sec: item.effective_sec,
                source: event.source,
                app_or_domain: event.app_or_domain,
                title: if redact { None } else { Some(event.title) },
                url: if redact { None } else { event.url },
                page_type: event.page_type.unwrap_or_else(|| "unknown".to_string()),
                category_id: item.category,
            }
        })
        .collect();
    events.sort_by(|a, b| a.start_ts.cmp(&b.start_ts).then_with(|| a.id.cmp(&b.id)));

    let mut by_category_map: HashMap<String, i64> = HashMap::new();
    let mut by_app_map: HashMap<String, i64> = HashMap::new();
    let mut total_duration_sec = 0_i64;

    for event in &events {
        if event.effective_sec <= 0 {
            continue;
        }
        total_duration_sec += event.effective_sec;
        *by_category_map
            .entry(event.category_id.clone())
            .or_insert(0) += event.effective_sec;
        *by_app_map
            .entry(event.app_or_domain.clone())
            .or_insert(0) += event.effective_sec;
    }

    let mut by_category: Vec<SummaryByCategory> = by_category_map
        .into_iter()
        .map(|(category_id, duration_sec)| SummaryByCategory {
            category_id,
            duration_sec,
        })
        .collect();
    by_category.sort_by(|a, b| {
        b.duration_sec
            .cmp(&a.duration_sec)
            .then_with(|| a.category_id.cmp(&b.category_id))
    });

    let mut by_app: Vec<SummaryByApp> = by_app_map
        .into_iter()
        .map(|(app_or_domain, duration_sec)| SummaryByApp {
            app_or_domain,
            duration_sec,
        })
        .collect();
    by_app.sort_by(|a, b| {
        b.duration_sec
            .cmp(&a.duration_sec)
            .then_with(|| a.app_or_domain.cmp(&b.app_or_domain))
    });

    let event_count = events.len();

    let package = StandardExportPackage {
        agent_sessions: {
            let summary = db.get_agent_summary(start_ts,end_ts,Local::now().timestamp_millis()).map_err(|e|e.to_string())?;
            let mut sessions = summary["sessions"].as_array().cloned().unwrap_or_default();
            if redact { for session in &mut sessions { if let Some(obj)=session.as_object_mut() {obj.remove("title");obj.remove("cwd");} } }
            if sessions.is_empty() {None} else {Some(sessions)}
        },
        version: 1,
        exported_at: Local::now().to_rfc3339(),
        range: ExportRange {
            preset: range_preset.to_string(),
            start_ts,
            end_ts,
            timezone: local_timezone_name(),
        },
        redact,
        categories,
        events,
        summary: ExportSummary {
            event_count,
            total_duration_sec,
            by_category,
            by_app,
        },
    };

    serde_json::to_string_pretty(&package).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use rusqlite::params;

    #[test]
    fn agent_export_is_optional_redacted_and_separate_from_user_totals() {
        let dir=std::env::temp_dir().join(format!("seedo-agent-export-{}",uuid::Uuid::new_v4()));
        let db=DbManager::new_for_test(dir.join("test.db").to_string_lossy().into());
        let now=Local::now().timestamp_millis();
        db.ingest_agent_events(&[serde_json::json!({"agent":"codex","session_id":"synthetic","event_id":"start","event":"prompt","ts":now-120_000,"cwd":"D:/Synthetic","title":"Example task"}),serde_json::json!({"agent":"codex","session_id":"synthetic","event_id":"end","event":"turn_end","ts":now-60_000})],&serde_json::json!({"agentlog_capture":"title","agentlog_exclude":[]}),now).unwrap();
        let value:serde_json::Value=serde_json::from_str(&export_standard_package(&db,now-180_000,now,"custom",true).unwrap()).unwrap();
        assert_eq!(value["summary"]["total_duration_sec"],0);
        assert_eq!(value["agent_sessions"][0]["project"],"Synthetic");
        assert!(value["agent_sessions"][0].get("cwd").is_none());
        assert!(value["agent_sessions"][0].get("title").is_none());
        let _=std::fs::remove_dir_all(dir);
    }

    #[test]
    fn standard_export_package_matches_contract_shape() {
        let db_path = std::env::temp_dir()
            .join(format!("seedo-export-test-{}.db", uuid::Uuid::new_v4()))
            .to_string_lossy()
            .to_string();
        let manager = DbManager::new_for_test(db_path.clone());
        let conn = manager.connect().unwrap();

        conn.execute(
            "INSERT INTO categories (id, name, color, icon_type, icon_value)
             VALUES (?1, ?2, ?3, 'emoji', '?')",
            params!["Focus", "Focus", "#4ECDC4"],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO category_rules (app_or_domain, category_id, is_user_defined) VALUES (?1, ?2, 1)",
            params!["focus-app.exe", "Focus"],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO events (source, start_ts, end_ts, app_or_domain, title, url, page_type, is_redacted)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0)",
            params![
                "desktop",
                1_712_509_200_000_i64,
                1_712_511_000_000_i64,
                "focus-app.exe",
                "project x",
                "https://example.com/project-x",
                "unknown"
            ],
        )
        .unwrap();
        drop(conn);

        let json = export_standard_package(
            &manager,
            1_712_500_000_000,
            1_712_520_000_000,
            "today",
            false,
        )
        .unwrap();
        let value: serde_json::Value = serde_json::from_str(&json).unwrap();

        assert_eq!(value["version"], 1);
        assert_eq!(value["range"]["preset"], "today");
        assert_eq!(value["redact"], false);
        assert_eq!(value["events"].as_array().unwrap().len(), 1);
        assert_eq!(value["events"][0]["category_id"], "Focus");
        assert_eq!(value["summary"]["event_count"], 1);
        assert_eq!(value["summary"]["total_duration_sec"], 1800);

        let _ = std::fs::remove_file(db_path);
    }

    #[test]
    fn standard_export_redacts_title_and_url() {
        let db_path = std::env::temp_dir()
            .join(format!("seedo-export-redact-test-{}.db", uuid::Uuid::new_v4()))
            .to_string_lossy()
            .to_string();
        let manager = DbManager::new_for_test(db_path.clone());
        let conn = manager.connect().unwrap();

        conn.execute(
            "INSERT INTO events (source, start_ts, end_ts, app_or_domain, title, url, page_type, is_redacted)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0)",
            params![
                "web",
                10_i64,
                10_010_i64,
                "example.com",
                "secret doc",
                "https://example.com/secret",
                "article"
            ],
        )
        .unwrap();
        drop(conn);

        let json = export_standard_package(&manager, 0, 20_000, "today", true).unwrap();
        let value: serde_json::Value = serde_json::from_str(&json).unwrap();

        assert!(value["events"][0]["title"].is_null());
        assert!(value["events"][0]["url"].is_null());
        assert_eq!(value["summary"]["event_count"], 1);
        assert_eq!(value["summary"]["total_duration_sec"], 10);

        let _ = std::fs::remove_file(db_path);
    }
}
