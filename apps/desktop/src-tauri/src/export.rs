/*
[INPUT]  : DbManager, time_range, ExportLevel, ExportFormat
[OUTPUT] : String (CSV/JSON/Markdown content)
[POS]    : Desktop Backend > Export Logic
[DECISION]: 独立于 DB 层的纯函数式转换；手动处理 CSV BOM 以兼容 Excel。
*/
use crate::db::DbManager;
use chrono::{Local, TimeZone};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::HashMap;

#[derive(Debug, Serialize, Deserialize)]
pub enum ExportFormat {
    #[serde(rename = "csv")]
    CSV,
    #[serde(rename = "json")]
    JSON,
    #[serde(rename = "markdown")]
    Markdown,
}

#[derive(Debug, Serialize, Deserialize, PartialEq)]
pub enum ExportLevel {
    #[serde(rename = "event")]
    EventLevel,
    #[serde(rename = "segment")]
    SegmentLevel,
    #[serde(rename = "doc")]
    DocLevel, // For Daily/Weekly Report
}

// Helper struct for Event export
#[derive(Serialize)]
struct ExportableEvent {
    timestamp: String,
    source: String,
    app_or_domain: String,
    title: String,
    url: String,
    duration_sec: i64,
    category: String,
}

pub fn export_data(
    db: &DbManager,
    start_ts: i64,
    end_ts: i64,
    level: ExportLevel,
    format: ExportFormat,
    redact: bool,
) -> Result<String, String> {
    match level {
        ExportLevel::EventLevel => export_events(db, start_ts, end_ts, format, redact),
        ExportLevel::SegmentLevel => export_segments(db, start_ts, end_ts, format, redact),
        ExportLevel::DocLevel => export_document(db, start_ts, end_ts, redact), // Only Markdown
    }
}

fn export_events(
    db: &DbManager,
    start_ts: i64,
    end_ts: i64,
    format: ExportFormat,
    redact: bool,
) -> Result<String, String> {
    let conn = db.connect().map_err(|e| e.to_string())?;
    
    let mut stmt = conn.prepare(
        "SELECT e.start_ts, e.source, e.app_or_domain, e.title, e.url, 
                (e.end_ts - e.start_ts) / 1000 as duration_sec,
                COALESCE(r.category_id, 'Unclassified') as category
         FROM events e
         LEFT JOIN category_rules r ON e.app_or_domain = r.app_or_domain
         WHERE e.start_ts >= ?1 AND e.start_ts < ?2
         ORDER BY e.start_ts ASC"
    ).map_err(|e| e.to_string())?;

    let events: Vec<ExportableEvent> = stmt.query_map([start_ts, end_ts], |row| {
        let timestamp: i64 = row.get(0)?;
        let dt = Local.timestamp_millis_opt(timestamp).single().unwrap_or(Local::now());
        let raw_title: String = row.get(3)?;
        let raw_url: Option<String> = row.get(4)?;
        let category: Option<String> = row.get(6)?;
        
        Ok(ExportableEvent {
            timestamp: dt.format("%Y-%m-%d %H:%M:%S").to_string(),
            source: row.get(1)?,
            app_or_domain: row.get(2)?,
            title: if redact { "[REDACTED]".to_string() } else { raw_title },
            url: if redact { 
                raw_url.map(|u| {
                    if let Some(host_end) = u.find("://") {
                        if let Some(path_start) = u[host_end+3..].find('/') {
                             return format!("{}/***", &u[0..host_end+3+path_start]);
                        }
                    }
                    "[REDACTED_URL]".to_string()
                }).unwrap_or_default()
            } else { 
                raw_url.unwrap_or_default()
            },
            duration_sec: row.get(5)?,
            category: category.unwrap_or("Unclassified".to_string()),
        })
    }).map_err(|e| e.to_string())?
    .filter_map(|r| r.ok())
    .collect();

    match format {
        ExportFormat::CSV => {
            // Add UTF-8 BOM for Excel compatibility
            let mut wtr = csv::Writer::from_writer(vec![0xEF, 0xBB, 0xBF]);
            for event in &events {
                wtr.serialize(event).map_err(|e| e.to_string())?;
            }
            String::from_utf8(wtr.into_inner().map_err(|e| e.to_string())?).map_err(|e| e.to_string())
        },
        ExportFormat::JSON => serde_json::to_string_pretty(&json!({
            "meta": {
                "range": [start_ts, end_ts],
                "redact": redact,
                "count": events.len()
            },
            "data": events
        })).map_err(|e| e.to_string()),
        ExportFormat::Markdown => Err("Event level does not support Markdown export yet. Use CSV/JSON.".to_string()),
    }
}

