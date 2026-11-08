//! Local-only Agent configuration, credential files and ephemeral access history.
use crate::db::DbManager;
use serde_json::{json, Value};
use std::{
    collections::VecDeque,
    path::PathBuf,
    sync::Mutex,
    time::{Duration, Instant},
};
pub mod commands;
pub mod sync;
pub mod write;

pub struct AgentApi {
    pub db: DbManager,
    pub dir: PathBuf,
    pub version: String,
    pub(crate) cache: Mutex<Option<(Instant, Value)>>,
    pub log: Mutex<VecDeque<Value>>,
    pub files: Mutex<()>,
    pub sync_status: Mutex<Value>,
    pub syncing: std::sync::atomic::AtomicBool,
}

pub const DEFAULTS: &[(&str, &str)] = &[
    ("agent_api_enabled", "false"),
    ("agent_api_detail", "full"),
    ("agent_api_write", "false"),
    ("agentlog_enabled", "false"),
    ("agent_worklog_dir", ""),
    ("agentlog_auto_sync", "true"),
    ("agentlog_capture", "title"),
    ("agentlog_exclude", "[]"),
    ("agentlog_retention_days", "180"),
];

pub(crate) fn plan_updated_at_ms(db: &DbManager, key: &str) -> rusqlite::Result<Option<i64>> {
    let conn = db.connect()?;
    let raw: Option<String> = conn.query_row(
        "SELECT updated_at FROM daily_plans WHERE date=?1",
        [key],
        |row| row.get(0),
    )?;
    Ok(raw
        .and_then(|value| chrono::NaiveDateTime::parse_from_str(&value, "%Y-%m-%d %H:%M:%S").ok())
        .map(|dt| dt.and_utc().timestamp_millis()))
}

impl AgentApi {
    pub fn new(db: DbManager, dir: PathBuf, version: String) -> Self {
        Self {
            db,
            dir,
            version,
            cache: Mutex::new(None),
            log: Mutex::new(VecDeque::new()),
            files: Mutex::new(()),
            sync_status: Mutex::new(
                json!({"running":false,"last_sync_at":null,"exit_code":null,"summary":null}),
            ),
            syncing: std::sync::atomic::AtomicBool::new(false),
        }
    }

    /// Optional integration setup must not prevent the time tracker from starting.
    pub fn initialize(&self) {
        if self.refresh_discovery_file().is_err() {
            log::warn!("[Agent] Could not refresh the local API discovery file");
        }
        let settings = match self.settings() {
            Ok(settings) => settings,
            Err(_) => {
                log::warn!("[Agent] Could not read Agent settings during startup");
                return;
            }
        };
        let days = settings["agentlog_retention_days"].as_u64().unwrap_or(180) as u32;
        if self
            .db
            .prune_agent_records(days, chrono::Local::now().timestamp_millis())
            .is_err()
        {
            log::warn!("[Agent] Could not clean up expired Agent records");
        }
    }

    pub fn settings(&self) -> Result<Value, String> {
        let mut cache = self.cache.lock().map_err(|_| "配置暂不可用")?;
        if let Some((at, value)) = cache.as_ref() {
            if at.elapsed() < Duration::from_secs(2) {
                return Ok(value.clone());
            }
        }
        let mut value = json!({});
        for &(key, default) in DEFAULTS {
            let raw = self
                .db
                .get_settings(key)
                .map_err(|_| "无法读取配置")?
                .unwrap_or_else(|| default.into());
            value[key] = match key {
                "agent_api_enabled" | "agent_api_write" | "agentlog_enabled"
                | "agentlog_auto_sync" => json!(raw == "true"),
                "agentlog_exclude" => serde_json::from_str::<Vec<String>>(&raw)
                    .map(|v| json!(v))
                    .unwrap_or(json!([])),
                "agentlog_retention_days" => json!(raw.parse::<u32>().unwrap_or(180)),
                _ => json!(raw),
            };
        }
        *cache = Some((Instant::now(), value.clone()));
        Ok(value)
    }

