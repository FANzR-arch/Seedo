use super::*;
fn events(items: &[(&str, i64)]) -> Vec<AgentEvent> {
    items
        .iter()
        .map(|(kind, ts)| AgentEvent {
            kind: (*kind).into(),
            ts: *ts * 1000,
        })
        .collect()
}
#[test]
fn intervals_cover_turns_idle_running_and_session_end() {
    for (input, now, expected) in [
        (
            vec![("prompt", 0), ("turn_end", 300)],
            400,
            vec![(0, 300_000)],
        ),
        (
            vec![("prompt", 0), ("heartbeat", 300)],
            400,
            vec![(0, 400_000)],
        ),
        (
            vec![("prompt", 0), ("heartbeat", 300)],
            1200,
            vec![(0, 360_000)],
        ),
        (
            vec![("prompt", 0), ("heartbeat", 900)],
            1800,
            vec![(0, 60_000), (900_000, 960_000)],
        ),
        (
            vec![
                ("prompt", 0),
                ("turn_end", 60),
                ("prompt", 120),
                ("session_end", 180),
                ("prompt", 190),
            ],
            240,
            vec![(0, 60_000), (120_000, 180_000)],
        ),
        (vec![("session_start", 0)], 400, vec![]),
    ] {
        assert_eq!(working_intervals(&events(&input), now * 1000), expected);
    }
    assert_eq!(
        clip(&[(0, 120_000)], 60_000, 90_000),
        vec![(60_000, 90_000)]
    );
}

