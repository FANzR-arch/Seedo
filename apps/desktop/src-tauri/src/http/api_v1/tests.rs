use super::*;
use crate::db::{local_midnight_ms, DbManager, Event};

struct Fixture {
    ctx: ApiContext,
    dir: std::path::PathBuf,
}
impl Fixture {
    fn new() -> Self {
        let dir = std::env::temp_dir().join(format!("seedo-api-{}", uuid::Uuid::new_v4()));
        let db = DbManager::new_for_test(dir.join("test.db").to_string_lossy().into());
        db.save_settings("agent_api_enabled".into(), "true".into())
            .unwrap();
        let api = Arc::new(AgentApi::new(db, dir.clone(), "test".into()));
        api.refresh_discovery_file().unwrap();
        Self {
            ctx: ApiContext::new(api),
            dir,
        }
    }
    fn request(&self, path: &str) -> ApiRequest {
        ApiRequest {
            method: "GET".into(),
            path: path.into(),
            headers: HashMap::from([
                ("host".into(), "127.0.0.1:16123".into()),
                (
                    "authorization".into(),
                    format!("Bearer {}", self.ctx.api.token().unwrap()),
                ),
            ]),
            ..Default::default()
        }
    }
    fn setting(&self, key: &str, value: &str) {
        self.ctx
            .api
            .db
            .save_settings(key.into(), value.into())
            .unwrap();
        *self.ctx.api.cache.lock().unwrap() = None;
    }
}
impl Drop for Fixture {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

#[test]
fn authentication_origin_host_switch_and_rate_limit() {
    let f = Fixture::new();
    let mut req = f.request("/api/v1/status");
    assert_eq!(handle(&req, &f.ctx).status, 200);
    for origin in ["https://evil.example", "chrome-extension://x"] {
        req.headers.insert("origin".into(), origin.into());
        assert_eq!(handle(&req, &f.ctx).status, 403);
    }
    req.headers.remove("origin");
    req.headers
        .insert("host".into(), "evil.example:16123".into());
    assert_eq!(handle(&req, &f.ctx).status, 403);
    req = f.request("/api/v1/status");
    f.setting("agent_api_enabled", "false");
    assert_eq!(handle(&req, &f.ctx).status, 200);
    req.path = "/api/v1/stats/day".into();
    assert_eq!(handle(&req, &f.ctx).body["error"]["code"], "disabled");
    req.headers.remove("authorization");
    for _ in 0..10 {
        assert_eq!(handle(&req, &f.ctx).status, 401);
    }
    assert_eq!(handle(&f.request("/api/v1/status"), &f.ctx).status, 429);
}

#[test]
fn strict_inputs_redaction_and_stat_consistency() {
    let f = Fixture::new();
    let d = date("2026-11-07").ok().unwrap();
    let start = local_midnight_ms(d);
    let make = |source: &str, a: i64, b: i64| Event {
        id: None,
        source: source.into(),
        start_ts: start + a * 60_000,
        end_ts: start + b * 60_000,
        app_or_domain: "editor".into(),
        title: "private".into(),
        url: Some("https://private.example".into()),
        path: Some("secret".into()),
        page_type: None,
        is_redacted: false,
    };
    f.ctx
        .api
        .db
        .insert_events_batch(&vec![
            make("desktop", 540, 660),
            make("offline", 600, 660),
            make("offline", 1410, 1470),
        ])
        .unwrap();
    let mut req = f.request("/api/v1/stats/day");
    req.query.insert("date".into(), d.to_string());
    let stats = handle(&req, &f.ctx).body["data"].clone();
    assert_eq!(stats["total"], 9000);
    assert_eq!(stats["focus_sec"], 3600);
    req.path = "/api/v1/activities".into();
    req.query.insert("limit".into(), "1".into());
    let activities = handle(&req, &f.ctx).body["data"].clone();
    assert_eq!(activities["total_effective_sec"], stats["total"]);
    assert_eq!(activities["truncated"], true);
    f.setting("agent_api_detail", "no_titles");
    fn check(value: &Value) {
        match value {
            Value::Object(obj) => {
                for (k, v) in obj {
                    assert!(!["title", "url", "path"].contains(&k.as_str()));
                    check(v);
                }
            }
            Value::Array(arr) => {
                for v in arr {
                    check(v);
                }
            }
            _ => {}
        }
    }
    check(&handle(&req, &f.ctx).body);
    req.query.insert("date".into(), "2026-02-30".into());
    assert_eq!(handle(&req, &f.ctx).status, 400);
    req = f.request("/api/v1/intent");
    req.query.insert("key".into(), "2026-W45x".into());
    assert_eq!(handle(&req, &f.ctx).status, 400);
    for key in ["2026-W5", "2026-11_month", "2026_year", "2026-W53"] {
        assert!(key_range(key).is_ok());
    }
    for key in ["2026-W05", "2027-W53", "2026-1-01", "2026-13_month"] {
        assert!(key_range(key).is_err());
    }
}

#[test]
fn wal_backup_is_readable_and_tokens_never_enter_discovery_or_logs() {
    let f = Fixture::new();
    let conn = f.ctx.api.db.connect().unwrap();
    let mode: String = conn
        .query_row("PRAGMA journal_mode", [], |r| r.get(0))
        .unwrap();
    assert_eq!(mode, "wal");
    let backup = f.dir.join("backup.db");
    conn.execute("VACUUM INTO ?1", [backup.to_string_lossy().as_ref()])
        .unwrap();
    let copied = rusqlite::Connection::open(backup).unwrap();
    assert_eq!(
        copied
            .query_row(
                "SELECT value FROM settings WHERE key='agent_api_enabled'",
                [],
                |r| r.get::<_, String>(0)
            )
            .unwrap(),
        "true"
    );
    let token = f.ctx.api.token().unwrap();
    assert!(!std::fs::read_to_string(f.dir.join("agent_api.json"))
        .unwrap()
        .contains(&token));
    let req = f.request("/api/v1/status");
    let response = handle(&req, &f.ctx);
    assert!(!response.body.to_string().contains(&token));
    assert!(!json!(*f.ctx.api.log.lock().unwrap())
        .to_string()
        .contains(&token));
}

#[test]
fn settings_validate_before_saving_and_rotation_invalidates_old_token() {
    let f = Fixture::new();
    let old_request = f.request("/api/v1/status");
    assert!(f
        .ctx
        .api
        .patch(json!({"agent_api_enabled":false,"invalid":true}))
        .is_err());
    assert_eq!(f.ctx.api.settings().unwrap()["agent_api_enabled"], true);
    f.ctx
        .api
        .patch(json!({"agentlog_capture":"metadata","agentlog_retention_days":0}))
        .unwrap();
    assert_eq!(
        f.ctx.api.settings().unwrap()["agentlog_capture"],
        "metadata"
    );
    f.ctx.api.regenerate_token().unwrap();
    assert_eq!(handle(&old_request, &f.ctx).status, 401);
    assert_eq!(handle(&f.request("/api/v1/status"), &f.ctx).status, 200);
}

#[test]
fn writes_require_opt_in_validate_keys_and_compute_server_score() {
    let f = Fixture::new();
    let mut req = f.request("/api/v1/review");
    req.method = "PUT".into();
    req.body = json!({"key":"2026-11-07","content":"Synthetic review","weights":{}})
        .to_string()
        .into_bytes();
    assert_eq!(handle(&req, &f.ctx).status, 403);
    f.ctx.api.patch(json!({"agent_api_write":true})).unwrap();
    let result = handle(&req, &f.ctx);
    assert_eq!(result.status, 200);
    assert_eq!(result.body["data"]["score"], 50);
    let mut get = f.request("/api/v1/review");
    get.query.insert("key".into(), "2026-11-07".into());
    assert!(
        handle(&get, &f.ctx).body["data"]["created_at"]
            .as_i64()
            .unwrap()
            > 1_000_000_000_000
    );
    assert_eq!(
        f.ctx
            .api
            .db
            .get_daily_summary("2026-11-07")
            .unwrap()
            .unwrap()
            .content,
        "Synthetic review"
    );
    req.path = "/api/v1/intent".into();
    req.body = json!({"key":"2026-W5","content":"Intent"})
        .to_string()
        .into_bytes();
    let saved = handle(&req, &f.ctx);
    assert_eq!(saved.status, 200);
    assert!(saved.body["data"]["updated_at"].as_i64().unwrap() > 1_000_000_000_000);
    req.body = json!({"key":"2026-W05","content":"Intent"})
        .to_string()
        .into_bytes();
    assert_eq!(handle(&req, &f.ctx).status, 400);
    req.body = json!({"key":"2026-W5","content":"中".repeat(4001)})
        .to_string()
        .into_bytes();
    assert_eq!(handle(&req, &f.ctx).status, 400);
    assert_eq!(
        f.ctx
            .api
            .db
            .get_daily_plan("2026-W5")
            .unwrap()
            .unwrap()
            .content,
        "Intent"
    );
    let log = f.ctx.api.log.lock().unwrap();
    assert_eq!(log[0]["write"], true);
}

#[test]
fn ingest_switch_is_independent_and_batch_limits_are_enforced() {
    let f = Fixture::new();
    f.ctx
        .api
        .patch(json!({"agent_api_enabled":false,"agentlog_enabled":true}))
        .unwrap();
    let mut req = f.request("/api/v1/agent/events");
    req.method = "POST".into();
    req.body=json!({"agent":"codex","session_id":"sync","event_id":"first","event":"prompt","ts":(f.ctx.now)(),"title":"Synthetic"}).to_string().into_bytes();
    assert_eq!(handle(&req, &f.ctx).body["data"]["accepted"], 1);
    assert_eq!(handle(&req, &f.ctx).body["data"]["duplicates"], 1);
    req.body = json!(vec![json!({}); 101]).to_string().into_bytes();
    assert_eq!(handle(&req, &f.ctx).status, 400);
    req.body = vec![b' '; MAX_BODY + 1];
    assert_eq!(handle(&req, &f.ctx).status, 413);
    req.body = b"[]".to_vec();
    assert_eq!(handle(&req, &f.ctx).status, 400);
    f.ctx.api.patch(json!({"agentlog_enabled":false})).unwrap();
    assert_eq!(handle(&req, &f.ctx).status, 403);
}

#[test]
fn fresh_database_keeps_all_new_permissions_disabled() {
    let dir = std::env::temp_dir().join(format!("seedo-defaults-{}", uuid::Uuid::new_v4()));
    let db = DbManager::new_for_test(dir.join("test.db").to_string_lossy().into());
    let api = AgentApi::new(db, dir.clone(), "test".into());
    for key in ["agent_api_enabled", "agent_api_write", "agentlog_enabled"] {
        assert_eq!(api.settings().unwrap()[key], false);
    }
    api.refresh_discovery_file().unwrap();
    assert!(api.token().is_none());
    let _ = std::fs::remove_dir_all(dir);
}

#[test]
fn unavailable_discovery_file_does_not_abort_optional_startup() {
    let dir = std::env::temp_dir().join(format!("seedo-discovery-{}", uuid::Uuid::new_v4()));
    let db = DbManager::new_for_test(dir.join("test.db").to_string_lossy().into());
    std::fs::create_dir(dir.join("agent_api.json")).unwrap();
    let api = AgentApi::new(db, dir.clone(), "test".into());
    assert!(api.refresh_discovery_file().is_err());
    api.initialize();
    assert!(api.db.get_today_stats().is_ok());
    let _ = std::fs::remove_dir_all(dir);
}
