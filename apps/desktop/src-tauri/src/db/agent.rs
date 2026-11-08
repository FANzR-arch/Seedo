//! Agent-only persistence and interval aggregation, independent of user statistics.
use super::*;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::sync::{Mutex, OnceLock};

pub const IDLE_GAP_MS: i64 = 10 * 60_000;
pub const TAIL_MS: i64 = 60_000;
pub const HEARTBEAT_MS: i64 = 30_000;
#[derive(Clone, Debug)]
pub struct AgentEvent {
    pub kind: String,
    pub ts: i64,
}

pub fn merge(mut spans: Vec<(i64, i64)>) -> Vec<(i64, i64)> {
    spans.retain(|(a, b)| b > a);
    spans.sort_unstable();
    let mut merged: Vec<(i64, i64)> = Vec::new();
    for (a, b) in spans {
        if let Some(last) = merged.last_mut() {
            if a <= last.1 {
                last.1 = last.1.max(b);
                continue;
            }
        }
        merged.push((a, b));
    }
    merged
}
pub fn working_intervals(events: &[AgentEvent], now: i64) -> Vec<(i64, i64)> {
    let mut events = events.to_vec();
    events.sort_by_key(|e| e.ts);
    let mut spans = Vec::new();
    let mut opened: Option<(i64, i64)> = None;
    let mut previous = None;
    for event in events.iter().filter(|e| e.ts <= now) {
        if previous.is_some_and(|ts| event.ts - ts > IDLE_GAP_MS) {
            if let Some((start, last)) = opened.take() {
                spans.push((start, (last + TAIL_MS).min(now)));
            }
        }
        match event.kind.as_str() {
            "prompt" | "heartbeat" => {
                opened = Some((opened.map_or(event.ts, |s| s.0), event.ts));
            }
            "turn_end" | "session_end" => {
                if let Some((start, _)) = opened.take() {
                    spans.push((start, event.ts));
                }
            }
            _ => {}
        }
        previous = Some(event.ts);
        if event.kind == "session_end" {
            break;
        }
    }
    if let Some((start, last)) = opened {
        spans.push((
            start,
            if now - last <= IDLE_GAP_MS {
                now
            } else {
                (last + TAIL_MS).min(now)
            },
        ));
    }
    merge(spans)
}
fn seconds(spans: &[(i64, i64)]) -> i64 {
    spans.iter().map(|(a, b)| (b - a) / 1000).sum()
}
fn clip(spans: &[(i64, i64)], start: i64, end: i64) -> Vec<(i64, i64)> {
    spans
        .iter()
        .map(|(a, b)| (start.max(*a), end.min(*b)))
        .filter(|(a, b)| b > a)
        .collect()
}

