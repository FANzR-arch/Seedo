/*
[INPUT]  : DbManager, AttributionRule struct
[OUTPUT] : Category CRUD, attribution rule management, attribution-aware stats
[POS]    : Db module - categories and attribution rules
[DECISION]: Keep category management separate while reusing the shared daily
            stats pipeline for attribution-aware results.
*/
use super::*;

impl DbManager {
    /// 获取所有分类
    pub fn get_categories(&self) -> Result<Vec<serde_json::Value>> {
        let conn = self.connect()?;
        let mut stmt =
            conn.prepare("SELECT id, name, color, icon, icon_type, icon_value FROM categories ORDER BY name")?;

        let cats_iter = stmt.query_map([], |row| {
            Ok(serde_json::json!({
                "id": row.get::<_, String>(0)?,
                "name": row.get::<_, String>(1)?,
                "color": row.get::<_, String>(2)?,
                "icon": row.get::<_, Option<String>>(3)?.unwrap_or_default(),
                "iconType": row.get::<_, String>(4)?,
                "iconValue": row.get::<_, String>(5)?
            }))
        })?;

        Ok(cats_iter.filter_map(|row| row.ok()).collect())
    }

    /// 批量保存/更新分类
    pub fn save_categories(&self, categories: Vec<serde_json::Value>) -> Result<()> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare(
            "INSERT INTO categories (id, name, color, icon, icon_type, icon_value) 
                VALUES (?1, ?2, ?3, ?4, ?5, ?6) 
                ON CONFLICT(id) DO UPDATE SET 
                name=excluded.name, 
                color=excluded.color, 
                icon=excluded.icon, 
                icon_type=excluded.icon_type, 
                icon_value=excluded.icon_value",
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
                    .unwrap_or("📌");
                stmt.execute(params![id, name, color, icon, icon_type, icon_value])?;
            }
        }
        Ok(())
    }

    /// 删除分类并清理关联规则
    pub fn delete_category(&self, id: String) -> Result<()> {
        let conn = self.connect()?;
        conn.execute("DELETE FROM categories WHERE id = ?1", params![id])?;
        conn.execute("DELETE FROM category_rules WHERE category_id = ?1", params![id])?;
        Ok(())
    }

    /// 设置单条分类映射规则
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
        let id = uuid::Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO attribution_rules (id, name, category, priority, match_criteria, is_system) 
             VALUES (?1, ?2, ?3, ?4, ?5, 0)",
            params![id, name, category, priority, match_criteria],
        )?;
        Ok(AttributionRule {
            id,
            name,
            category,
            priority,
            match_criteria,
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
        if let Some(name) = name {
            conn.execute("UPDATE attribution_rules SET name = ?1 WHERE id = ?2", params![name, id])?;
        }
        if let Some(category) = category {
            conn.execute(
                "UPDATE attribution_rules SET category = ?1 WHERE id = ?2",
                params![category, id],
            )?;
        }
        if let Some(priority) = priority {
            conn.execute(
                "UPDATE attribution_rules SET priority = ?1 WHERE id = ?2",
                params![priority, id],
            )?;
        }
        if let Some(match_criteria) = match_criteria {
            conn.execute(
                "UPDATE attribution_rules SET match_criteria = ?1 WHERE id = ?2",
                params![match_criteria, id],
            )?;
        }
        Ok(())
    }

    pub fn delete_rule(&self, id: String) -> Result<()> {
        let conn = self.connect()?;
        conn.execute("DELETE FROM attribution_rules WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn get_attribution_rules(&self) -> Result<Vec<AttributionRule>> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare(
            "SELECT id, name, category, priority, match_criteria, is_system FROM attribution_rules ORDER BY priority DESC",
        )?;
        let rules_iter = stmt.query_map([], |row| {
            Ok(AttributionRule {
                id: row.get(0)?,
                name: row.get(1)?,
                category: row.get(2)?,
                priority: row.get(3)?,
                match_criteria: row.get(4)?,
                is_system: row.get(5)?,
            })
        })?;
        Ok(rules_iter.filter_map(|row| row.ok()).collect())
    }

    /// 归因版日统计复用修正后的日视图口径，确保离线分类与时间桶一致。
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
}
