/*
[INPUT]  : DbManager, AttributionRule struct
[OUTPUT] : Category CRUD, task-rule backed rule management, attribution-aware stats
[POS]    : Db module - categories and rule persistence
[DECISION]: Persist UI rules into task_rules so frontend CRUD and backend aggregation
            share the same source of truth.
*/
use super::*;

fn parse_match_criteria(match_criteria: &str) -> (String, String) {
    if let Ok(value) = serde_json::from_str::<serde_json::Value>(match_criteria) {
        let mappings = [
            ("keyword", "keyword"),
            ("process_name", "app"),
            ("app", "app"),
            ("domain", "domain"),
            ("url_pattern", "url_pattern"),
        ];

        for (key, rule_type) in mappings {
            if let Some(pattern) = value.get(key).and_then(|entry| entry.as_str()) {
                let trimmed = pattern.trim();
                if !trimmed.is_empty() {
                    return (rule_type.to_string(), trimmed.to_string());
                }
            }
        }
    }

    let trimmed = match_criteria.trim();
    ("keyword".to_string(), trimmed.to_string())
}

fn build_match_criteria(rule_type: &str, pattern: &str) -> String {
    let payload = match rule_type {
        "app" => serde_json::json!({ "process_name": pattern }),
        "domain" => serde_json::json!({ "domain": pattern }),
        "url_pattern" => serde_json::json!({ "url_pattern": pattern }),
        _ => serde_json::json!({ "keyword": pattern }),
    };

    payload.to_string()
}

impl DbManager {
    pub fn get_categories(&self) -> Result<Vec<serde_json::Value>> {
        let conn = self.connect()?;
        let mut stmt =
            conn.prepare("SELECT id, name, color, icon, icon_type, icon_value, description FROM categories ORDER BY name")?;

        let cats_iter = stmt.query_map([], |row| {
            Ok(serde_json::json!({
                "id": row.get::<_, String>(0)?,
                "name": row.get::<_, String>(1)?,
                "color": row.get::<_, String>(2)?,
                "icon": row.get::<_, Option<String>>(3)?.unwrap_or_default(),
                "iconType": row.get::<_, String>(4)?,
                "iconValue": row.get::<_, String>(5)?,
                "description": row.get::<_, Option<String>>(6)?.unwrap_or_default()
            }))
        })?;

        Ok(cats_iter.filter_map(|row| row.ok()).collect())
    }

    pub fn save_categories(&self, categories: Vec<serde_json::Value>) -> Result<()> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare(
            "INSERT INTO categories (id, name, color, icon, icon_type, icon_value, description)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(id) DO UPDATE SET
               name=excluded.name,
               color=excluded.color,
               icon=excluded.icon,
               icon_type=excluded.icon_type,
               icon_value=excluded.icon_value,
               description=COALESCE(excluded.description, categories.description)",
        )?;