/// ASCII token patterns are scanned without adding a regular-expression dependency.
pub fn sanitize_title(raw: &str) -> String {
    fn run(bytes: &[u8], start: usize, allowed: fn(u8) -> bool) -> usize {
        let mut i = start;
        while i < bytes.len() && allowed(bytes[i]) {
            i += 1;
        }
        i
    }
    let normal = |b: u8| b.is_ascii_alphanumeric() || b == b'_' || b == b'-';
    let bytes = raw.as_bytes();
    let mut result = String::new();
    let mut i = 0;
    while i < bytes.len() {
        let tail = &raw[i..];
        let mut secret_end = i;
        for (prefix, min, kind) in [
            ("sk-", 16, 0),
            ("ghp_", 20, 1),
            ("github_pat_", 20, 2),
            ("AKIA", 16, 3),
            ("xoxa-", 10, 4),
            ("xoxb-", 10, 4),
            ("xoxp-", 10, 4),
            ("xoxr-", 10, 4),
        ] {
            if !tail.starts_with(prefix) {
                continue;
            }
            let start = i + prefix.len();
            let end = match kind {
                1 => run(bytes, start, |b| b.is_ascii_alphanumeric()),
                2 => run(bytes, start, |b| b.is_ascii_alphanumeric() || b == b'_'),
                3 => run(bytes, start, |b| {
                    b.is_ascii_uppercase() || b.is_ascii_digit()
                }),
                4 => run(bytes, start, |b| b.is_ascii_alphanumeric() || b == b'-'),
                _ => run(bytes, start, normal),
            };
            if end - start >= min {
                secret_end = secret_end.max(if kind == 3 { start + 16 } else { end });
            }
        }
        if tail.starts_with("eyJ") {
            let first = run(bytes, i + 3, normal);
            if first - (i + 3) >= 10 && bytes.get(first) == Some(&b'.') {
                let second = run(bytes, first + 1, normal);
                if second - first - 1 >= 10 {
                    secret_end = secret_end.max(second);
                }
            }
        }
        let hex_end = run(bytes, i, |b| b.is_ascii_hexdigit());
        if hex_end - i >= 32 {
            secret_end = secret_end.max(hex_end);
        }
        if secret_end > i {
            result.push_str("[已隐藏]");
            i = secret_end;
        } else {
            let ch = tail.chars().next().unwrap();
            if ch == '\n' || ch == '\r' {
                result.push(' ');
            } else {
                result.push(ch);
            }
            i += ch.len_utf8();
        }
    }
    result.chars().take(80).collect()
}
fn normalized(path: &str) -> String {
    path.replace('\\', "/")
        .to_lowercase()
        .trim_end_matches('/')
        .into()
}
fn project(cwd: &str) -> String {
    static CACHE: OnceLock<Mutex<HashMap<String, String>>> = OnceLock::new();
    let mut cache = CACHE
        .get_or_init(|| Mutex::new(HashMap::new()))
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    if let Some(value) = cache.get(cwd) {
        return value.clone();
    }
    let mut current = std::path::PathBuf::from(cwd);
    let mut result = None;
    for _ in 0..8 {
        if current.join(".git").exists() {
            result = current
                .file_name()
                .map(|s| s.to_string_lossy().into_owned());
            break;
        }
        if !current.pop() {
            break;
        }
    }
    let value = result.unwrap_or_else(|| {
        cwd.trim_end_matches(['\\', '/'])
            .rsplit(['\\', '/'])
            .next()
            .unwrap_or("")
            .to_string()
    });
    if cache.len() >= 500 {
        cache.clear();
    }
    cache.insert(cwd.into(), value.clone());
    value
}
fn field<'a>(
    item: &'a Value,
    key: &str,
    max: usize,
    required: bool,
) -> std::result::Result<Option<&'a str>, String> {
    if item.get(key).is_none() || item[key].is_null() {
        return if required {
            Err(format!("缺少 {key}"))
        } else {
            Ok(None)
        };
    }
    let raw = item[key]
        .as_str()
        .ok_or_else(|| format!("{key} 必须为字符串"))?;
    if raw.chars().count() > max || (required && raw.is_empty()) {
        return Err(format!("{key} 长度无效"));
    }
    Ok(Some(raw))
}

