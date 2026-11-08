use super::*;
use chrono::Duration;
use std::collections::HashMap;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum BucketGranularity {
    Hour,
    Day,
    Month,
}

#[derive(Debug, Clone)]
pub(crate) struct StatEvent {
    pub start_ts: i64,
    pub end_ts: i64,
    pub source: String,
    pub app_or_domain: String,
    pub matched_category: Option<String>,
    pub path: Option<String>,
}

#[derive(Debug, Clone)]
pub(crate) struct ResolvedSlice {
    /// Index of the source event in the `events` slice passed to `resolve_time_slices`.
    pub event_index: usize,
    pub start_ts: i64,
    pub end_ts: i64,
    pub category: String,
    pub process_name: String,
    pub path: Option<String>,
}

#[derive(Debug, Clone)]
pub(crate) struct TimeBucket {
    pub bucket_key: String,
    pub bucket_start_ts: i64,
    pub bucket_end_ts: i64,
    pub bucket_capacity_sec: i64,
    pub total: i64,
    pub categories: HashMap<String, i64>,
}

#[derive(Debug, Clone)]
struct PreparedEvent {
    event_index: usize,
    start_ts: i64,
    end_ts: i64,
    source_priority: i32,
    specificity: i32,
    category: String,
    process_name: String,
    path: Option<String>,
}

pub(crate) fn resolve_display_category(source: &str, matched_category: Option<&str>) -> String {
    if source == "offline" {
        "Offline".to_string()
    } else {
        matched_category.unwrap_or("Unclassified").to_string()
    }
}

pub(crate) fn resolve_process_name(source: &str, app_or_domain: &str) -> String {
    if source == "offline" {
        "Offline Activity".to_string()
    } else {
        app_or_domain.to_string()
    }
}

pub(crate) fn clipped_bounds(
    event_start_ts: i64,
    event_end_ts: i64,
    range_start_ts: i64,
    range_end_ts: i64,
) -> Option<(i64, i64)> {
    let clipped_start = event_start_ts.max(range_start_ts);
    let clipped_end = event_end_ts.min(range_end_ts);
    if clipped_end <= clipped_start {
        None
    } else {
        Some((clipped_start, clipped_end))
    }
}

pub(crate) fn aggregate_process_stats(slices: &[ResolvedSlice]) -> Vec<serde_json::Value> {
    let mut aggregates: HashMap<String, (i64, String, Option<String>)> = HashMap::new();

    for slice in slices {
        let duration_sec = (slice.end_ts - slice.start_ts) / 1000;
        if duration_sec <= 0 {
            continue;
        }

        let entry = aggregates
            .entry(slice.process_name.clone())
            .or_insert_with(|| (0, slice.category.clone(), slice.path.clone()));

        entry.0 += duration_sec;
        entry.1 = slice.category.clone();
        if entry.2.is_none() && slice.path.is_some() {
            entry.2 = slice.path.clone();
        }
    }

    let mut stats: Vec<serde_json::Value> = aggregates
        .into_iter()
        .map(|(process_name, (total_duration, category, path))| {
            serde_json::json!({
                "process_name": process_name,
                "total_duration": total_duration,
                "category": category,
                "path": path
            })
        })
        .collect();

    stats.sort_by(|a, b| {
        let a_duration = a
            .get("total_duration")
            .and_then(|value| value.as_i64())
            .unwrap_or(0);
        let b_duration = b
            .get("total_duration")
            .and_then(|value| value.as_i64())
            .unwrap_or(0);
        b_duration.cmp(&a_duration)
    });

    stats
}

pub(crate) fn aggregate_category_totals(slices: &[ResolvedSlice]) -> HashMap<String, i64> {
    let mut totals: HashMap<String, i64> = HashMap::new();

    for slice in slices {
        let duration_sec = (slice.end_ts - slice.start_ts) / 1000;
        if duration_sec <= 0 {
            continue;
        }

        *totals.entry(slice.category.clone()).or_insert(0) += duration_sec;
    }

    totals
}

