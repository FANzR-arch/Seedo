/*
[INPUT]  : DbManager, serde_json, tauri::AppHandle
[OUTPUT] : Tauri commands for settings, backup, and classification bundle import/export
[POS]    : Rust Backend - Data Service Layer
[DECISION]: Keep configuration migration separate from raw event export and make the bundle reflect the real rule model.
*/
use crate::db::DbManager;
use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};
use tauri::Manager;

fn default_bundle_version() -> u32 {
    1
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct CategoryRecord {
    pub id: String,
    pub name: String,
    pub color: String,
    pub icon_type: String,
    pub icon_value: String,
    /// Image data / custom icon (older bundles don't have it).
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    /// System categories (Unclassified, Offline, defaults) only carry their
    /// appearance; importing never renames them.
    #[serde(default)]
    pub is_system: bool,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct CategoryRuleRecord {
    pub app_or_domain: String,
    pub category_id: String,
    pub is_user_defined: i64,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct TaskRuleRecord {
    pub rule_type: String,
    pub pattern: String,
    pub task_title: String,
    pub category_id: Option<String>,
    pub priority: i32,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct OfflineTagRecord {
    pub id: String,
    pub label: String,
    pub emoji: String,
    pub color: String,
    pub is_builtin: i64,
}

#[derive(Serialize, Deserialize, Debug, Default)]
pub struct ClassificationBundle {
    #[serde(default = "default_bundle_version")]
    pub version: u32,
    #[serde(default)]
    pub exported_at: String,
    #[serde(default)]
    pub categories: Vec<CategoryRecord>,
    #[serde(default)]
    pub category_rules: Vec<CategoryRuleRecord>,
    #[serde(default)]
    pub task_rules: Vec<TaskRuleRecord>,
    #[serde(default)]
    pub offline_tags: Vec<OfflineTagRecord>,
}

fn build_classification_bundle(manager: &DbManager) -> Result<String, String> {
    let conn = manager.connect().map_err(|e| e.to_string())?;

    let mut category_stmt = conn
        .prepare(
            "SELECT c.id, c.name, c.color, c.icon_type, c.icon_value, c.icon, c.description,
                    (c.id IN ('Unclassified', 'Offline')
                     OR EXISTS(SELECT 1 FROM category_rules r
                               WHERE r.category_id = c.id AND r.is_user_defined = 0)) AS is_system
             FROM categories c
             ORDER BY c.name ASC",
        )
        .map_err(|e| e.to_string())?;
    let categories: Vec<CategoryRecord> = category_stmt
        .query_map([], |row| {
            Ok(CategoryRecord {
                id: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
                icon_type: row.get(3).unwrap_or_else(|_| "emoji".to_string()),
                icon_value: row.get(4).unwrap_or_else(|_| "?".to_string()),
                icon: row.get::<_, Option<String>>(5).unwrap_or(None).filter(|v| !v.is_empty()),
                description: row.get::<_, Option<String>>(6).unwrap_or(None).filter(|v| !v.is_empty()),
                is_system: row.get::<_, i64>(7).unwrap_or(0) != 0,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|row| row.ok())
        .collect();

    let mut category_rule_stmt = conn
        .prepare(
            "SELECT app_or_domain, category_id, is_user_defined
             FROM category_rules
             WHERE is_user_defined = 1
             ORDER BY app_or_domain ASC",
        )
        .map_err(|e| e.to_string())?;
    let category_rules: Vec<CategoryRuleRecord> = category_rule_stmt
        .query_map([], |row| {
            Ok(CategoryRuleRecord {
                app_or_domain: row.get(0)?,
                category_id: row.get(1)?,
                is_user_defined: row.get(2).unwrap_or(1),
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|row| row.ok())
        .collect();

    let mut task_rule_stmt = conn
        .prepare(
            "SELECT rule_type, pattern, task_title, category_id, priority
             FROM task_rules
             WHERE created_by = 'user'
             ORDER BY priority DESC, id DESC",
        )
        .map_err(|e| e.to_string())?;
    let task_rules: Vec<TaskRuleRecord> = task_rule_stmt
        .query_map([], |row| {
            Ok(TaskRuleRecord {
                rule_type: row.get(0)?,
                pattern: row.get(1)?,
                task_title: row.get(2)?,
                category_id: row.get(3)?,
                priority: row.get(4)?,
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|row| row.ok())
        .collect();

    let mut offline_tag_stmt = conn
        .prepare(
            "SELECT id, label, emoji, color, is_builtin
             FROM offline_tags
             ORDER BY is_builtin DESC, created_at ASC, id ASC",
        )
        .map_err(|e| e.to_string())?;
    let offline_tags: Vec<OfflineTagRecord> = offline_tag_stmt
        .query_map([], |row| {
            Ok(OfflineTagRecord {
                id: row.get(0)?,
                label: row.get(1)?,
                emoji: row.get(2)?,
                color: row.get(3)?,
                is_builtin: row.get(4).unwrap_or(0),
            })
        })
        .map_err(|e| e.to_string())?
        .filter_map(|row| row.ok())
        .collect();

    let bundle = ClassificationBundle {
        version: 2,
        exported_at: chrono::Local::now().to_rfc3339(),
        categories,
        category_rules,
        task_rules,
        offline_tags,
    };

    serde_json::to_string_pretty(&bundle).map_err(|e| e.to_string())
}

fn import_classification_bundle_impl(manager: &DbManager, json_str: &str) -> Result<u32, String> {
    let bundle: ClassificationBundle = serde_json::from_str(json_str)
        .map_err(|e| format!("Invalid classification bundle JSON: {}", e))?;

    if bundle.version == 0 || bundle.version > 2 {
        return Err(format!(
            "Unsupported classification bundle version {}. Supported versions: 1 and 2.",
            bundle.version
        ));
    }

    let mut conn = manager.connect().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    let mut imported_categories = 0_u32;

    for category in &bundle.categories {
        let is_system_category = matches!(category.id.as_str(), "Unclassified" | "Offline")
            || tx
                .query_row(
                    "SELECT EXISTS(
                        SELECT 1
                        FROM category_rules
                        WHERE category_id = ?1
                          AND is_user_defined = 0
                    )",
                    params![category.id],
                    |row| row.get::<_, i64>(0),
                )
                .map_err(|e| e.to_string())?
                != 0;

        if is_system_category {
            // Appearance only: keep the system name and id semantics.
            tx.execute(
                "UPDATE categories
                 SET color = ?2, icon_type = ?3, icon_value = ?4,
                     icon = COALESCE(?5, icon), description = COALESCE(?6, description)
                 WHERE id = ?1",
                params![
                    category.id,
                    category.color,
                    category.icon_type,
                    category.icon_value,
                    category.icon,
                    category.description
                ],
            )
            .map_err(|e| format!("Failed to import category {}: {}", category.id, e))?;
            continue;
        }

        tx.execute(
            "INSERT INTO categories (id, name, color, icon_type, icon_value, icon, description)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(id) DO UPDATE SET
               name = excluded.name,
               color = excluded.color,
               icon_type = excluded.icon_type,
               icon_value = excluded.icon_value,
               icon = COALESCE(excluded.icon, categories.icon),
               description = COALESCE(excluded.description, categories.description)",
            params![
                category.id,
                category.name,
                category.color,
                category.icon_type,
                category.icon_value,
                category.icon,
                category.description
            ],
        )
        .map_err(|e| format!("Failed to import category {}: {}", category.id, e))?;
        imported_categories += 1;
    }

    for rule in &bundle.category_rules {
        let is_system_rule = tx
            .query_row(
                "SELECT EXISTS(
                    SELECT 1
                    FROM category_rules
                    WHERE app_or_domain = ?1
                      AND is_user_defined = 0
                )",
                params![rule.app_or_domain],
                |row| row.get::<_, i64>(0),
            )
            .map_err(|e| e.to_string())?
            != 0;

        if is_system_rule {
            continue;
        }

        tx.execute(
            "INSERT INTO category_rules (app_or_domain, category_id, is_user_defined)
             VALUES (?1, ?2, 1)
             ON CONFLICT(app_or_domain) DO UPDATE SET
               category_id = excluded.category_id,
               is_user_defined = 1",
            params![rule.app_or_domain, rule.category_id],
        )
        .map_err(|e| format!("Failed to import category rule {}: {}", rule.app_or_domain, e))?;
    }

    if bundle.version >= 2 {
        for task_rule in &bundle.task_rules {
            let existing_id: Option<i64> = tx
                .query_row(
                    "SELECT id
                     FROM task_rules
                     WHERE created_by = 'user'
                       AND rule_type = ?1
                       AND pattern = ?2
                       AND task_title = ?3
                     LIMIT 1",
                    params![task_rule.rule_type, task_rule.pattern, task_rule.task_title],
                    |row| row.get(0),
                )
                .optional()
                .map_err(|e| e.to_string())?;

            if let Some(rule_id) = existing_id {
                tx.execute(
                    "UPDATE task_rules
                     SET category_id = ?1, priority = ?2
                     WHERE id = ?3",
                    params![task_rule.category_id, task_rule.priority, rule_id],
                )
                .map_err(|e| format!("Failed to update task rule {}: {}", task_rule.task_title, e))?;
            } else {
                tx.execute(
                    "INSERT INTO task_rules (rule_type, pattern, task_title, category_id, priority, created_by)
                     VALUES (?1, ?2, ?3, ?4, ?5, 'user')",
                    params![
                        task_rule.rule_type,
                        task_rule.pattern,
                        task_rule.task_title,
                        task_rule.category_id,
                        task_rule.priority
                    ],
                )
                .map_err(|e| format!("Failed to import task rule {}: {}", task_rule.task_title, e))?;
            }
        }
    }

    for offline_tag in &bundle.offline_tags {
        let conflicts_with_builtin = tx
            .query_row(
                "SELECT EXISTS(
                    SELECT 1
                    FROM offline_tags
                    WHERE id = ?1
                      AND is_builtin = 1
                )",
                params![offline_tag.id],
                |row| row.get::<_, i64>(0),
            )
            .map_err(|e| e.to_string())?
            != 0;

        if conflicts_with_builtin {
            // Built-in tag: carry over the user's label / emoji / color only.
            if offline_tag.is_builtin != 0 {
                tx.execute(
                    "UPDATE offline_tags SET label = ?2, emoji = ?3, color = ?4 WHERE id = ?1 AND is_builtin = 1",
                    params![offline_tag.id, offline_tag.label, offline_tag.emoji, offline_tag.color],
                )
                .map_err(|e| format!("Failed to import offline tag {}: {}", offline_tag.id, e))?;
            }
            continue;
        }

        if offline_tag.is_builtin != 0 {
            // Built-in id unknown to this install: keep it as a built-in tag.
            tx.execute(
                "INSERT OR IGNORE INTO offline_tags (id, label, emoji, color, is_builtin)
                 VALUES (?1, ?2, ?3, ?4, 1)",
                params![offline_tag.id, offline_tag.label, offline_tag.emoji, offline_tag.color],
            )
            .map_err(|e| format!("Failed to import offline tag {}: {}", offline_tag.id, e))?;
            continue;
        }

        tx.execute(
            "INSERT INTO offline_tags (id, label, emoji, color, is_builtin)
             VALUES (?1, ?2, ?3, ?4, 0)
             ON CONFLICT(id) DO UPDATE SET
               label = excluded.label,
               emoji = excluded.emoji,
               color = excluded.color,
               is_builtin = 0",
            params![offline_tag.id, offline_tag.label, offline_tag.emoji, offline_tag.color],
        )
        .map_err(|e| format!("Failed to import offline tag {}: {}", offline_tag.id, e))?;
    }

    tx.commit().map_err(|e| e.to_string())?;

    Ok(imported_categories)
}

#[tauri::command]
pub async fn get_settings(
    db: tauri::State<'_, crate::AppState>,
    key: String,
) -> Result<Option<String>, String> {
    let db_lock = db.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db_lock.as_ref() {
        manager.get_settings(&key).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command]
pub async fn save_settings(
    app: tauri::AppHandle,
    db: tauri::State<'_, crate::AppState>,
    key: String,
    value: String,
) -> Result<(), String> {
    let db_lock = db.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db_lock.as_ref() {
        manager
            .save_settings(key.clone(), value.clone())
            .map_err(|e| e.to_string())?;
    } else {
        return Err("DB not initialized".to_string());
    }
    drop(db_lock);

    if key == "launch_at_startup" {
        use tauri_plugin_autostart::ManagerExt;

        let autolaunch = app.autolaunch();
        if value == "true" {
            autolaunch
                .enable()
                .map_err(|e| format!("Failed to enable launch at startup: {}", e))?;
        } else {
            autolaunch
                .disable()
                .map_err(|e| format!("Failed to disable launch at startup: {}", e))?;
        }
    }

    Ok(())
}

#[tauri::command]
pub async fn delete_category(
    db: tauri::State<'_, crate::AppState>,
    id: String,
) -> Result<(), String> {
    let db_lock = db.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db_lock.as_ref() {
        manager.delete_category(id).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command]
pub async fn create_backup(
    app: tauri::AppHandle,
    db: tauri::State<'_, crate::AppState>,
) -> Result<String, String> {
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|e: tauri::Error| e.to_string())?;
    let backup_dir = app_dir.join("backups");
    std::fs::create_dir_all(&backup_dir).map_err(|e| e.to_string())?;

    let backup_path = backup_dir.join(format!(
        "seedo_backup_{}.sqlite3",
        chrono::Local::now().format("%Y%m%d_%H%M%S")
    ));

    let db_lock = db.db.lock().unwrap_or_else(|e| e.into_inner());
    let manager = db_lock.as_ref().ok_or("DB not initialized")?;
    let conn = manager.connect().map_err(|e| e.to_string())?;
    let escaped_path = backup_path.to_string_lossy().replace('\'', "''");

    conn.execute_batch(&format!("VACUUM INTO '{}';", escaped_path))
        .map_err(|e| format!("Failed to create backup: {}", e))?;

    Ok(backup_path.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn export_classification_bundle(
    db: tauri::State<'_, crate::AppState>,
) -> Result<String, String> {
    let db_lock = db.db.lock().unwrap_or_else(|e| e.into_inner());
    let manager = db_lock.as_ref().ok_or("DB not initialized")?;
    build_classification_bundle(manager)
}

#[tauri::command]
pub async fn import_classification_bundle(
    db: tauri::State<'_, crate::AppState>,
    json_str: String,
) -> Result<u32, String> {
    let db_lock = db.db.lock().unwrap_or_else(|e| e.into_inner());
    let manager = db_lock.as_ref().ok_or("DB not initialized")?;
    import_classification_bundle_impl(manager, &json_str)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn v2_classification_bundle_round_trips_user_config() {
        let source_db = std::env::temp_dir()
            .join(format!("seedo-bundle-source-{}.db", uuid::Uuid::new_v4()))
            .to_string_lossy()
            .to_string();
        let target_db = std::env::temp_dir()
            .join(format!("seedo-bundle-target-{}.db", uuid::Uuid::new_v4()))
            .to_string_lossy()
            .to_string();

        let source_manager = DbManager::new_for_test(source_db.clone());
        let source_conn = source_manager.connect().unwrap();
        source_conn
            .execute(
                "INSERT INTO categories (id, name, color, icon_type, icon_value, icon, description)
                 VALUES ('Research', 'Research', '#123456', 'image', 'custom', 'data:image/png;base64,AAAA', 'Papers and notes')",
                [],
            )
            .unwrap();
        source_conn
            .execute(
                "UPDATE offline_tags SET label = 'Nap', color = '#000001' WHERE id = 'rest' AND is_builtin = 1",
                [],
            )
            .unwrap();
        source_conn
            .execute(
                "INSERT INTO category_rules (app_or_domain, category_id, is_user_defined)
                 VALUES ('obsidian.exe', 'Research', 1)",
                [],
            )
            .unwrap();
        source_conn
            .execute(
                "INSERT INTO task_rules (rule_type, pattern, task_title, category_id, priority, created_by)
                 VALUES ('keyword', 'paper', 'Read Papers', 'Research', 20, 'user')",
                [],
            )
            .unwrap();
        source_conn
            .execute(
                "INSERT INTO offline_tags (id, label, emoji, color, is_builtin)
                 VALUES ('walk', 'Walk', '?', '#abcdef', 0)",
                [],
            )
            .unwrap();
        drop(source_conn);

        let bundle_json = build_classification_bundle(&source_manager).unwrap();
        let imported_count = import_classification_bundle_impl(
            &DbManager::new_for_test(target_db.clone()),
            &bundle_json,
        )
        .unwrap();

        assert_eq!(imported_count, 1);

        let target_manager = DbManager::new_for_test(target_db.clone());
        let target_conn = target_manager.connect().unwrap();
        let category_count: i64 = target_conn
            .query_row(
                "SELECT COUNT(*) FROM categories WHERE id = 'Research'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let rule_count: i64 = target_conn
            .query_row(
                "SELECT COUNT(*) FROM category_rules WHERE app_or_domain = 'obsidian.exe' AND category_id = 'Research'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let task_rule_count: i64 = target_conn
            .query_row(
                "SELECT COUNT(*) FROM task_rules WHERE created_by = 'user' AND task_title = 'Read Papers'",
                [],
                |row| row.get(0),
            )
            .unwrap();
        let tag_count: i64 = target_conn
            .query_row(
                "SELECT COUNT(*) FROM offline_tags WHERE id = 'walk' AND is_builtin = 0",
                [],
                |row| row.get(0),
            )
            .unwrap();

        let (icon, description): (Option<String>, Option<String>) = target_conn
            .query_row(
                "SELECT icon, description FROM categories WHERE id = 'Research'",
                [],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .unwrap();
        let (rest_label, rest_color, rest_builtin): (String, String, i64) = target_conn
            .query_row(
                "SELECT label, color, is_builtin FROM offline_tags WHERE id = 'rest'",
                [],
                |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
            )
            .unwrap();

        assert_eq!(category_count, 1);
        assert_eq!(rule_count, 1);
        assert_eq!(task_rule_count, 1);
        assert_eq!(tag_count, 1);
        assert_eq!(icon.as_deref(), Some("data:image/png;base64,AAAA"));
        assert_eq!(description.as_deref(), Some("Papers and notes"));
        assert_eq!((rest_label.as_str(), rest_color.as_str(), rest_builtin), ("Nap", "#000001", 1));

        let _ = std::fs::remove_file(source_db);
        let _ = std::fs::remove_file(target_db);
    }

    #[test]
    fn v1_bundle_import_remains_supported() {
        let db_path = std::env::temp_dir()
            .join(format!("seedo-bundle-v1-{}.db", uuid::Uuid::new_v4()))
            .to_string_lossy()
            .to_string();
        let manager = DbManager::new_for_test(db_path.clone());

        let json = r##"{
            "version": 1,
            "exported_at": "2026-04-08T12:34:56+08:00",
            "categories": [
                {
                    "id": "Writing",
                    "name": "Writing",
                    "color": "#654321",
                    "icon_type": "emoji",
                    "icon_value": "?"
                }
            ],
            "category_rules": [
                {
                    "app_or_domain": "ulysses.exe",
                    "category_id": "Writing",
                    "is_user_defined": 1
                }
            ],
            "offline_tags": [
                {
                    "id": "stretch",
                    "label": "Stretch",
                    "emoji": "?",
                    "color": "#111111",
                    "is_builtin": 0
                }
            ]
        }"##;

        let imported = import_classification_bundle_impl(&manager, json).unwrap();
        assert_eq!(imported, 1);

        let conn = manager.connect().unwrap();
        let task_rule_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM task_rules WHERE created_by = 'user'", [], |row| {
                row.get(0)
            })
            .unwrap();
        let category_count: i64 = conn
            .query_row("SELECT COUNT(*) FROM categories WHERE id = 'Writing'", [], |row| row.get(0))
            .unwrap();

        assert_eq!(task_rule_count, 0);
        assert_eq!(category_count, 1);

        let _ = std::fs::remove_file(db_path);
    }
}