impl DbManager {
    pub fn ingest_agent_events(&self, items: &[Value], cfg: &Value, now: i64) -> Result<Value> {
        let mut conn = self.connect()?;
        let tx = conn.transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)?;
        let mut accepted = 0;
        let mut duplicates = 0;
        let mut skipped = 0;
        let mut rejected = Vec::new();
        for (index, item) in items.iter().enumerate() {
            let valid = (|| -> std::result::Result<_, String> {
                if !item.is_object() {
                    return Err("事件必须为对象".into());
                }
                let event_id = field(item, "event_id", 64, true)?.unwrap();
                let agent = field(item, "agent", 32, true)?.unwrap();
                if !agent
                    .bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
                {
                    return Err("agent 格式无效".into());
                }
                let session = field(item, "session_id", 128, true)?.unwrap();
                let kind = field(item, "event", 32, true)?.unwrap();
                if ![
                    "session_start",
                    "prompt",
                    "heartbeat",
                    "turn_end",
                    "session_end",
                ]
                .contains(&kind)
                {
                    return Err("event 无效".into());
                }
                let ts = match item.get("ts") {
                    None => now,
                    Some(v) => v.as_i64().ok_or("时间戳无效")?,
                };
                if ts < now - 92 * 86_400_000 || ts > now + 300_000 {
                    return Err("时间戳超出允许范围".into());
                }
                let cwd = field(item, "cwd", 1024, false)?;
                let title = field(item, "title", MAX_TITLE_INPUT, false)?;
                let model = field(item, "model", 256, false)?;
                let source = field(item, "source", 32, false)?.unwrap_or("worklog-sync");
                if !["worklog-sync", "hook"].contains(&source) {
                    return Err("source 无效".into());
                }
                Ok((
                    event_id, agent, session, kind, ts, cwd, title, model, source,
                ))
            })();
            let (event_id, agent, session, kind, ts, cwd, title, model, source) = match valid {
                Ok(v) => v,
                Err(message) => {
                    rejected.push(json!({"index":index,"code":"unprocessable","message":message}));
                    continue;
                }
            };
            let existing: Option<(i64, Option<String>)> = {
                use rusqlite::OptionalExtension;
                tx.query_row(
                    "SELECT id,cwd FROM agent_sessions WHERE agent=?1 AND session_key=?2",
                    params![agent, session],
                    |r| Ok((r.get(0)?, r.get(1)?)),
                )
                .optional()?
            };
            let effective_cwd = cwd.or_else(|| existing.as_ref().and_then(|(_, s)| s.as_deref()));
            if effective_cwd.is_some_and(|cwd| {
                cfg["agentlog_exclude"].as_array().is_some_and(|arr| {
                    arr.iter()
                        .filter_map(Value::as_str)
                        .any(|prefix| normalized(cwd).starts_with(&normalized(prefix)))
                })
            }) {
                skipped += 1;
                continue;
            }
            let duplicate: bool = tx.query_row(
                "SELECT EXISTS(SELECT 1 FROM agent_events WHERE event_id=?1)",
                [event_id],
                |r| r.get(0),
            )?;
            if duplicate {
                duplicates += 1;
                continue;
            }
            let title = if cfg["agentlog_capture"] == "title" && kind == "prompt" {
                title.map(sanitize_title).filter(|s| !s.is_empty())
            } else {
                None
            };
            let project = effective_cwd.map(project);
            tx.execute("INSERT INTO agent_sessions(agent,session_key,cwd,project,title,model,started_at,last_event_at,ended_at,prompt_count,source)
                VALUES(?1,?2,?3,?4,?5,?6,?7,?7,CASE WHEN ?8='session_end' THEN ?7 ELSE NULL END,CASE WHEN ?8='prompt' THEN 1 ELSE 0 END,?9)
                ON CONFLICT(agent,session_key) DO UPDATE SET started_at=MIN(started_at,excluded.started_at),last_event_at=MAX(last_event_at,excluded.last_event_at),
                cwd=COALESCE(excluded.cwd,cwd),project=COALESCE(excluded.project,project),title=COALESCE(title,excluded.title),model=COALESCE(excluded.model,model),
                ended_at=CASE WHEN excluded.ended_at IS NULL THEN ended_at ELSE MAX(COALESCE(ended_at,excluded.ended_at),excluded.ended_at) END,prompt_count=prompt_count+excluded.prompt_count",
                params![agent,session,effective_cwd,project,title,model,ts,kind,source])?;
            tx.execute("INSERT INTO agent_events(event_id,session_id,kind,ts) SELECT ?1,id,?2,?3 FROM agent_sessions WHERE agent=?4 AND session_key=?5",params![event_id,kind,ts,agent,session])?;
            accepted += 1;
        }
        if accepted > 0 {
            tx.execute("INSERT INTO settings(key,value) VALUES('agentlog_last_ingest_at',?1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",[now.to_string()])?;
        }
        tx.commit()?;
        Ok(
            json!({"accepted":accepted,"duplicates":duplicates,"skipped":skipped,"rejected":rejected}),
        )
    }

    pub fn get_agent_summary(&self, start: i64, end: i64, now: i64) -> Result<Value> {
        let end = end.min(now);
        let conn = self.connect()?;
        let mut stmt=conn.prepare("SELECT id,agent,project,title,cwd,started_at,last_event_at,ended_at,prompt_count,source FROM agent_sessions WHERE started_at<?1 AND last_event_at>=?2 ORDER BY started_at")?;
        let rows=stmt.query_map([end,start-IDLE_GAP_MS],|r|Ok(json!({"id":r.get::<_,i64>(0)?,"agent":r.get::<_,String>(1)?,"project":r.get::<_,Option<String>>(2)?,"title":r.get::<_,Option<String>>(3)?,"cwd":r.get::<_,Option<String>>(4)?,"started_at":r.get::<_,i64>(5)?,"last_event_at":r.get::<_,i64>(6)?,"ended_at":r.get::<_,Option<i64>>(7)?,"prompt_count":r.get::<_,i64>(8)?,"source":r.get::<_,String>(9)?})))?;
        let mut sessions = Vec::new();
        let mut all = Vec::new();
        let mut by_agent: HashMap<String, Vec<(i64, i64)>> = HashMap::new();
        let mut by_project: HashMap<String, Vec<(i64, i64)>> = HashMap::new();
        let mut session_work = 0;
        for row in rows {
            let mut session = row?;
            let id = session["id"].as_i64().unwrap();
            let mut stmt = conn
                .prepare("SELECT kind,ts FROM agent_events WHERE session_id=?1 ORDER BY ts,id")?;
            let events = stmt
                .query_map([id], |r| {
                    Ok(AgentEvent {
                        kind: r.get(0)?,
                        ts: r.get(1)?,
                    })
                })?
                .collect::<Result<Vec<_>>>()?;
            let spans = clip(&working_intervals(&events, now), start, end);
            if spans.is_empty()
                && !events
                    .iter()
                    .any(|event| event.ts >= start && event.ts < end)
            {
                continue;
            }
            let work = seconds(&spans);
            session_work += work;
            let has_timing = events
                .iter()
                .any(|e| matches!(e.kind.as_str(), "prompt" | "heartbeat"));
            session["work_sec"] = json!(work);
            session["has_timing"] = json!(has_timing);
            let last = events
                .iter()
                .filter(|e| e.kind != "session_start" && e.ts <= now)
                .last();
            session["running"] = json!(
                end == now
                    && session["ended_at"].is_null()
                    && last.is_some_and(|e| matches!(e.kind.as_str(), "prompt" | "heartbeat")
                        && now - e.ts <= IDLE_GAP_MS)
            );
            session["intervals"] = json!(spans);
            all.extend(spans.clone());
            by_agent
                .entry(session["agent"].as_str().unwrap_or("").into())
                .or_default()
                .extend(spans.clone());
            by_project
                .entry(session["project"].as_str().unwrap_or("").into())
                .or_default()
                .extend(spans);
            sessions.push(session);
        }
        let all = merge(all);
        let (_, events) = self.load_range_events(start, end)?;
        let present = super::time_buckets::resolve_time_slices(&events, start, end)
            .into_iter()
            .filter(|s| events[s.event_index].source != "offline")
            .map(|s| (s.start_ts, s.end_ts))
            .collect::<Vec<_>>();
        let present = merge(present);
        let mut covered_ms = 0;
        for &(a, b) in &all {
            for &(c, d) in &present {
                covered_ms += (b.min(d) - a.max(c)).max(0);
            }
        }
        let busy = seconds(&all);
        let mut by_day = serde_json::Map::new();
        if end > start {
            if let Some(dt) = Local.timestamp_millis_opt(start).single() {
                let mut day = dt.date_naive();
                while local_midnight_ms(day) < end {
                    let next = day.succ_opt().unwrap();
                    by_day.insert(
                        day.to_string(),
                        json!(seconds(&clip(
                            &all,
                            local_midnight_ms(day),
                            local_midnight_ms(next)
                        ))),
                    );
                    day = next;
                }
            }
        }
        let totals = |groups: HashMap<String, Vec<(i64, i64)>>| -> HashMap<String, i64> {
            groups
                .into_iter()
                .map(|(key, spans)| (key, seconds(&merge(spans))))
                .collect()
        };
        Ok(
            json!({"agent_busy_sec":busy,"session_work_sec":session_work,"sessions":sessions,"by_agent":totals(by_agent),"by_project":totals(by_project),"while_away_sec":(busy-covered_ms/1000).max(0),"intervals":all,"by_day":by_day}),
        )
    }
    pub fn clear_agent_records(&self) -> Result<u64> {
        let mut conn = self.connect()?;
        let tx = conn.transaction()?;
        let count = tx.execute("DELETE FROM agent_events", [])?;
        tx.execute("DELETE FROM agent_sessions", [])?;
        tx.execute(
            "DELETE FROM settings WHERE key='agentlog_last_ingest_at'",
            [],
        )?;
        tx.commit()?;
        Ok(count as u64)
    }
    pub fn prune_agent_records(&self, days: u32, now: i64) -> Result<()> {
        if days == 0 {
            return Ok(());
        }
        let mut conn = self.connect()?;
        let tx = conn.transaction()?;
        let cutoff = now - i64::from(days) * 86_400_000;
        tx.execute("DELETE FROM agent_events WHERE session_id IN (SELECT id FROM agent_sessions WHERE last_event_at<?1)",[cutoff])?;
        tx.execute(
            "DELETE FROM agent_sessions WHERE last_event_at<?1",
            [cutoff],
        )?;
        tx.commit()
    }
}
const MAX_TITLE_INPUT: usize = 256 * 1024;

#[cfg(test)]
mod tests;
