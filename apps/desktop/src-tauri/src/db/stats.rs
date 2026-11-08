/*
[INPUT]  : DbManager, Event, CategoryRules
[OUTPUT] : Today stats, daily stats, ranged trends, heatmap data
[POS]    : Db module - statistics aggregation layer
[DECISION]: Use Rust-side clipping and bucket allocation so chart semantics stay
            correct across hour/day/month boundaries.
*/
use super::*;
use super::classifier::Classifier;
use super::time_buckets::{
    aggregate_category_totals, aggregate_process_stats, clipped_span_sec,
    distribute_time_buckets, resolve_display_category, resolve_time_slices, BucketGranularity,
    StatEvent, TimeBucket,
};
use sysinfo::System;

/// Upper bound on how long a single stored event may be. Used as a lower bound
/// on `start_ts` so range queries can use the start_ts index instead of scanning
/// the whole table (offline records such as a long trip are the longest rows).
pub(crate) const MAX_EVENT_SPAN_MS: i64 = 31 * 24 * 3600 * 1000;

/// Local midnight of `date` in ms, tolerant to DST gaps (never panics).
pub(crate) fn local_midnight_ms(date: chrono::NaiveDate) -> i64 {
    let naive = date.and_hms_opt(0, 0, 0).expect("midnight is always valid");
    Local
        .from_local_datetime(&naive)
        .earliest()
        .map(|dt| dt.timestamp_millis())
        .unwrap_or_else(|| naive.and_utc().timestamp_millis())
}

impl DbManager {
    /// Raw events overlapping [start_ts, end_ts) with the unified classifier
    /// applied. Every view (stats, details, AI, export) goes through here so
    /// they agree on which rows count and which category they belong to.
    pub(crate) fn load_range_events(&self, start_ts: i64, end_ts: i64) -> Result<(Vec<Event>, Vec<StatEvent>)> {
        let conn = self.connect()?;
        let classifier = Classifier::load(&conn)?;
        let mut stmt = conn.prepare(
            "SELECT id, source, start_ts, end_ts, app_or_domain, title, url, path, page_type, is_redacted
             FROM events
             WHERE end_ts > ?1 AND start_ts < ?2 AND start_ts > ?3
               AND source IN ('desktop', 'offline', 'web')
             ORDER BY start_ts ASC, id ASC",
        )?;

        let rows = stmt.query_map([start_ts, end_ts, start_ts - MAX_EVENT_SPAN_MS], |row| {
            Ok(Event {
                id: row.get(0)?,
                source: row.get(1)?,
                start_ts: row.get(2)?,
                end_ts: row.get(3)?,
                app_or_domain: row.get(4)?,
                title: row.get::<_, Option<String>>(5)?.unwrap_or_default(),
                url: row.get(6)?,
                path: row.get(7)?,
                page_type: row.get(8)?,
                is_redacted: row.get::<_, Option<i32>>(9)?.unwrap_or(0) != 0,
            })
        })?;

        let events: Vec<Event> = rows.filter_map(|row| row.ok()).collect();
        let stat_events = events
            .iter()
            .map(|event| StatEvent {
                start_ts: event.start_ts,
                end_ts: event.end_ts,
                source: event.source.clone(),
                app_or_domain: event.app_or_domain.clone(),
                matched_category: classifier.classify(&event.source, &event.app_or_domain, event.url.as_deref()),
                path: event.path.clone(),
            })
            .collect();
        Ok((events, stat_events))
    }

    fn load_stat_events(&self, start_ts: i64, end_ts: i64) -> Result<Vec<StatEvent>> {
        Ok(self.load_range_events(start_ts, end_ts)?.1)
    }

