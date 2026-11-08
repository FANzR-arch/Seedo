//! Testable API boundary. Reject invalid inputs before calling tolerant internal APIs.
use crate::agent_api::AgentApi;
use chrono::{Datelike, NaiveDate};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    sync::{Arc, Mutex},
};

pub const MAX_BODY: usize = 256 * 1024;
#[derive(Default)]
pub struct ApiRequest {
    pub method: String,
    pub path: String,
    pub query: HashMap<String, String>,
    pub headers: HashMap<String, String>,
    pub body: Vec<u8>,
}
pub struct ApiResponse {
    pub status: u16,
    pub body: Value,
}
pub struct ApiContext {
    pub api: Arc<AgentApi>,
    pub now: fn() -> i64,
    pub failures: Mutex<(u32, i64)>,
    pub on_written: Option<Box<dyn Fn(&str, &str) + Send + Sync>>,
}
impl ApiContext {
    pub fn new(api: Arc<AgentApi>) -> Self {
        Self {
            api,
            now: || chrono::Local::now().timestamp_millis(),
            failures: Mutex::new((0, 0)),
            on_written: None,
        }
    }
}
pub fn error(status: u16, code: &str, message: &str) -> ApiResponse {
    ApiResponse {
        status,
        body: json!({"ok":false,"error":{"code":code,"message":message}}),
    }
}
fn bad() -> ApiResponse {
    error(400, "bad_request", "参数格式不正确")
}
fn db_error(_: rusqlite::Error) -> ApiResponse {
    error(503, "db_unavailable", "数据库暂不可用")
}
pub fn date(raw: &str) -> Result<NaiveDate, ApiResponse> {
    let value = NaiveDate::parse_from_str(raw, "%Y-%m-%d").map_err(|_| bad())?;
    if value.format("%Y-%m-%d").to_string() != raw || !(1..=9998).contains(&value.year()) {
        return Err(bad());
    }
    Ok(value)
}
pub fn key_range(key: &str) -> Result<(&'static str, NaiveDate), ApiResponse> {
    if let Ok(day) = date(key) {
        return Ok(("day", day));
    }
    if let Some(raw) = key.strip_suffix("_month") {
        let day = date(&format!("{}-01", raw))?;
        return Ok(("month", day));
    }
    if let Some(raw) = key.strip_suffix("_year") {
        let day = date(&format!("{}-01-01", raw))?;
        return Ok(("year", day));
    }
    if let Some((year, week)) = key.split_once("-W") {
        let y: i32 = year.parse().map_err(|_| bad())?;
        let w: u32 = week.parse().map_err(|_| bad())?;
        if year.len() != 4 || !(1..=9998).contains(&y) || week != w.to_string() {
            return Err(bad());
        }
        let day = NaiveDate::from_isoywd_opt(y, w, chrono::Weekday::Mon).ok_or_else(bad)?;
        return Ok(("week", day));
    }
    Err(bad())
}
pub fn range_dates(range: &str, anchor: NaiveDate) -> Result<(NaiveDate, NaiveDate), ApiResponse> {
    let ymd = |y, m, d| NaiveDate::from_ymd_opt(y, m, d).ok_or_else(bad);
    match range {
        "week" => {
            let start =
                anchor - chrono::Duration::days(anchor.weekday().num_days_from_monday() as i64);
            Ok((start, start + chrono::Duration::days(7)))
        }
        "month" => Ok((
            ymd(anchor.year(), anchor.month(), 1)?,
            if anchor.month() == 12 {
                ymd(anchor.year() + 1, 1, 1)?
            } else {
                ymd(anchor.year(), anchor.month() + 1, 1)?
            },
        )),
        "year" => Ok((ymd(anchor.year(), 1, 1)?, ymd(anchor.year() + 1, 1, 1)?)),
        _ => Err(bad()),
    }
}
fn with_focus(mut value: Value) -> Value {
    let total = value["total"].as_i64().unwrap_or(0);
    let offline = value["categories"]["Offline"].as_i64().unwrap_or(0);
    value["offline_sec"] = json!(offline);
    value["focus_sec"] = json!((total - offline).max(0));
    value
}
pub fn redact(value: &mut Value) {
    match value {
        Value::Object(obj) => {
            for key in ["title", "url", "path", "cwd"] {
                obj.remove(key);
            }
            if obj.contains_key("details") {
                obj.insert("details".into(), json!([]));
            }
            for value in obj.values_mut() {
                redact(value);
            }
        }
        Value::Array(arr) => {
            for value in arr {
                redact(value);
            }
        }
        _ => {}
    }
}
pub fn handle(req: &ApiRequest, ctx: &ApiContext) -> ApiResponse {
    let response = handle_inner(req, ctx);
    let entry = json!({"ts":(ctx.now)(),"method":req.method,"path":req.path,"status":response.status,
        "client":req.headers.get("user-agent").map(|s| s.chars().take(60).collect::<String>()).unwrap_or_default(),
        "write":req.method=="PUT"});
    if let Ok(mut log) = ctx.api.log.lock() {
        log.push_front(entry);
        log.truncate(50);
    }
    response
}
fn handle_inner(req: &ApiRequest, ctx: &ApiContext) -> ApiResponse {
    if let Err(err) = super::auth::check(req, ctx) {
        return err;
    }
    if req.body.len() > MAX_BODY {
        return error(413, "payload_too_large", "请求体过大");
    }
    let cfg = match ctx.api.settings() {
        Ok(cfg) => cfg,
        Err(_) => return error(503, "db_unavailable", "无法读取配置"),
    };
    if req.path == "/api/v1/agent/events" && req.method == "POST" {
        if cfg["agentlog_enabled"] != true {
            return error(
                403,
                "disabled",
                "请在 Seedo 设置 → 本地 Agent 打开接收 Agent 工作记录",
            );
        }
        let body: Value = match serde_json::from_slice(&req.body) {
            Ok(body) => body,
            Err(_) => return bad(),
        };
        let items = if let Some(arr) = body.as_array() {
            arr.clone()
        } else if body.is_object() {
            vec![body]
        } else {
            return bad();
        };
        if items.is_empty() || items.len() > 100 {
            return bad();
        }
        return match ctx.api.db.ingest_agent_events(&items, &cfg, (ctx.now)()) {
            Ok(data) => ApiResponse {
                status: 200,
                body: json!({"ok":true,"data":data}),
            },
            Err(err) => db_error(err),
        };
    }
    if req.path != "/api/v1/status" && cfg["agent_api_enabled"] != true {
        return error(
            403,
            "disabled",
            "请在 Seedo 设置 → 本地 Agent 打开允许本地 Agent 读取",
        );
    }
    let result = if req.method == "PUT"
        && ["/api/v1/intent", "/api/v1/review"].contains(&req.path.as_str())
    {
        if cfg["agent_api_write"] != true {
            return error(
                403,
                "disabled",
                "请在 Seedo 设置 → 本地 Agent 打开允许写入意图和复盘",
            );
        }
        let kind = req.path.rsplit('/').next().unwrap_or("");
        let result = crate::agent_api::write::save(&ctx.api.db, kind, &req.body);
        if let (Ok(data), Some(notify)) = (&result, &ctx.on_written) {
            notify(kind, data["key"].as_str().unwrap_or(""));
        }
        result
    } else {
        read(req, ctx, &cfg)
    };
    match result {
        Ok(mut data) => {
            if cfg["agent_api_detail"] == "no_titles" {
                redact(&mut data);
            }
            ApiResponse {
                status: 200,
                body: json!({"ok":true,"data":data}),
            }
        }
        Err(err) => err,
    }
}
fn read(req: &ApiRequest, ctx: &ApiContext, cfg: &Value) -> Result<Value, ApiResponse> {
    if req.method != "GET" {
        return Err(error(404, "not_found", "接口不存在"));
    }
    let db = &ctx.api.db;
    let today = chrono::Local::now().date_naive().to_string();
    let day =
        || date(req.query.get("date").map(String::as_str).unwrap_or(&today)).map(|d| d.to_string());
    match req.path.as_str() {
        "/api/v1/status" => Ok(
            json!({"app":"seedo","app_version":ctx.api.version,"api_enabled":cfg["agent_api_enabled"],
            "write_enabled":cfg["agent_api_write"],"agentlog_enabled":cfg["agentlog_enabled"],"detail":cfg["agent_api_detail"],
            "today":today,"timezone_offset_min":chrono::Local::now().offset().local_minus_utc()/60,"collector_paused":crate::collector::is_paused(),
            "agentlog_capture":cfg["agentlog_capture"],"agentlog_last_ingest_at":db.get_settings("agentlog_last_ingest_at").map_err(db_error)?.and_then(|s|s.parse::<i64>().ok()),
            "agentlog_idle_gap_ms":crate::db::agent::IDLE_GAP_MS,"agentlog_heartbeat_ms":crate::db::agent::HEARTBEAT_MS}),
        ),
        "/api/v1/agent/sessions" => {
            let day = date(&day()?)?;
            db.get_agent_summary(
                crate::db::local_midnight_ms(day),
                crate::db::local_midnight_ms(day.succ_opt().ok_or_else(bad)?),
                (ctx.now)(),
            )
            .map_err(db_error)
        }
        "/api/v1/agent/summary" => {
            let start = date(req.query.get("start").ok_or_else(bad)?)?;
            let end = date(req.query.get("end").ok_or_else(bad)?)?;
            if end <= start || (end - start).num_days() > 92 {
                return Err(bad());
            }
            db.get_agent_summary(
                crate::db::local_midnight_ms(start),
                crate::db::local_midnight_ms(end),
                (ctx.now)(),
            )
            .map_err(db_error)
        }
        "/api/v1/stats/day" => {
            let d = day()?;
            Ok(with_focus(
                if d == today {
                    db.get_today_stats()
                } else {
                    db.get_stats_by_date(&d)
                }
                .map_err(db_error)?,
            ))
        }
        "/api/v1/stats/range" => {
            let range = req.query.get("range").ok_or_else(bad)?;
            let anchor = date(req.query.get("anchor").unwrap_or(&today))?;
            let (start, end) = range_dates(range, anchor)?;
            let mut value = with_focus(
                db.get_stats_by_range(range, Some(anchor.to_string()))
                    .map_err(db_error)?,
            );
            value["start_date"] = json!(start.to_string());
            value["end_date"] = json!(end.to_string());
            Ok(value)
        }
        "/api/v1/activities" => {
            let limit: usize = req
                .query
                .get("limit")
                .map(|s| s.parse())
                .transpose()
                .map_err(|_| bad())?
                .unwrap_or(500);
            if limit == 0 || limit > 5000 {
                return Err(bad());
            }
            let items = if req.query.contains_key("date") {
                if req.query.contains_key("start") || req.query.contains_key("end") {
                    return Err(bad());
                }
                db.get_activities_by_date(&day()?).map_err(db_error)?
            } else {
                let start: i64 = req
                    .query
                    .get("start")
                    .ok_or_else(bad)?
                    .parse()
                    .map_err(|_| bad())?;
                let end: i64 = req
                    .query
                    .get("end")
                    .ok_or_else(bad)?
                    .parse()
                    .map_err(|_| bad())?;
                if end <= start || end.checked_sub(start).ok_or_else(bad)? > 31 * 86_400_000 {
                    return Err(bad());
                }
                db.get_activities_by_range(start, end).map_err(db_error)?
            };
            let source = req.query.get("source");
            if source.is_some_and(|s| !["desktop", "web", "offline"].contains(&s.as_str())) {
                return Err(bad());
            }
            let mut items: Vec<_> = items
                .into_iter()
                .filter(|e| source.is_none_or(|s| e.event.source == *s))
                .collect();
            let total: i64 = items.iter().map(|e| e.effective_sec).sum();
            let truncated = items.len() > limit;
            items.truncate(limit);
            Ok(json!({"items":items,"total_effective_sec":total,"truncated":truncated}))
        }
        "/api/v1/digest" => {
            let d = day()?;
            let stats = with_focus(db.get_stats_by_date(&d).map_err(db_error)?);
            Ok(
                json!({"items":db.get_activities_for_ai(&d).map_err(db_error)?,"total_sec":stats["total"],"focus_sec":stats["focus_sec"]}),
            )
        }
        "/api/v1/offline" => Ok(json!(db
            .get_offline_activities(&day()?)
            .map_err(db_error)?)),
        "/api/v1/categories" => Ok(
            json!({"categories":db.get_categories().map_err(db_error)?,"rules":db.get_attribution_rules().map_err(db_error)?}),
        ),
        "/api/v1/intent" | "/api/v1/review" => {
            let key = req.query.get("key").unwrap_or(&today);
            key_range(key)?;
            if req.path.ends_with("/intent") {
                match db.get_daily_plan(key).map_err(db_error)? {
                    Some(plan) => {
                        let conn = db.connect().map_err(db_error)?;
                        let updated: Option<String> = conn
                            .query_row(
                                "SELECT updated_at FROM daily_plans WHERE date=?1",
                                [key],
                                |row| row.get(0),
                            )
                            .map_err(db_error)?;
                        Ok(json!({"key":key,"content":plan.content,"updated_at":updated}))
                    }
                    None => Ok(json!({"key":key,"content":null})),
                }
            } else {
                let mut value = json!(db.get_daily_summary(key).map_err(db_error)?);
                if value.is_object() {
                    value["key"] = json!(key);
                }
                Ok(value)
            }
        }
        "/api/v1/heatmap" => {
            let year: i32 = req
                .query
                .get("year")
                .map(|s| s.parse())
                .transpose()
                .map_err(|_| bad())?
                .unwrap_or(chrono::Local::now().year());
            if !(1..=9998).contains(&year) {
                return Err(bad());
            }
            db.get_heatmap_data(year).map_err(db_error)
        }
        _ => Err(error(404, "not_found", "接口不存在")),
    }
}

#[cfg(test)]
mod tests;