pub(crate) fn clipped_span_sec(
    events: &[StatEvent],
    range_start_ts: i64,
    range_end_ts: i64,
) -> i64 {
    let mut min_start: Option<i64> = None;
    let mut max_end: Option<i64> = None;

    for event in events {
        if let Some((clipped_start, clipped_end)) =
            clipped_bounds(event.start_ts, event.end_ts, range_start_ts, range_end_ts)
        {
            min_start = Some(min_start.map_or(clipped_start, |current| current.min(clipped_start)));
            max_end = Some(max_end.map_or(clipped_end, |current| current.max(clipped_end)));
        }
    }

    match (min_start, max_end) {
        (Some(start), Some(end)) if end > start => (end - start) / 1000,
        _ => 0,
    }
}

pub(crate) fn resolve_time_slices(
    events: &[StatEvent],
    range_start_ts: i64,
    range_end_ts: i64,
) -> Vec<ResolvedSlice> {
    let prepared_events = prepare_events(events, range_start_ts, range_end_ts);
    if prepared_events.is_empty() {
        return Vec::new();
    }

    let mut boundaries: Vec<(i64, bool, usize)> = Vec::with_capacity(prepared_events.len() * 2);
    for (index, event) in prepared_events.iter().enumerate() {
        boundaries.push((event.start_ts, true, index));
        boundaries.push((event.end_ts, false, index));
    }

    boundaries.sort_by(|a, b| match a.0.cmp(&b.0) {
        std::cmp::Ordering::Equal => match (a.1, b.1) {
            (false, true) => std::cmp::Ordering::Less,
            (true, false) => std::cmp::Ordering::Greater,
            _ => a.2.cmp(&b.2),
        },
        other => other,
    });

    let mut active_indices: Vec<usize> = Vec::new();
    let mut slices: Vec<ResolvedSlice> = Vec::new();
    let mut cursor = boundaries[0].0;
    let mut position = 0;

    while position < boundaries.len() {
        let current_time = boundaries[position].0;

        if cursor < current_time {
            if let Some(active_index) = pick_active_event(&active_indices, &prepared_events) {
                push_slice(
                    &mut slices,
                    &prepared_events[active_index],
                    cursor,
                    current_time,
                );
            }
            cursor = current_time;
        }

        while position < boundaries.len() && boundaries[position].0 == current_time {
            let (_, is_start, event_index) = boundaries[position];
            if is_start {
                active_indices.push(event_index);
            } else {
                active_indices.retain(|active_index| *active_index != event_index);
            }
            position += 1;
        }
    }

    slices
}

pub(crate) fn distribute_time_buckets(
    range_start_ts: i64,
    range_end_ts: i64,
    granularity: BucketGranularity,
    slices: &[ResolvedSlice],
) -> Vec<TimeBucket> {
    let mut buckets = build_time_buckets(range_start_ts, range_end_ts, granularity);

    for slice in slices {
        let mut cursor = slice.start_ts;

        while cursor < slice.end_ts {
            let Some(bucket_index) = buckets.iter().position(|bucket| {
                cursor >= bucket.bucket_start_ts && cursor < bucket.bucket_end_ts
            }) else {
                break;
            };

            let bucket_end_ts = buckets[bucket_index].bucket_end_ts;
            let slice_end_ts = slice.end_ts.min(bucket_end_ts);
            let slice_sec = (slice_end_ts - cursor) / 1000;

            if slice_sec > 0 {
                let bucket = &mut buckets[bucket_index];
                *bucket
                    .categories
                    .entry(slice.category.clone())
                    .or_insert(0) += slice_sec;
                bucket.total += slice_sec;
            }

            cursor = slice_end_ts;
        }
    }

    buckets
}

fn prepare_events(
    events: &[StatEvent],
    range_start_ts: i64,
    range_end_ts: i64,
) -> Vec<PreparedEvent> {
    events
        .iter()
        .enumerate()
        .filter_map(|(event_index, event)| {
            let (start_ts, end_ts) =
                clipped_bounds(event.start_ts, event.end_ts, range_start_ts, range_end_ts)?;

            Some(PreparedEvent {
                event_index,
                start_ts,
                end_ts,
                source_priority: source_priority(&event.source),
                specificity: if event.source == "offline" || event.matched_category.is_some() {
                    1
                } else {
                    0
                },
                category: resolve_display_category(&event.source, event.matched_category.as_deref()),
                process_name: resolve_process_name(&event.source, &event.app_or_domain),
                path: event.path.clone(),
            })
        })
        .collect()
}