    pub fn token(&self) -> Option<String> {
        std::fs::read_to_string(self.dir.join("agent_api_token"))
            .ok()
            .filter(|s| s.len() == 64 && s.bytes().all(|b| b.is_ascii_hexdigit()))
    }

    fn write_token(&self) -> Result<(), String> {
        std::fs::create_dir_all(&self.dir).map_err(|_| "无法创建配置目录")?;
        let token = format!(
            "{}{}",
            uuid::Uuid::new_v4().simple(),
            uuid::Uuid::new_v4().simple()
        );
        std::fs::write(self.dir.join("agent_api_token"), token)
            .map_err(|_| "无法保存令牌".to_string())
    }

    pub fn regenerate_token(&self) -> Result<(), String> {
        let _guard = self.files.lock().map_err(|_| "令牌暂不可用")?;
        self.write_token()
    }

    pub fn patch(&self, patch: Value) -> Result<(), String> {
        let obj = patch.as_object().ok_or("配置必须为对象")?;
        let mut values = Vec::new();
        for (key, value) in obj {
            let valid = match key.as_str() {
                "agent_api_enabled" | "agent_api_write" | "agentlog_enabled"
                | "agentlog_auto_sync" => value.is_boolean(),
                "agent_api_detail" => matches!(value.as_str(), Some("full" | "no_titles")),
                "agentlog_capture" => matches!(value.as_str(), Some("metadata" | "title")),
                "agentlog_exclude" => value.as_array().is_some_and(|v| {
                    v.len() <= 500
                        && v.iter().all(|s| {
                            s.as_str()
                                .is_some_and(|s| !s.trim().is_empty() && s.chars().count() <= 1024)
                        })
                }),
                "agentlog_retention_days" => value.as_u64().is_some_and(|n| n <= 36500),
                "agent_worklog_dir" => value.as_str().is_some_and(|s| s.chars().count() <= 1024),
                _ => false,
            };
            if !valid {
                return Err("配置项或取值无效".into());
            }
            let raw = value
                .as_str()
                .map(String::from)
                .unwrap_or_else(|| value.to_string());
            values.push((key, raw));
        }
        let mut conn = self.db.connect().map_err(|_| "数据库暂不可用")?;
        let tx = conn.transaction().map_err(|_| "数据库暂不可用")?;
        for (key, value) in values {
            tx.execute("INSERT INTO settings(key,value) VALUES(?1,?2) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=cast(strftime('%s','now') as int)",rusqlite::params![key,value]).map_err(|_|"无法保存配置")?;
        }
        tx.commit().map_err(|_| "无法保存配置")?;
        *self.cache.lock().map_err(|_| "配置暂不可用")? = None;
        self.refresh_discovery_file()
    }

    pub fn refresh_discovery_file(&self) -> Result<(), String> {
        let _guard = self.files.lock().map_err(|_| "配置暂不可用")?;
        let cfg = self.settings()?;
        if (cfg["agent_api_enabled"] == true || cfg["agentlog_enabled"] == true)
            && self.token().is_none()
        {
            self.write_token()?;
        }
        std::fs::create_dir_all(&self.dir).map_err(|_| "无法创建配置目录")?;
        let discovery = json!({"schema":1,"app":"seedo","app_version":self.version,
            "base_url":"http://127.0.0.1:16123", "token_file":self.dir.join("agent_api_token"),
            "api_enabled":cfg["agent_api_enabled"],"write_enabled":cfg["agent_api_write"],
            "agentlog_enabled":cfg["agentlog_enabled"],"updated_at":chrono::Local::now().timestamp_millis()});
        std::fs::write(self.dir.join("agent_api.json"), discovery.to_string())
            .map_err(|_| "无法保存发现文件".to_string())
    }
}