#[test]
fn historical_queries_exclude_empty_days_and_current_running_state() {
    let dir = std::env::temp_dir().join(format!("seedo-history-{}", uuid::Uuid::new_v4()));
    let db = DbManager::new_for_test(dir.join("test.db").to_string_lossy().into());
    let day = chrono::NaiveDate::from_ymd_opt(2026, 11, 5).unwrap();
    let start = local_midnight_ms(day);
    let today = local_midnight_ms(day + chrono::Duration::days(3));
    let now = today + 12 * 3600_000;
    let make = |id: &str, event: &str, ts| json!({"event_id":id,"agent":"codex","session_id":"long-session","event":event,"ts":ts});
    db.ingest_agent_events(
        &[
            make("old-prompt", "prompt", start + 9 * 3600_000),
            make("old-stop", "turn_end", start + 9 * 3600_000 + 300_000),
            make("new-prompt", "prompt", now - 120_000),
            make("new-heartbeat", "heartbeat", now - 30_000),
        ],
        &json!({"agentlog_capture":"metadata","agentlog_exclude":[]}),
        now,
    )
    .unwrap();
    let old = db
        .get_agent_summary(start, start + 86_400_000, now)
        .unwrap();
    assert_eq!(old["sessions"].as_array().unwrap().len(), 1);
    assert_eq!(old["sessions"][0]["running"], false);
    let empty = db
        .get_agent_summary(start + 86_400_000, start + 2 * 86_400_000, now)
        .unwrap();
    assert!(empty["sessions"].as_array().unwrap().is_empty());
    let current = db
        .get_agent_summary(today, today + 86_400_000, now)
        .unwrap();
    assert_eq!(current["sessions"][0]["running"], true);
    let _ = std::fs::remove_dir_all(dir);
}
#[test]
fn shared_redaction_cases_and_unicode_limit() {
    let cases: Vec<(String, String)> = serde_json::from_str(include_str!(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../../integrations/agent-kit/tests/fixtures/redaction-cases.json"
    )))
    .unwrap();
    for (input, expected) in cases {
        assert_eq!(sanitize_title(&input), expected);
    }
    assert_eq!(sanitize_title(&"中".repeat(120)).chars().count(), 80);
}
#[test]
fn ingestion_dedup_parallel_union_away_and_stats_isolation() {
    let dir = std::env::temp_dir().join(format!("seedo-agent-{}", uuid::Uuid::new_v4()));
    let db = DbManager::new_for_test(dir.join("test.db").to_string_lossy().into());
    let day = chrono::NaiveDate::from_ymd_opt(2026, 11, 7).unwrap();
    let start = local_midnight_ms(day);
    let now = start + 3600_000;
    let cfg = json!({"agentlog_capture":"title","agentlog_exclude":[]});
    let before = db.get_stats_by_date("2026-11-07").unwrap();
    let make = |id: &str, session: &str, kind: &str, offset: i64| json!({"event_id":id,"agent":"codex","session_id":session,"event":kind,"ts":start+offset*1000,"cwd":dir,"title":"ghp_abcdefghijklmnopqrst123"});
    let input = vec![
        make("a", "one", "prompt", 0),
        make("b", "one", "turn_end", 300),
        make("c", "two", "prompt", 120),
        make("d", "two", "turn_end", 420),
    ];
    let result = db.ingest_agent_events(&input, &cfg, now).unwrap();
    assert_eq!(result["accepted"], 4);
    assert_eq!(
        db.ingest_agent_events(&input, &cfg, now).unwrap()["duplicates"],
        4
    );
    let after = db.get_stats_by_date("2026-11-07").unwrap();
    assert_eq!(before["total"], after["total"]);
    assert_eq!(before["categories"], after["categories"]);
    let summary = db
        .get_agent_summary(start, start + 86_400_000, now)
        .unwrap();
    assert_eq!(summary["agent_busy_sec"], 420);
    assert_eq!(summary["session_work_sec"], 600);
    assert_eq!(summary["while_away_sec"], 420);
    assert_eq!(summary["sessions"][0]["prompt_count"], 1);
    assert_eq!(summary["sessions"][0]["title"], "[已隐藏]");
    db.insert_events_batch(&vec![
        Event {
            id: None,
            source: "desktop".into(),
            start_ts: start,
            end_ts: start + 420_000,
            app_or_domain: "editor".into(),
            title: String::new(),
            url: None,
            path: None,
            page_type: None,
            is_redacted: false,
        },
        Event {
            id: None,
            source: "offline".into(),
            start_ts: start + 60_000,
            end_ts: start + 120_000,
            app_or_domain: "break".into(),
            title: String::new(),
            url: None,
            path: None,
            page_type: None,
            is_redacted: false,
        },
    ])
    .unwrap();
    assert_eq!(
        db.get_agent_summary(start, start + 86_400_000, now)
            .unwrap()["while_away_sec"],
        60
    );
    let invalid = vec![make("old", "three", "prompt", -93 * 86400)];
    assert_eq!(
        db.ingest_agent_events(&invalid, &cfg, now).unwrap()["rejected"]
            .as_array()
            .unwrap()
            .len(),
        1
    );
    let excluded = json!({"agentlog_capture":"title","agentlog_exclude":[dir.to_string_lossy().to_uppercase().replace('\\',"/")]});
    assert_eq!(
        db.ingest_agent_events(&[make("skip", "three", "prompt", 200)], &excluded, now)
            .unwrap()["skipped"],
        1
    );
    let mut metadata = make("meta", "meta", "prompt", 500);
    metadata["cwd"] = json!(dir.join("nested"));
    std::fs::create_dir_all(dir.join("nested")).unwrap();
    std::fs::create_dir(dir.join(".git")).unwrap();
    db.ingest_agent_events(
        &[metadata],
        &json!({"agentlog_capture":"metadata","agentlog_exclude":[]}),
        now,
    )
    .unwrap();
    let summary = db
        .get_agent_summary(start, start + 86_400_000, now)
        .unwrap();
    let meta = summary["sessions"]
        .as_array()
        .unwrap()
        .iter()
        .find(|s| s["started_at"] == start + 500_000)
        .unwrap();
    assert!(meta["title"].is_null());
    assert_eq!(
        meta["project"],
        dir.file_name().unwrap().to_string_lossy().as_ref()
    );
    assert_eq!(db.clear_agent_records().unwrap(), 5);
    assert!(db.get_agent_summary(start, now, now).unwrap()["sessions"]
        .as_array()
        .unwrap()
        .is_empty());
    let _ = std::fs::remove_dir_all(dir);
}