fn source_priority(source: &str) -> i32 {
    match source {
        "offline" => 3,
        "web" => 2,
        _ => 1,
    }
}

fn pick_active_event(active_indices: &[usize], events: &[PreparedEvent]) -> Option<usize> {
    active_indices.iter().copied().max_by(|left, right| {
        let left_event = &events[*left];
        let right_event = &events[*right];

        (
            left_event.source_priority,
            left_event.specificity,
            left_event.start_ts,
            left_event.end_ts,
        )
            .cmp(&(
                right_event.source_priority,
                right_event.specificity,
                right_event.start_ts,
                right_event.end_ts,
            ))
    })
}

fn push_slice(
    slices: &mut Vec<ResolvedSlice>,
    event: &PreparedEvent,
    start_ts: i64,
    end_ts: i64,
) {
    if end_ts <= start_ts {
        return;
    }

    if let Some(last_slice) = slices.last_mut() {
        // Only merge pieces of the same source event so every slice can be
        // attributed back to exactly one event (details/export use this).
        if last_slice.end_ts == start_ts
            && last_slice.event_index == event.event_index
            && last_slice.category == event.category
            && last_slice.process_name == event.process_name
            && last_slice.path == event.path
        {
            last_slice.end_ts = end_ts;
            return;
        }
    }

    slices.push(ResolvedSlice {
        event_index: event.event_index,
        start_ts,
        end_ts,
        category: event.category.clone(),
        process_name: event.process_name.clone(),
        path: event.path.clone(),
    });
}

fn build_time_buckets(
    range_start_ts: i64,
    range_end_ts: i64,
    granularity: BucketGranularity,
) -> Vec<TimeBucket> {
    let mut buckets = Vec::new();
    let mut current_dt = Local
        .timestamp_millis_opt(range_start_ts)
        .single()
        .unwrap_or_else(Local::now);

    while current_dt.timestamp_millis() < range_end_ts {
        let next_dt = next_bucket_start(current_dt, granularity);
        let bucket_start_ts = current_dt.timestamp_millis();
        let bucket_end_ts = next_dt.timestamp_millis().min(range_end_ts);
        let bucket_capacity_sec = (bucket_end_ts - bucket_start_ts) / 1000;

        buckets.push(TimeBucket {
            bucket_key: bucket_key(current_dt, granularity),
            bucket_start_ts,
            bucket_end_ts,
            bucket_capacity_sec,
            total: 0,
            categories: HashMap::new(),
        });

        current_dt = next_dt;
    }

    buckets
}

fn next_bucket_start(
    current_dt: chrono::DateTime<Local>,
    granularity: BucketGranularity,
) -> chrono::DateTime<Local> {
    match granularity {
        BucketGranularity::Hour => current_dt + Duration::hours(1),
        BucketGranularity::Day => current_dt + Duration::days(1),
        BucketGranularity::Month => {
            let next_month = if current_dt.month() == 12 {
                current_dt
                    .date_naive()
                    .with_year(current_dt.year() + 1)
                    .unwrap()
                    .with_month(1)
                    .unwrap()
            } else {
                current_dt
                    .date_naive()
                    .with_month(current_dt.month() + 1)
                    .unwrap()
            };

            next_month
                .with_day(1)
                .unwrap()
                .and_hms_opt(0, 0, 0)
                .unwrap()
                .and_local_timezone(Local)
                .unwrap()
        }
    }
}