        for cat in &categories {
            let id = cat.get("id").and_then(|value| value.as_str()).unwrap_or("");
            let name = cat.get("name").and_then(|value| value.as_str()).unwrap_or("");
            if !id.is_empty() && !name.is_empty() {
                let color = cat
                    .get("color")
                    .and_then(|value| value.as_str())
                    .unwrap_or("#ffffff");
                let icon = cat.get("icon").and_then(|value| value.as_str()).unwrap_or("");
                let icon_type = cat
                    .get("iconType")
                    .and_then(|value| value.as_str())
                    .unwrap_or("emoji");
                let icon_value = cat
                    .get("iconValue")
                    .and_then(|value| value.as_str())
                    .unwrap_or("?");
                // `description` is optional: callers that don't send it (e.g. bundle
                // import) keep the stored value thanks to COALESCE above.
                let description = cat.get("description").and_then(|value| value.as_str());
                stmt.execute(params![id, name, color, icon, icon_type, icon_value, description])?;
            }
        }
        Ok(())
    }

    pub fn delete_category(&self, id: String) -> Result<()> {
        // Single transaction so a failure can't leave a half-deleted category
        let mut conn = self.connect()?;
        let tx = conn.transaction()?;
        tx.execute("DELETE FROM category_rules WHERE category_id = ?1", params![id])?;
        tx.execute("DELETE FROM task_rules WHERE category_id = ?1", params![id])?;
        tx.execute("DELETE FROM categories WHERE id = ?1", params![id])?;
        tx.commit()?;
        Ok(())
    }

    pub fn set_category_rule(&self, app_or_domain: &str, category_id: &str) -> Result<()> {
        let conn = self.connect()?;
        conn.execute(
            "INSERT INTO category_rules (app_or_domain, category_id, is_user_defined) VALUES (?1, ?2, 1)
             ON CONFLICT(app_or_domain) DO UPDATE SET category_id = excluded.category_id, is_user_defined = 1",
            params![app_or_domain, category_id],
        )?;
        Ok(())
    }

    pub fn create_rule(
        &self,
        name: String,
        category: String,
        priority: i32,
        match_criteria: String,
    ) -> Result<AttributionRule> {
        let conn = self.connect()?;
        let (rule_type, pattern) = parse_match_criteria(&match_criteria);

        conn.execute(
            "INSERT INTO task_rules (rule_type, pattern, task_title, category_id, priority, created_by)
             VALUES (?1, ?2, ?3, ?4, ?5, 'user')",
            params![rule_type, pattern, name, category, priority],
        )?;

        let id = conn.last_insert_rowid().to_string();
        Ok(AttributionRule {
            id,
            name,
            category,
            priority,
            match_criteria: build_match_criteria(&rule_type, &pattern),
            is_system: false,
        })
    }

    pub fn update_rule(
        &self,
        id: String,
        name: Option<String>,
        category: Option<String>,
        priority: Option<i32>,
        match_criteria: Option<String>,
    ) -> Result<()> {
        let conn = self.connect()?;
        let rule_id = id
            .parse::<i64>()
            .map_err(|_| rusqlite::Error::InvalidParameterName("id".to_string()))?;

        if let Some(name) = name {
            conn.execute(
                "UPDATE task_rules SET task_title = ?1 WHERE id = ?2",
                params![name, rule_id],
            )?;
        }
        if let Some(category) = category {
            conn.execute(
                "UPDATE task_rules SET category_id = ?1 WHERE id = ?2",
                params![category, rule_id],
            )?;
        }
        if let Some(priority) = priority {
            conn.execute(
                "UPDATE task_rules SET priority = ?1 WHERE id = ?2",
                params![priority, rule_id],
            )?;
        }
        if let Some(match_criteria) = match_criteria {
            let (rule_type, pattern) = parse_match_criteria(&match_criteria);
            conn.execute(
                "UPDATE task_rules SET rule_type = ?1, pattern = ?2 WHERE id = ?3",
                params![rule_type, pattern, rule_id],
            )?;
        }
        Ok(())
    }

    pub fn delete_rule(&self, id: String) -> Result<()> {
        let conn = self.connect()?;
        let rule_id = id
            .parse::<i64>()
            .map_err(|_| rusqlite::Error::InvalidParameterName("id".to_string()))?;
        conn.execute("DELETE FROM task_rules WHERE id = ?1", params![rule_id])?;
        Ok(())
    }

    pub fn get_attribution_rules(&self) -> Result<Vec<AttributionRule>> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare(
            "SELECT id, task_title, category_id, priority, rule_type, pattern, created_by
             FROM task_rules
             ORDER BY priority DESC, id DESC",
        )?;
        let rules_iter = stmt.query_map([], |row| {
            let rule_type: String = row.get(4)?;
            let pattern: String = row.get(5)?;
            let created_by: Option<String> = row.get(6)?;
            Ok(AttributionRule {
                id: row.get::<_, i64>(0)?.to_string(),
                name: row.get(1)?,
                category: row.get::<_, Option<String>>(2)?.unwrap_or_else(|| "Unclassified".to_string()),
                priority: row.get(3)?,
                match_criteria: build_match_criteria(&rule_type, &pattern),
                is_system: created_by.as_deref() != Some("user"),
            })
        })?;
        Ok(rules_iter.filter_map(|row| row.ok()).collect())
    }

    pub fn get_stats_with_attribution(&self, date_str: &str) -> Result<serde_json::Value> {
        self.get_stats_by_date(date_str)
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

    #[test]
    fn get_stats_with_attribution_includes_offline_category_totals() {
        let db_path = std::env::temp_dir()
            .join(format!("seedo-test-{}.db", uuid::Uuid::new_v4()))
            .to_string_lossy()
            .to_string();
        let manager = DbManager::new_for_test(db_path.clone());
        let date = "2026-01-15";
        let start_ts = local_ts(2026, 1, 15, 10, 0);
        let end_ts = local_ts(2026, 1, 15, 10, 30);

        let conn = manager.connect().unwrap();
        conn.execute(
            "INSERT INTO events (source, start_ts, end_ts, app_or_domain, title, url, path, page_type, is_redacted)
             VALUES (?1, ?2, ?3, ?4, ?5, NULL, NULL, 'unknown', 0)",
            params!["offline", start_ts, end_ts, "rest", "Offline: rest"],
        )
        .unwrap();
        drop(conn);

        let result = manager.get_stats_with_attribution(date).unwrap();
        let categories = result
            .get("categories")
            .and_then(|value| value.as_object())
            .unwrap();

        assert_eq!(
            categories.get("Offline").and_then(|value| value.as_i64()),
            Some(1800)
        );

        let _ = std::fs::remove_file(db_path);
    }

    #[test]
    fn rule_crud_round_trips_through_task_rules() {
        let db_path = std::env::temp_dir()
            .join(format!("seedo-rule-test-{}.db", uuid::Uuid::new_v4()))
            .to_string_lossy()
            .to_string();
        let manager = DbManager::new_for_test(db_path.clone());

        let created = manager
            .create_rule(
                "Coding".to_string(),
                "Work".to_string(),
                10,
                r#"{"keyword":"Code.exe"}"#.to_string(),
            )
            .unwrap();

        let rules = manager.get_attribution_rules().unwrap();
        assert_eq!(rules.len(), 1);
        assert_eq!(rules[0].id, created.id);
        assert_eq!(rules[0].name, "Coding");
        assert_eq!(rules[0].category, "Work");
        assert_eq!(rules[0].match_criteria, r#"{"keyword":"Code.exe"}"#);

        manager
            .update_rule(
                created.id.clone(),
                Some("Deep Coding".to_string()),
                Some("Dev".to_string()),
                Some(20),
                Some(r#"{"process_name":"Cursor.exe"}"#.to_string()),
            )
            .unwrap();

        let updated = manager.get_attribution_rules().unwrap();
        assert_eq!(updated[0].name, "Deep Coding");
        assert_eq!(updated[0].category, "Dev");
        assert_eq!(updated[0].priority, 20);
        assert_eq!(updated[0].match_criteria, r#"{"process_name":"Cursor.exe"}"#);

        manager.delete_rule(created.id).unwrap();
        assert!(manager.get_attribution_rules().unwrap().is_empty());

        let _ = std::fs::remove_file(db_path);
    }
}