    /// Events overlapping the range, each with its category, the part inside
    /// the range and the seconds it actually "wins" after overlap resolution.
    /// Sum of `effective_sec` == the stats `total` for the same range.
    pub(crate) fn detailed_events_in_range(&self, start_ts: i64, end_ts: i64) -> Result<Vec<DetailedEvent>> {
        let (events, stat_events) = self.load_range_events(start_ts, end_ts)?;
        let slices = resolve_time_slices(&stat_events, start_ts, end_ts);
        let mut effective = vec![0_i64; events.len()];
        for slice in &slices {
            let sec = (slice.end_ts - slice.start_ts) / 1000;
            if sec > 0 {
                effective[slice.event_index] += sec;
            }
        }

        let mut detailed: Vec<DetailedEvent> = events
            .into_iter()
            .zip(stat_events)
            .enumerate()
            .map(|(index, (event, stat))| {
                let clipped_start_ts = event.start_ts.max(start_ts);
                let clipped_end_ts = event.end_ts.min(end_ts).max(clipped_start_ts);
                DetailedEvent {
                    category: resolve_display_category(&stat.source, stat.matched_category.as_deref()),
                    clipped_start_ts,
                    clipped_end_ts,
                    effective_sec: effective[index],
                    event,
                }
            })
            .collect();
        detailed.reverse(); // newest first
        Ok(detailed)
    }

    fn serialize_bucket(bucket: TimeBucket, label: String) -> serde_json::Value {
        let mut json_obj = serde_json::Map::new();
        json_obj.insert("label".to_string(), serde_json::json!(label));
        json_obj.insert("bucket_key".to_string(), serde_json::json!(bucket.bucket_key));
        json_obj.insert(
            "bucket_start_ts".to_string(),
            serde_json::json!(bucket.bucket_start_ts),
        );
        json_obj.insert(
            "bucket_end_ts".to_string(),
            serde_json::json!(bucket.bucket_end_ts),
        );
        json_obj.insert(
            "bucket_capacity_sec".to_string(),
            serde_json::json!(bucket.bucket_capacity_sec),
        );
        json_obj.insert("total".to_string(), serde_json::json!(bucket.total));

        for (category, duration) in bucket.categories {
            json_obj.insert(category, serde_json::json!(duration));
        }

        serde_json::Value::Object(json_obj)
    }

    fn build_day_stats_payload(
        &self,
        start_ts: i64,
        end_ts: i64,
        total_run_time_override: Option<i64>,
    ) -> Result<serde_json::Value> {
        let events = self.load_stat_events(start_ts, end_ts)?;
        let slices = resolve_time_slices(&events, start_ts, end_ts);
        let stats = aggregate_process_stats(&slices);
        let categories_map = aggregate_category_totals(&slices);
        let hourly = distribute_time_buckets(start_ts, end_ts, BucketGranularity::Hour, &slices)
            .into_iter()
            .enumerate()
            .map(|(hour, bucket)| {
                let mut bucket_json = Self::serialize_bucket(bucket, format!("{}:00", hour));
                if let Some(obj) = bucket_json.as_object_mut() {
                    obj.insert("hour".to_string(), serde_json::json!(hour));
                }
                bucket_json
            })
            .collect::<Vec<_>>();
        let total: i64 = categories_map.values().sum();
        let total_run_time =
            total_run_time_override.unwrap_or_else(|| clipped_span_sec(&events, start_ts, end_ts));

        Ok(serde_json::json!({
            "stats": stats,
            "categories": categories_map,
            "hourly": hourly,
            "total": total,
            "total_run_time": total_run_time
        }))
    }

    fn range_bucket_label(range: &str, bucket: &TimeBucket) -> String {
        let bucket_start = Local
            .timestamp_millis_opt(bucket.bucket_start_ts)
            .single()
            .unwrap_or_else(Local::now);

        match range {
            "week" => match bucket_start.weekday() {
                chrono::Weekday::Mon => "周一".to_string(),
                chrono::Weekday::Tue => "周二".to_string(),
                chrono::Weekday::Wed => "周三".to_string(),
                chrono::Weekday::Thu => "周四".to_string(),
                chrono::Weekday::Fri => "周五".to_string(),
                chrono::Weekday::Sat => "周六".to_string(),
                chrono::Weekday::Sun => "周日".to_string(),
            },
            "month" => format!("{:02}", bucket_start.day()),
            "year" => format!("{}月", bucket_start.month()),
            _ => bucket.bucket_key.clone(),
        }
    }