fn bucket_key(current_dt: chrono::DateTime<Local>, granularity: BucketGranularity) -> String {
    match granularity {
        BucketGranularity::Hour => current_dt.format("%Y-%m-%dT%H").to_string(),
        BucketGranularity::Day => current_dt.format("%Y-%m-%d").to_string(),
        BucketGranularity::Month => current_dt.format("%Y-%m").to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn local_ts(year: i32, month: u32, day: u32, hour: u32, minute: u32) -> i64 {
        Local
            .with_ymd_and_hms(year, month, day, hour, minute, 0)
            .single()
            .unwrap()
            .timestamp_millis()
    }

    fn build_event(start_ts: i64, end_ts: i64, source: &str, category: Option<&str>) -> StatEvent {
        StatEvent {
            start_ts,
            end_ts,
            source: source.to_string(),
            app_or_domain: "example".to_string(),
            matched_category: category.map(|value| value.to_string()),
            path: None,
        }
    }

    fn resolve_and_distribute(
        range_start: i64,
        range_end: i64,
        granularity: BucketGranularity,
        events: &[StatEvent],
    ) -> Vec<TimeBucket> {
        let slices = resolve_time_slices(events, range_start, range_end);
        distribute_time_buckets(range_start, range_end, granularity, &slices)
    }

    #[test]
    fn keeps_single_bucket_events_in_one_hour() {
        let range_start = local_ts(2026, 1, 10, 0, 0);
        let range_end = local_ts(2026, 1, 11, 0, 0);
        let event = build_event(
            local_ts(2026, 1, 10, 9, 10),
            local_ts(2026, 1, 10, 9, 40),
            "desktop",
            Some("Work"),
        );

        let buckets = resolve_and_distribute(
            range_start,
            range_end,
            BucketGranularity::Hour,
            &[event],
        );

        assert_eq!(buckets[9].total, 1800);
        assert_eq!(buckets[9].categories.get("Work"), Some(&1800));
        assert_eq!(buckets.iter().map(|bucket| bucket.total).sum::<i64>(), 1800);
    }

    #[test]
    fn splits_cross_hour_events_across_hour_buckets() {
        let range_start = local_ts(2026, 1, 10, 0, 0);
        let range_end = local_ts(2026, 1, 11, 0, 0);
        let event = build_event(
            local_ts(2026, 1, 10, 9, 50),
            local_ts(2026, 1, 10, 10, 20),
            "desktop",
            Some("Work"),
        );

        let buckets = resolve_and_distribute(
            range_start,
            range_end,
            BucketGranularity::Hour,
            &[event],
        );

        assert_eq!(buckets[9].categories.get("Work"), Some(&600));
        assert_eq!(buckets[10].categories.get("Work"), Some(&1200));
    }

    #[test]
    fn splits_cross_day_events_across_day_buckets() {
        let range_start = local_ts(2026, 1, 10, 0, 0);
        let range_end = local_ts(2026, 1, 12, 0, 0);
        let event = build_event(
            local_ts(2026, 1, 10, 23, 30),
            local_ts(2026, 1, 11, 1, 0),
            "desktop",
            Some("Study"),
        );

        let buckets = resolve_and_distribute(
            range_start,
            range_end,
            BucketGranularity::Day,
            &[event],
        );

        assert_eq!(buckets[0].categories.get("Study"), Some(&1800));
        assert_eq!(buckets[1].categories.get("Study"), Some(&3600));
    }

    #[test]
    fn splits_cross_month_events_across_month_buckets() {
        let range_start = local_ts(2026, 1, 1, 0, 0);
        let range_end = local_ts(2027, 1, 1, 0, 0);
        let event = build_event(
            local_ts(2026, 1, 31, 23, 0),
            local_ts(2026, 2, 1, 1, 0),
            "desktop",
            Some("Work"),
        );

        let buckets = resolve_and_distribute(
            range_start,
            range_end,
            BucketGranularity::Month,
            &[event],
        );

        assert_eq!(buckets[0].categories.get("Work"), Some(&3600));
        assert_eq!(buckets[1].categories.get("Work"), Some(&3600));
    }

    #[test]
    fn month_capacity_supports_equal_daily_occupancy_ratios() {
        let range_start = local_ts(2026, 1, 1, 0, 0);
        let range_end = local_ts(2027, 1, 1, 0, 0);
        let feb_event = build_event(
            local_ts(2026, 2, 1, 0, 0),
            local_ts(2026, 2, 17, 8, 0),
            "desktop",
            Some("Work"),
        );
        let mar_event = build_event(
            local_ts(2026, 3, 1, 0, 0),
            local_ts(2026, 3, 19, 2, 0),
            "desktop",
            Some("Study"),
        );

        let buckets = resolve_and_distribute(
            range_start,
            range_end,
            BucketGranularity::Month,
            &[feb_event, mar_event],
        );

        let feb_bucket = buckets
            .iter()
            .find(|bucket| bucket.bucket_key == "2026-02")
            .unwrap();
        let mar_bucket = buckets
            .iter()
            .find(|bucket| bucket.bucket_key == "2026-03")
            .unwrap();
        let feb_ratio = feb_bucket.total as f64 / feb_bucket.bucket_capacity_sec as f64;
        let mar_ratio = mar_bucket.total as f64 / mar_bucket.bucket_capacity_sec as f64;

        assert!((feb_ratio - mar_ratio).abs() < 0.0001);
    }

    #[test]
    fn offline_category_is_always_unified() {
        assert_eq!(resolve_display_category("offline", Some("Work")), "Offline");
        assert_eq!(resolve_display_category("desktop", None), "Unclassified");
    }

    #[test]
    fn overlapping_web_events_override_desktop_time() {
        let range_start = local_ts(2026, 1, 10, 0, 0);
        let range_end = local_ts(2026, 1, 11, 0, 0);
        let events = vec![
            build_event(
                local_ts(2026, 1, 10, 9, 0),
                local_ts(2026, 1, 10, 10, 0),
                "desktop",
                Some("Work"),
            ),
            build_event(
                local_ts(2026, 1, 10, 9, 0),
                local_ts(2026, 1, 10, 10, 0),
                "web",
                Some("Study"),
            ),
        ];

        let slices = resolve_time_slices(&events, range_start, range_end);
        let totals = aggregate_category_totals(&slices);

        assert_eq!(slices.len(), 1);
        assert_eq!(totals.get("Study"), Some(&3600));
        assert!(totals.get("Work").is_none());
    }

    #[test]
    fn overlapping_offline_events_override_other_sources() {
        let range_start = local_ts(2026, 1, 10, 0, 0);
        let range_end = local_ts(2026, 1, 11, 0, 0);
        let events = vec![
            build_event(
                local_ts(2026, 1, 10, 14, 0),
                local_ts(2026, 1, 10, 15, 0),
                "web",
                Some("Work"),
            ),
            build_event(
                local_ts(2026, 1, 10, 14, 15),
                local_ts(2026, 1, 10, 14, 45),
                "offline",
                Some("Exercise"),
            ),
        ];

        let slices = resolve_time_slices(&events, range_start, range_end);
        let totals = aggregate_category_totals(&slices);

        assert_eq!(totals.get("Work"), Some(&1800));
        assert_eq!(totals.get("Offline"), Some(&1800));
        assert_eq!(totals.values().sum::<i64>(), 3600);
    }

    #[test]
    fn total_duration_is_conserved_after_bucket_distribution() {
        let range_start = local_ts(2026, 1, 10, 0, 0);
        let range_end = local_ts(2026, 1, 11, 0, 0);
        let events = vec![
            build_event(
                local_ts(2026, 1, 10, 9, 50),
                local_ts(2026, 1, 10, 10, 20),
                "desktop",
                Some("Work"),
            ),
            build_event(
                local_ts(2026, 1, 10, 12, 0),
                local_ts(2026, 1, 10, 13, 15),
                "offline",
                Some("Study"),
            ),
            build_event(
                local_ts(2026, 1, 10, 12, 30),
                local_ts(2026, 1, 10, 12, 45),
                "web",
                Some("Entertainment"),
            ),
        ];

        let slices = resolve_time_slices(&events, range_start, range_end);
        let expected_total = slices
            .iter()
            .map(|slice| (slice.end_ts - slice.start_ts) / 1000)
            .sum::<i64>();
        let buckets =
            distribute_time_buckets(range_start, range_end, BucketGranularity::Hour, &slices);
        let bucket_total = buckets.iter().map(|bucket| bucket.total).sum::<i64>();

        assert!((expected_total - bucket_total).abs() <= 1);
    }
}
