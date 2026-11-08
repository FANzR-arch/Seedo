use crate::{
    db::DbManager,
    http::api_v1::{error, key_range, ApiResponse},
};
use serde_json::{json, Value};
use std::collections::HashMap;

pub fn compute_review_score(
    categories: &HashMap<String, i64>,
    weights: &HashMap<String, f64>,
) -> i32 {
    let mut total = 0_i64;
    let mut weighted = 0.0;
    let mut categories: Vec<_> = categories.iter().collect();
    categories.sort_by_key(|(key, _)| *key);
    for (cat, seconds) in categories {
        let raw = weights.get(cat).copied().unwrap_or(0.0);
        let weight = if raw.is_finite() {
            raw.clamp(-1.0, 1.0)
        } else {
            0.0
        };
        weighted += *seconds as f64 * weight;
        total += seconds;
    }
    let average = if total > 0 {
        weighted / total as f64
    } else {
        0.0
    };
    (((average + 1.0) / 2.0 * 100.0 + 0.5)
        .floor()
        .clamp(0.0, 100.0)) as i32
}
pub fn compute_keywords(stats: &Value) -> String {
    let mut words: Vec<String> = stats["stats"]
        .as_array()
        .into_iter()
        .flatten()
        .take(3)
        .filter_map(|item| item["process_name"].as_str())
        .filter(|s| !s.is_empty())
        .map(String::from)
        .collect();
    if let Some(categories) = stats["categories"].as_object() {
        let mut categories: Vec<_> = categories.iter().collect();
        categories.sort_by(|a, b| b.1.as_i64().unwrap_or(0).cmp(&a.1.as_i64().unwrap_or(0)));
        if let Some((name, _)) = categories.first() {
            if !name.is_empty() {
                words.push(name.to_string());
            }
        }
    }
    words.join(", ")
}
pub fn save(db: &DbManager, kind: &str, body: &[u8]) -> Result<Value, ApiResponse> {
    let invalid = || error(400, "bad_request", "写入内容或 key 格式无效");
    let unavailable = |_| error(503, "db_unavailable", "无法保存，请重试");
    let payload: Value = serde_json::from_slice(body).map_err(|_| invalid())?;
    let key = payload["key"].as_str().ok_or_else(invalid)?;
    let (range, anchor) = key_range(key)?;
    let content = payload["content"].as_str().ok_or_else(invalid)?;
    if content.chars().count() > if kind == "intent" { 4000 } else { 20000 } {
        return Err(invalid());
    }
    if kind == "intent" {
        db.save_daily_plan(key.into(), content.into())
            .map_err(unavailable)?;
        let conn = db.connect().map_err(unavailable)?;
        let updated: Option<String> = conn
            .query_row(
                "SELECT updated_at FROM daily_plans WHERE date=?1",
                [key],
                |r| r.get(0),
            )
            .map_err(unavailable)?;
        return Ok(json!({"key":key,"content":content,"updated_at":updated}));
    }
    let weights: HashMap<String, f64> = payload
        .get("weights")
        .cloned()
        .map(serde_json::from_value)
        .transpose()
        .map_err(|_| invalid())?
        .unwrap_or_default();
    let stats = if range == "day" {
        db.get_stats_by_date(&anchor.to_string())
    } else {
        db.get_stats_by_range(range, Some(anchor.to_string()))
    }
    .map_err(unavailable)?;
    let categories: HashMap<String, i64> = serde_json::from_value(stats["categories"].clone())
        .map_err(|_| error(500, "internal", "统计数据无效"))?;
    let score = compute_review_score(&categories, &weights);
    let keywords = match payload.get("keywords") {
        None => compute_keywords(&stats),
        Some(value) => value.as_str().ok_or_else(invalid)?.to_string(),
    };
    db.save_daily_summary(key.into(), content.into(), score, keywords.clone())
        .map_err(unavailable)?;
    Ok(json!({"key":key,"score":score,"keywords":keywords}))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn scores_match_shared_javascript_fixtures() {
        let cases: Vec<Value> = serde_json::from_str(include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../../integrations/agent-kit/tests/fixtures/score-cases.json"
        )))
        .unwrap();
        assert_eq!(cases.len(), 20);
        for case in cases {
            let categories = serde_json::from_value(case["categories"].clone()).unwrap();
            let weights = serde_json::from_value(case["weights"].clone()).unwrap();
            assert_eq!(
                compute_review_score(&categories, &weights),
                case["expected"].as_i64().unwrap() as i32
            );
        }
        assert_eq!(
            compute_review_score(
                &HashMap::from([("one".into(), 100)]),
                &HashMap::from([("one".into(), 0.01)])
            ),
            51
        );
    }
}
