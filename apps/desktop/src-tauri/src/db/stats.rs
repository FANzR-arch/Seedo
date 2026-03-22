/*
[INPUT]  : DbManager, Event, CategoryRules
[OUTPUT] : Today stats, daily stats, ranged trends, heatmap data
[POS]    : Db module - statistics aggregation layer
[DECISION]: Use Rust-side clipping and bucket allocation so chart semantics stay
            correct across hour/day/month boundaries.
*/
use super::*;
use super::time_buckets::{
    aggregate_category_totals, aggregate_process_stats, clipped_span_sec,
    distribute_time_buckets, resolve_time_slices, BucketGranularity, StatEvent, TimeBucket,
};
use sysinfo::System;

impl DbManager {
    fn load_stat_events(&self, start_ts: i64, end_ts: i64) -> Result<Vec<StatEvent>> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare(
            "SELECT e.start_ts, e.end_ts, e.source, e.app_or_domain, r.category_id, e.path
             FROM events e
             LEFT JOIN category_rules r ON e.app_or_domain = r.app_or_domain
             WHERE e.end_ts > ?1 AND e.start_ts < ?2 AND e.source IN ('desktop', 'offline', 'web')
             ORDER BY e.start_ts ASC",
        )?;

        let rows = stmt.query_map([start_ts, end_ts], |row| {
            Ok(StatEvent {
                start_ts: row.get(0)?,
                end_ts: row.get(1)?,
                source: row.get(2)?,
                app_or_domain: row.get(3)?,
                matched_category: row.get::<_, Option<String>>(4)?,
                path: row.get::<_, Option<String>>(5)?,
            })
        })?;

        Ok(rows.filter_map(|row| row.ok()).collect())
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
        let today_start = now
            .date_naive()
            .and_hms_opt(0, 0, 0)
            .unwrap()
            .and_local_timezone(Local)
            .unwrap()
            .timestamp_millis();
        let next_day = now
            .date_naive()
            .succ_opt()
            .unwrap()
            .and_hms_opt(0, 0, 0)
            .unwrap()
            .and_local_timezone(Local)
            .unwrap()
            .timestamp_millis();

        self.build_day_stats_payload(today_start, next_day, Some(System::uptime() as i64))
    }

    /// 获取指定日期的统计数据
    pub fn get_stats_by_date(&self, date_str: &str) -> Result<serde_json::Value> {
        let date = chrono::NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
            .unwrap_or_else(|_| Local::now().date_naive());

        let start_ts = date
            .and_hms_opt(0, 0, 0)
            .unwrap()
            .and_local_timezone(Local)
            .unwrap()
            .timestamp_millis();
        let next_day = date
            .succ_opt()
            .unwrap()
            .and_hms_opt(0, 0, 0)
            .unwrap()
            .and_local_timezone(Local)
            .unwrap()
            .timestamp_millis();

        self.build_day_stats_payload(start_ts, next_day, None)
    }

    /// 获取范围统计（周/月/年）
    pub fn get_stats_by_range(&self, range: &str, anchor_date: Option<String>) -> Result<serde_json::Value> {
        let anchor = if let Some(d_str) = anchor_date {
            chrono::NaiveDate::parse_from_str(&d_str, "%Y-%m-%d")
                .map(|naive| {
                    naive
                        .and_hms_opt(0, 0, 0)
                        .unwrap()
                        .and_local_timezone(Local)
                        .unwrap()
                })
                .unwrap_or_else(|_| Local::now())
        } else {
            Local::now()
        };

        let (start_ts, end_ts) = match range {
            "week" => {
                let weekday = anchor.weekday().num_days_from_monday();
                let start = (anchor - chrono::Duration::days(weekday as i64))
                    .date_naive()
                    .and_hms_opt(0, 0, 0)
                    .unwrap()
                    .and_local_timezone(Local)
                    .unwrap();
                let end = start + chrono::Duration::days(7);
                (start.timestamp_millis(), end.timestamp_millis())
            }
            "month" => {
                let start = anchor
                    .date_naive()
                    .with_day(1)
                    .unwrap()
                    .and_hms_opt(0, 0, 0)
                    .unwrap()
                    .and_local_timezone(Local)
                    .unwrap();

                let next_month = if anchor.month() == 12 {
                    anchor
                        .date_naive()
                        .with_year(anchor.year() + 1)
                        .unwrap()
                        .with_month(1)
                        .unwrap()
                        .with_day(1)
                        .unwrap()
                } else {
                    anchor
                        .date_naive()
                        .with_month(anchor.month() + 1)
                        .unwrap()
                        .with_day(1)
                        .unwrap()
                };
                let end = next_month
                    .and_hms_opt(0, 0, 0)
                    .unwrap()
                    .and_local_timezone(Local)
                    .unwrap();
                (start.timestamp_millis(), end.timestamp_millis())
            }
            "year" => {
                let start = anchor
                    .date_naive()
                    .with_month(1)
                    .unwrap()
                    .with_day(1)
                    .unwrap()
                    .and_hms_opt(0, 0, 0)
                    .unwrap()
                    .and_local_timezone(Local)
                    .unwrap();
                let end = anchor
                    .date_naive()
                    .with_year(anchor.year() + 1)
                    .unwrap()
                    .with_month(1)
                    .unwrap()
                    .with_day(1)
                    .unwrap()
                    .and_hms_opt(0, 0, 0)
                    .unwrap()
                    .and_local_timezone(Local)
                    .unwrap();
                (start.timestamp_millis(), end.timestamp_millis())
            }
            _ => {
                let start = anchor
                    .date_naive()
                    .and_hms_opt(0, 0, 0)
                    .unwrap()
                    .and_local_timezone(Local)
                    .unwrap();
                let end = start + chrono::Duration::days(1);
                (start.timestamp_millis(), end.timestamp_millis())
            }
        };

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
        let start_date = chrono::NaiveDate::from_ymd_opt(year, 1, 1).unwrap();
        let end_date = chrono::NaiveDate::from_ymd_opt(year, 12, 31).unwrap();
        let start_ts = start_date
            .and_hms_opt(0, 0, 0)
            .unwrap()
            .and_local_timezone(Local)
            .unwrap()
            .timestamp_millis();
        let end_ts = end_date
            .and_hms_opt(23, 59, 59)
            .unwrap()
            .and_local_timezone(Local)
            .unwrap()
            .timestamp_millis();

        let conn = self.connect()?;
        let mut stmt = conn.prepare(
            "SELECT strftime('%Y-%m-%d', datetime(start_ts/1000, 'unixepoch', 'localtime')) as day, 
                    SUM(end_ts - start_ts) / 1000 as duration
             FROM events 
             WHERE start_ts >= ?1 AND start_ts <= ?2
             GROUP BY day",
        )?;

        let mut data = serde_json::Map::new();
        let rows =
            stmt.query_map([start_ts, end_ts], |row| Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?)))?;
        for row in rows.filter_map(|row| row.ok()) {
            data.insert(row.0, serde_json::json!(row.1));
        }

        Ok(serde_json::Value::Object(data))
    }
}