fn export_segments(
    db: &DbManager,
    start_ts: i64,
    end_ts: i64,
    format: ExportFormat,
    redact: bool,
) -> Result<String, String> {
    // Ensure data is aggregated before export
    let _ = db.aggregate_segments(start_ts, end_ts).map_err(|e| format!("Aggregation failed: {}", e))?;

    let conn = db.connect().map_err(|e| e.to_string())?;
    
    // Check if segments table exists first (in case migration didn't run properly yet, though it should have)
    // But assuming it exists.
    
    let mut stmt = conn.prepare(
        "SELECT id, start_ts, end_ts, title, category_id, confidence, attribution_rule
         FROM segments
         WHERE start_ts >= ?1 AND start_ts < ?2
         ORDER BY start_ts ASC"
    ).map_err(|e| e.to_string())?;
    
    let segments: Vec<serde_json::Value> = stmt.query_map([start_ts, end_ts], |row| {
        let start: i64 = row.get(1)?;
        let end: i64 = row.get(2)?;
        let title: String = row.get(3)?;
        
        Ok(json!({
            "id": row.get::<_, i64>(0)?,
            "start": Local.timestamp_millis_opt(start).single().unwrap_or(Local::now()).to_rfc3339(),
            "end": Local.timestamp_millis_opt(end).single().unwrap_or(Local::now()).to_rfc3339(),
            "duration_sec": (end - start) / 1000,
            "title": if redact { "[REDACTED]" } else { &title },
            "category": row.get::<_, Option<String>>(4)?.unwrap_or("Unclassified".into()),
            "confidence": row.get::<_, f64>(5)?,
            "rule": row.get::<_, Option<String>>(6)?
        }))
    }).map_err(|e| e.to_string())?
    .filter_map(|r| r.ok())
    .collect();

    match format {
        ExportFormat::JSON => serde_json::to_string_pretty(&json!({
             "meta": { "level": "segment", "count": segments.len() },
             "segments": segments
        })).map_err(|e| e.to_string()),
        ExportFormat::CSV => {
             Err("Segment CSV export not implemented yet".to_string())
        },
        ExportFormat::Markdown => Err("Segment Markdown export not implemented yet. Use Doc level.".to_string()),
    }
}

fn export_document(
    db: &DbManager,
    start_ts: i64,
    end_ts: i64,
    redact: bool,
) -> Result<String, String> {
    // Ensure data is aggregated before export
    let _ = db.aggregate_segments(start_ts, end_ts).map_err(|e| format!("Aggregation failed: {}", e))?;

    // Re-query segments
    let conn = db.connect().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare(
        "SELECT start_ts, end_ts, title, category_id, confidence 
         FROM segments WHERE start_ts >= ?1 AND start_ts < ?2 ORDER BY start_ts ASC"
    ).map_err(|e| e.to_string())?;
    
    struct Seg {
        duration: i64,
        title: String,
        category: String,
        _confidence: f64
    }
    
    let segments: Vec<Seg> = stmt.query_map([start_ts, end_ts], |row| {
        let s: i64 = row.get(0)?;
        let e: i64 = row.get(1)?;
        Ok(Seg {
            duration: (e - s) / 1000,
            title: row.get(2)?,
            category: row.get::<_, Option<String>>(3)?.unwrap_or("Unclassified".into()),
            _confidence: row.get(4)?
        })
    }).map_err(|e| e.to_string())?
    .filter_map(|r| r.ok())
    .collect();
    
    // Aggregation for report
    let total_duration: i64 = segments.iter().map(|s| s.duration).sum();
    let mut cat_map: HashMap<String, i64> = HashMap::new();
    let mut title_map: HashMap<String, i64> = HashMap::new();
    
    for s in &segments {
        *cat_map.entry(s.category.clone()).or_insert(0) += s.duration;
        *title_map.entry(s.title.clone()).or_insert(0) += s.duration;
    }
    
    let date_str = Local.timestamp_millis_opt(start_ts).single().unwrap_or(Local::now()).format("%Y-%m-%d");
    
    let mut md = format!("# 📅 {} Report\n\n", date_str);
    
    // 1. Top Tasks
    md.push_str("## 🎯 Core Tasks (Top 5)\n\n");
    let mut sorted_tasks: Vec<_> = title_map.iter().collect();
    sorted_tasks.sort_by(|a, b| b.1.cmp(a.1));
    
    for (i, (title, dur)) in sorted_tasks.into_iter().take(5).enumerate() {
        let hours = (*dur) as f64 / 3600.0;
        let pct = if total_duration > 0 { ((*dur) as f64 / total_duration as f64) * 100.0 } else { 0.0 };
        let display_title = if redact { "[REDACTED]" } else { title.as_str() };
        
        md.push_str(&format!("{}. **{}** - {:.1}h ({:.1}%)\n", i+1, display_title, hours, pct));
    }
    
    // 2. Categories
    md.push_str("\n## 📊 Category Breakdown\n\n| Category | Duration | %\n|---|---|---|\n");
    let mut sorted_cats: Vec<_> = cat_map.iter().collect();
    sorted_cats.sort_by(|a, b| b.1.cmp(a.1));
    
    for (cat, dur) in sorted_cats {
        let hours = (*dur) as f64 / 3600.0;
        let pct = if total_duration > 0 { ((*dur) as f64 / total_duration as f64) * 100.0 } else { 0.0 };
        md.push_str(&format!("| {} | {:.1}h | {:.1}% |\n", cat, hours, pct));
    }
    
    md.push_str(&format!("\n**Total: {:.1} hours**\n", total_duration as f64 / 3600.0));
    md.push_str("\n*Generated by Seedo export*\n");
    
    Ok(md)
}