    /// 获取今日统计数据
    pub fn get_today_stats(&self) -> Result<serde_json::Value> {
        let now = Local::now();
        let today = now.date_naive();
        let today_start = local_midnight_ms(today);
        let next_day = local_midnight_ms(today.succ_opt().unwrap_or(today));

        // [FIX] System::uptime() is time since boot (possibly days, incl. sleep).
        // Clip it to today so "today's run time" never exceeds the elapsed day.
        let now_ms = now.timestamp_millis();
        let boot_ms = now_ms - (System::uptime() as i64) * 1000;
        let run_time_sec = (now_ms - boot_ms.max(today_start)).max(0) / 1000;

        self.build_day_stats_payload(today_start, next_day, Some(run_time_sec))
    }

    /// 获取指定日期的统计数据
    pub fn get_stats_by_date(&self, date_str: &str) -> Result<serde_json::Value> {
        let date = chrono::NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
            .unwrap_or_else(|_| Local::now().date_naive());

        let start_ts = local_midnight_ms(date);
        let next_day = local_midnight_ms(date.succ_opt().unwrap_or(date));

        self.build_day_stats_payload(start_ts, next_day, None)
    }

    /// 获取范围统计（周/月/年）
    pub fn get_stats_by_range(&self, range: &str, anchor_date: Option<String>) -> Result<serde_json::Value> {
        // [FIX] Work purely with NaiveDate + from_ymd_opt. The old
        // `with_month(m + 1)` on Jan 29-31 / Mar 31 ... and `with_year(y + 1)`
        // on Feb 29 returned None and panicked (poisoning the DB mutex).
        let anchor: chrono::NaiveDate = anchor_date
            .as_deref()
            .and_then(|d_str| chrono::NaiveDate::parse_from_str(d_str, "%Y-%m-%d").ok())
            .unwrap_or_else(|| Local::now().date_naive());
        let ymd = |y: i32, m: u32, d: u32| chrono::NaiveDate::from_ymd_opt(y, m, d).unwrap_or(anchor);

        let (start_date, end_date) = match range {
            "week" => {
                let weekday = anchor.weekday().num_days_from_monday() as i64;
                let start = anchor - chrono::Duration::days(weekday);
                (start, start + chrono::Duration::days(7))
            }
            "month" => {
                let start = ymd(anchor.year(), anchor.month(), 1);
                let end = if anchor.month() == 12 {
                    ymd(anchor.year() + 1, 1, 1)
                } else {
                    ymd(anchor.year(), anchor.month() + 1, 1)
                };
                (start, end)
            }
            "year" => (ymd(anchor.year(), 1, 1), ymd(anchor.year() + 1, 1, 1)),
            _ => (anchor, anchor.succ_opt().unwrap_or(anchor)),
        };
        let start_ts = local_midnight_ms(start_date);
        let end_ts = local_midnight_ms(end_date);

        let events = self.load_stat_events(start_ts, end_ts)?;
        let slices = resolve_time_slices(&events, start_ts, end_ts);
        let stats = aggregate_process_stats(&slices);
        let categories_map = aggregate_category_totals(&slices);
        let total: i64 = categories_map.values().sum();
        let granularity = if range == "year" {
            BucketGranularity::Month
        } else {
            BucketGranularity::Day
        };
        let trend = distribute_time_buckets(start_ts, end_ts, granularity, &slices)
            .into_iter()
            .map(|bucket| {
                let label = Self::range_bucket_label(range, &bucket);
                Self::serialize_bucket(bucket, label)
            })
            .collect::<Vec<_>>();

        Ok(serde_json::json!({
            "stats": stats,
            "categories": categories_map,
            "trend": trend,
            "hourly": [],
            "total": total
        }))
    }

