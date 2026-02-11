/*
[INPUT]  ：DbManager, AttributionRule 结构体
[OUTPUT] ：分类 CRUD、归因规则库、带归因的统计数据
[POS]    ：db 模块 — 分类与归因逻辑
[DECISION]：归因规则支持系统预设(is_system=0)与用户定义。
            使用 COALESCE(r.category_id, 'Unclassified') 处理未匹配项。
*/
use super::*;

impl DbManager {
    /// 获取所有分类
    pub fn get_categories(&self) -> Result<Vec<serde_json::Value>> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare("SELECT id, name, color, icon, icon_type, icon_value FROM categories ORDER BY name")?;
        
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
        
        let cats: Vec<serde_json::Value> = cats_iter.filter_map(|r| r.ok()).collect();
        Ok(cats)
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
                icon_value=excluded.icon_value"
        )?;

        for cat in &categories {
            let id = cat.get("id").and_then(|v| v.as_str()).unwrap_or("");
            let name = cat.get("name").and_then(|v| v.as_str()).unwrap_or("");
            if !id.is_empty() && !name.is_empty() {
                let color = cat.get("color").and_then(|v| v.as_str()).unwrap_or("#ffffff");
                let icon = cat.get("icon").and_then(|v| v.as_str()).unwrap_or("");
                let icon_type = cat.get("iconType").and_then(|v| v.as_str()).unwrap_or("emoji");
                let icon_value = cat.get("iconValue").and_then(|v| v.as_str()).unwrap_or("📦");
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
    
    // --- 归因规则 (v4.4) ---

    pub fn create_rule(&self, name: String, category: String, priority: i32, match_criteria: String) -> Result<AttributionRule> {
        let conn = self.connect()?;
        let id = uuid::Uuid::new_v4().to_string();
        conn.execute(
            "INSERT INTO attribution_rules (id, name, category, priority, match_criteria, is_system) 
             VALUES (?1, ?2, ?3, ?4, ?5, 0)",
            params![id, name, category, priority, match_criteria],
        )?;
        Ok(AttributionRule { id, name, category, priority, match_criteria, is_system: false })
    }

    pub fn update_rule(&self, id: String, name: Option<String>, category: Option<String>, priority: Option<i32>, match_criteria: Option<String>) -> Result<()> {
        let conn = self.connect()?;
        if let Some(n) = name { conn.execute("UPDATE attribution_rules SET name = ?1 WHERE id = ?2", params![n, id])?; }
        if let Some(c) = category { conn.execute("UPDATE attribution_rules SET category = ?1 WHERE id = ?2", params![c, id])?; }
        if let Some(p) = priority { conn.execute("UPDATE attribution_rules SET priority = ?1 WHERE id = ?2", params![p, id])?; }
        if let Some(m) = match_criteria { conn.execute("UPDATE attribution_rules SET match_criteria = ?1 WHERE id = ?2", params![m, id])?; }
        Ok(())
    }

    pub fn delete_rule(&self, id: String) -> Result<()> {
        let conn = self.connect()?;
        conn.execute("DELETE FROM attribution_rules WHERE id = ?1", params![id])?;
        Ok(())
    }

    pub fn get_attribution_rules(&self) -> Result<Vec<AttributionRule>> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare("SELECT id, name, category, priority, match_criteria, is_system FROM attribution_rules ORDER BY priority DESC")?;
        let rules_iter = stmt.query_map([], |row| {
            Ok(AttributionRule { id: row.get(0)?, name: row.get(1)?, category: row.get(2)?, priority: row.get(3)?, match_criteria: row.get(4)?, is_system: row.get(5)? })
        })?;
        Ok(rules_iter.filter_map(|r| r.ok()).collect())
    }

    /// 高级聚合统计：使用归因规则进行实时计算
    pub fn get_stats_with_attribution(&self, date_str: &str) -> Result<serde_json::Value> {
        let date = chrono::NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
            .unwrap_or_else(|_| Local::now().date_naive());
        let start_ts = date.and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();
        let next_day = date.succ_opt().unwrap().and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();

        let conn = self.connect()?;
        
        let mut stmt = conn.prepare(
            "SELECT e.app_or_domain, SUM(e.end_ts - e.start_ts) / 1000 as total_duration, 
                    COALESCE(r.category_id, 'Unclassified') as category,
                    MAX(e.path) as path
             FROM events e
             LEFT JOIN category_rules r ON e.app_or_domain = r.app_or_domain
             WHERE e.start_ts >= ?1 AND e.start_ts < ?2 AND e.source IN ('desktop', 'offline', 'web')
             GROUP BY e.app_or_domain 
             ORDER BY total_duration DESC"
        )?;
        
        let stats_iter = stmt.query_map([start_ts, next_day], |row| {
            Ok(serde_json::json!({
                "process_name": row.get::<_, String>(0)?,
                "total_duration": row.get::<_, i64>(1)?,
                "category": row.get::<_, String>(2)?,
                "path": row.get::<_, Option<String>>(3)?
            }))
        })?;
        
        let stats: Vec<serde_json::Value> = stats_iter.filter_map(|r| r.ok()).collect();
        let mut categories_map: std::collections::HashMap<String, i64> = std::collections::HashMap::new();
        for s in &stats {
            if let (Some(cat), Some(dur)) = (s.get("category").and_then(|v| v.as_str()), s.get("total_duration").and_then(|v| v.as_i64())) {
                *categories_map.entry(cat.to_string()).or_insert(0) += dur;
            }
        }
        
        // 汇总每小时趋势（简化版）
        let mut hourly: Vec<serde_json::Value> = (0..24)
            .map(|i| serde_json::json!({"hour": i, "label": format!("{}:00", i), "Unclassified": 0}))
            .collect();
        let mut stmt_hourly = conn.prepare(
            "SELECT strftime('%H', datetime(e.start_ts/1000, 'unixepoch', 'localtime')) as hour, 
                    SUM(e.end_ts - e.start_ts) / 1000 as duration,
                    CASE WHEN e.source='offline' THEN 'Offline' ELSE COALESCE(r.category_id, 'Unclassified') END as category
             FROM events e
             LEFT JOIN category_rules r ON e.app_or_domain = r.app_or_domain
             WHERE e.start_ts >= ?1 AND e.start_ts < ?2 AND e.source IN ('desktop', 'offline', 'web')
             GROUP BY hour, category"
        )?;
        let hourly_iter = stmt_hourly.query_map([start_ts, next_day], |row| {
            Ok((row.get::<_, String>(0)?.parse::<usize>().unwrap_or(0), row.get::<_, i64>(1)?, row.get::<_, String>(2)?))
        })?;
        for item in hourly_iter.filter_map(|r| r.ok()) {
            let (hour, duration, category) = item;
            if let Some(h) = hourly.get_mut(hour) {
                if let Some(obj) = h.as_object_mut() {
                    let current = obj.get(&category).and_then(|v| v.as_i64()).unwrap_or(0);
                    obj.insert(category, serde_json::json!(current + duration));
                }
            }
        }
        
        let total: i64 = stats.iter().filter_map(|s| s.get("total_duration").and_then(|v| v.as_i64())).sum();
        let total_run_time = conn.query_row(
            "SELECT MAX(e.end_ts) - MIN(e.start_ts) FROM events e WHERE e.start_ts >= ?1 AND e.start_ts < ?2 AND e.source IN ('desktop', 'offline', 'web')",
            [start_ts, next_day],
            |row| Ok(row.get::<_, Option<i64>>(0)?.unwrap_or(0) / 1000)
        ).unwrap_or(0);
        
        Ok(serde_json::json!({
            "stats": stats, "categories": categories_map, "hourly": hourly, "total": total, "total_run_time": total_run_time
        }))
    }
}