    /// 获取热力图数据
    pub fn get_heatmap_data(&self, year: i32) -> Result<serde_json::Value> {
        // [FIX] Reuse the same overlap resolution + day bucketing as the other
        // views: the old raw SUM(end_ts - start_ts) double-counted desktop time
        // that overlaps offline records and booked cross-midnight events
        // entirely on their start day.
        let start_date = chrono::NaiveDate::from_ymd_opt(year, 1, 1)
            .unwrap_or_else(|| Local::now().date_naive());
        let end_date = chrono::NaiveDate::from_ymd_opt(year + 1, 1, 1)
            .unwrap_or_else(|| start_date + chrono::Duration::days(365));
        let start_ts = local_midnight_ms(start_date);
        let end_ts = local_midnight_ms(end_date);

        let events = self.load_stat_events(start_ts, end_ts)?;
        let slices = resolve_time_slices(&events, start_ts, end_ts);

        let mut data = serde_json::Map::new();
        for bucket in distribute_time_buckets(start_ts, end_ts, BucketGranularity::Day, &slices) {
            if bucket.total > 0 {
                data.insert(bucket.bucket_key.clone(), serde_json::json!(bucket.total));
            }
        }

        Ok(serde_json::Value::Object(data))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn range_stats_do_not_panic_on_month_end_and_leap_day() {
        let db_path = std::env::temp_dir()
            .join(format!("seedo-stats-test-{}.db", uuid::Uuid::new_v4()))
            .to_string_lossy()
            .to_string();
        let manager = DbManager::new_for_test(db_path.clone());
        for (range, date) in [
            ("month", "2026-01-31"),
            ("month", "2026-03-31"),
            ("month", "2026-12-31"),
            ("year", "2024-02-29"),
            ("week", "2026-01-01"),
        ] {
            let result = manager.get_stats_by_range(range, Some(date.to_string()));
            assert!(result.is_ok(), "{} {}", range, date);
        }
        assert!(manager.get_heatmap_data(2024).is_ok());
        let _ = std::fs::remove_file(db_path);
    }

    fn local_ts(y: i32, m: u32, d: u32, h: u32, min: u32) -> i64 {
        Local.with_ymd_and_hms(y, m, d, h, min, 0).single().unwrap().timestamp_millis()
    }

    #[test]
    fn unicode_rules_survive_category_changes_and_stats_refresh() {
        let path = std::env::temp_dir().join(format!("seedo-unicode-{}.db", uuid::Uuid::new_v4()));
        let manager = DbManager::new_for_test(path.to_string_lossy().into_owned());
        let conn = manager.connect().unwrap();
        conn.execute(
            "INSERT INTO categories (id, name, color) VALUES ('Work', '工作', '#123456')",
            [],
        ).unwrap();
        let start = local_ts(2026, 11, 8, 9, 0);
        for (index, app) in ["微信", "飞书.exe", "测试应用", "a😀"].iter().enumerate() {
            let event_start = start + index as i64 * 60_000;
            conn.execute(
                "INSERT INTO events (source, start_ts, end_ts, app_or_domain, title)
                 VALUES ('desktop', ?1, ?2, ?3, '合成测试')",
                params![event_start, event_start + 60_000, app],
            ).unwrap();
        }
        drop(conn);
        let rule = manager.create_rule(
            "中文规则".into(), "Work".into(), 10, r#"{"keyword":"微信，飞书，测试应用，a😀"}"#.into(),
        ).unwrap();
        assert_eq!(manager.get_stats_by_date("2026-11-08").unwrap()["categories"]["Work"], 240);
        manager.set_category_rule("微信", "Offline").unwrap();
        assert_eq!(manager.get_stats_by_date("2026-11-08").unwrap()["categories"]["Work"], 180);
        for range in ["week", "month", "year"] {
            assert_eq!(manager.get_stats_by_range(range, Some("2026-11-08".into())).unwrap()["total"], 240);
        }
        assert_eq!(manager.get_heatmap_data(2026).unwrap()["2026-11-08"], 240);
        assert_eq!(manager.get_activities_by_date("2026-11-08").unwrap().len(), 4);
        manager.delete_rule(rule.id).unwrap();
        assert_eq!(manager.get_stats_by_date("2026-11-08").unwrap()["categories"]["Unclassified"], 180);
        let _ = std::fs::remove_file(path);
    }

    #[test]
    fn details_ai_export_and_stats_agree_on_overlap_cross_midnight_and_rules() {
        let db_path = std::env::temp_dir()
            .join(format!("seedo-consistency-test-{}.db", uuid::Uuid::new_v4()))
            .to_string_lossy()
            .to_string();
        let manager = DbManager::new_for_test(db_path.clone());
        let conn = manager.connect().unwrap();
        conn.execute(
            "INSERT INTO categories (id, name, color, icon_type, icon_value) VALUES ('Work', 'Work', '#111111', 'emoji', '?')",
            [],
        )
        .unwrap();
        drop(conn);
        // Keyword rule created through the same API the UI uses
        manager
            .create_rule("Work".into(), "Work".into(), 0, r#"{"keyword":"MyEditor.exe"}"#.into())
            .unwrap();

        let insert = |source: &str, start: i64, end: i64, app: &str| {
            let conn = manager.connect().unwrap();
            conn.execute(
                "INSERT INTO events (source, start_ts, end_ts, app_or_domain, title, url, path, page_type, is_redacted)
                 VALUES (?1, ?2, ?3, ?4, 't', NULL, NULL, 'unknown', 0)",
                params![source, start, end, app],
            )
            .unwrap();
        };
        // Desktop 09:00-11:00 with an overlapping meeting 10:00-11:00
        insert("desktop", local_ts(2026, 3, 10, 9, 0), local_ts(2026, 3, 10, 11, 0), "MyEditor");
        insert("offline", local_ts(2026, 3, 10, 10, 0), local_ts(2026, 3, 10, 11, 0), "meeting");
        // Cross-midnight rest 23:30 (day before) - 00:30
        insert("offline", local_ts(2026, 3, 9, 23, 30), local_ts(2026, 3, 10, 0, 30), "rest");

        let stats = manager.get_stats_by_date("2026-03-10").unwrap();
        let total = stats["total"].as_i64().unwrap();
        assert_eq!(total, 3 * 3600 + 1800 - 3600 + 0); // 2h desktop/meeting + 30min rest
        assert_eq!(stats["categories"]["Work"].as_i64(), Some(3600));

        let details = manager.get_activities_by_date("2026-03-10").unwrap();
        assert_eq!(details.len(), 3);
        let effective: i64 = details.iter().map(|d| d.effective_sec).sum();
        assert_eq!(effective, total);
        let editor = details.iter().find(|d| d.event.app_or_domain == "MyEditor").unwrap();
        assert_eq!(editor.category, "Work");
        assert_eq!(editor.effective_sec, 3600);
        let rest = details.iter().find(|d| d.event.app_or_domain == "rest").unwrap();
        assert_eq!(rest.clipped_start_ts, local_ts(2026, 3, 10, 0, 0));
        assert_eq!(rest.effective_sec, 1800);

        let ai = manager.get_activities_for_ai("2026-03-10").unwrap();
        let ai_total: i64 = ai.as_array().unwrap().iter().map(|a| a["duration"].as_i64().unwrap()).sum();
        assert_eq!(ai_total, total);
        let meeting = ai.as_array().unwrap().iter().find(|a| a["category"] == "Offline" && a["app"] == "会议");
        assert!(meeting.is_some(), "offline rows use the tag label: {:?}", ai);

        let (day_start, day_end) = (local_ts(2026, 3, 10, 0, 0), local_ts(2026, 3, 11, 0, 0));
        let json = crate::export::export_standard_package(&manager, day_start, day_end, "today", false).unwrap();
        let export: serde_json::Value = serde_json::from_str(&json).unwrap();
        assert_eq!(export["summary"]["total_duration_sec"].as_i64(), Some(total));
        assert_eq!(export["events"].as_array().unwrap().len(), 3);

        let offline = manager.get_offline_activities("2026-03-10").unwrap();
        let rest_row = offline.iter().find(|r| r["tag_id"] == "rest").unwrap();
        assert_eq!(rest_row["clipped_duration"].as_i64(), Some(1800));
        assert_eq!(rest_row["crosses_day"].as_bool(), Some(true));

        let _ = std::fs::remove_file(db_path);
    }
}
