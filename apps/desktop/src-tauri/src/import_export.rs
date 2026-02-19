/*
[INPUT]  ：DbManager, serde_json, tauri::AppHandle (用于访问 autolaunch 插件)
[OUTPUT] ：Tauri Commands for Settings, Backup, Template Import/Export
[POS]    ：Rust Backend - Data Service Layer
[DECISION]：分类模板使用 JSON 格式，包含 categories/category_rules/offline_tags 三张表。
            导入时使用 INSERT OR REPLACE 覆盖同名分类，但保留系统保留分类（Unclassified/Offline）。
            save_settings 在 key=="launch_at_startup" 时同步写入 Windows 注册表（tauri_plugin_autostart.enable/disable）。
*/
use tauri::Manager;
use serde::{Deserialize, Serialize};

// ─── 分类模板数据结构 ───────────────────────────────────────────────────────

/// 单条分类记录
#[derive(Serialize, Deserialize, Debug)]
pub struct CategoryRecord {
    pub id: String,
    pub name: String,
    pub color: String,
    pub icon_type: String,
    pub icon_value: String,
}

/// 单条分类规则记录
#[derive(Serialize, Deserialize, Debug)]
pub struct CategoryRuleRecord {
    pub app_or_domain: String,
    pub category_id: String,
    pub is_user_defined: i64,
}

/// 单条离线标签记录
#[derive(Serialize, Deserialize, Debug)]
pub struct OfflineTagRecord {
    pub id: String,
    pub label: String,
    pub emoji: String,
    pub color: String,
    pub is_builtin: i64,
}

/// 完整的分类模板（导入导出格式）
#[derive(Serialize, Deserialize, Debug)]
pub struct CategoryTemplate {
    /// 格式版本号，用于未来兼容性检查
    pub version: u32,
    /// 导出时间（ISO 8601 字符串）
    pub exported_at: String,
    pub categories: Vec<CategoryRecord>,
    pub category_rules: Vec<CategoryRuleRecord>,
    pub offline_tags: Vec<OfflineTagRecord>,
}

// ─── 设置相关命令 ────────────────────────────────────────────────────────────

#[tauri::command]
pub async fn get_settings(db: tauri::State<'_, crate::AppState>, key: String) -> Result<Option<String>, String> {
    let db_lock = db.db.lock().map_err(|e| e.to_string())?;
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
    // 1. 原有逻辑：将设置值持久化到 SQLite
    let db_lock = db.db.lock().map_err(|e| e.to_string())?;
    if let Some(manager) = db_lock.as_ref() {
        manager.save_settings(key.clone(), value.clone()).map_err(|e| e.to_string())?;
    } else {
        return Err("DB not initialized".to_string());
    }
    drop(db_lock);

    // 2. [FIX] 如果是开机自启设置，同步写入 Windows 注册表
    // 原因：tauri_plugin_autostart 才是真正控制注册表的 API，
    //       单纯存数据库不会让系统在开机时启动应用
    if key == "launch_at_startup" {
        use tauri_plugin_autostart::ManagerExt;
        let autolaunch = app.autolaunch();
        if value == "true" {
            autolaunch.enable().map_err(|e| format!("写入注册表失败（开启自启）：{}", e))?;
            log::info!("[Autostart] 已启用开机自启（注册表已写入）");
        } else {
            autolaunch.disable().map_err(|e| format!("写入注册表失败（关闭自启）：{}", e))?;
            log::info!("[Autostart] 已关闭开机自启（注册表条目已删除）");
        }
    }

    Ok(())
}

#[tauri::command]
pub async fn delete_category(db: tauri::State<'_, crate::AppState>, id: String) -> Result<(), String> {
    let db_lock = db.db.lock().map_err(|e| e.to_string())?;
    if let Some(manager) = db_lock.as_ref() {
        manager.delete_category(id).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command]
pub async fn create_backup(_app: tauri::AppHandle, _db: tauri::State<'_, crate::AppState>) -> Result<String, String> {
    let app_dir = _app.path().app_data_dir().map_err(|e: tauri::Error| e.to_string())?;
    let backup_path = app_dir.join(format!("seedo_backup_{}.json", chrono::Local::now().format("%Y%m%d_%H%M%S")));
    Ok(backup_path.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn import_data(_app: tauri::AppHandle, _db: tauri::State<'_, crate::AppState>, _path: String) -> Result<u32, String> {
    Ok(0)
}

// ─── 分类模板导出 ─────────────────────────────────────────────────────────────

/// 导出分类模板
/// 功能：将 categories/category_rules/offline_tags 三张表序列化为 JSON 字符串
/// 输入：无
/// 输出：JSON 字符串（前端负责触发文件下载）
/// 常见错误：数据库未初始化 → 返回 Err
#[tauri::command]
pub async fn export_template(db: tauri::State<'_, crate::AppState>) -> Result<String, String> {
    let db_lock = db.db.lock().map_err(|e| e.to_string())?;
    let manager = db_lock.as_ref().ok_or("DB not initialized")?;
    let conn = manager.connect().map_err(|e| e.to_string())?;

    // 读取所有分类（排除系统保留分类）
    let mut stmt = conn.prepare(
        "SELECT id, name, color, icon_type, icon_value FROM categories WHERE id NOT IN ('Unclassified', 'Offline')"
    ).map_err(|e| e.to_string())?;
    let categories: Vec<CategoryRecord> = stmt.query_map([], |row| {
        Ok(CategoryRecord {
            id: row.get(0)?,
            name: row.get(1)?,
            color: row.get(2)?,
            icon_type: row.get(3).unwrap_or_else(|_| "emoji".to_string()),
            icon_value: row.get(4).unwrap_or_else(|_| "📦".to_string()),
        })
    }).map_err(|e| e.to_string())?
    .filter_map(|r| r.ok())
    .collect();

    // 读取所有分类规则
    let mut stmt = conn.prepare(
        "SELECT app_or_domain, category_id, is_user_defined FROM category_rules"
    ).map_err(|e| e.to_string())?;
    let category_rules: Vec<CategoryRuleRecord> = stmt.query_map([], |row| {
        Ok(CategoryRuleRecord {
            app_or_domain: row.get(0)?,
            category_id: row.get(1)?,
            is_user_defined: row.get(2).unwrap_or(1),
        })
    }).map_err(|e| e.to_string())?
    .filter_map(|r| r.ok())
    .collect();

    // 读取所有离线标签
    let mut stmt = conn.prepare(
        "SELECT id, label, emoji, color, is_builtin FROM offline_tags"
    ).map_err(|e| e.to_string())?;
    let offline_tags: Vec<OfflineTagRecord> = stmt.query_map([], |row| {
        Ok(OfflineTagRecord {
            id: row.get(0)?,
            label: row.get(1)?,
            emoji: row.get(2)?,
            color: row.get(3)?,
            is_builtin: row.get(4).unwrap_or(0),
        })
    }).map_err(|e| e.to_string())?
    .filter_map(|r| r.ok())
    .collect();

    let template = CategoryTemplate {
        version: 1,
        exported_at: chrono::Local::now().format("%Y-%m-%dT%H:%M:%S").to_string(),
        categories,
        category_rules,
        offline_tags,
    };

    serde_json::to_string_pretty(&template).map_err(|e| e.to_string())
}

// ─── 分类模板导入 ─────────────────────────────────────────────────────────────

/// 导入分类模板
/// 功能：解析 JSON 字符串，将分类/规则/离线标签 UPSERT 到数据库
/// 输入：json_str（前端读取文件后传入的字符串）
/// 输出：导入的分类数量
/// 常见错误：JSON 格式错误 → 返回 Err；版本不兼容 → 返回 Err
#[tauri::command]
pub async fn import_template(db: tauri::State<'_, crate::AppState>, json_str: String) -> Result<u32, String> {
    // 解析 JSON
    let template: CategoryTemplate = serde_json::from_str(&json_str)
        .map_err(|e| format!("JSON 格式错误，无法解析模板：{}", e))?;

    // 版本兼容性检查
    if template.version > 1 {
        return Err(format!("模板版本 {} 不兼容，当前支持版本 1", template.version));
    }

    let db_lock = db.db.lock().map_err(|e| e.to_string())?;
    let manager = db_lock.as_ref().ok_or("DB not initialized")?;
    let conn = manager.connect().map_err(|e| e.to_string())?;

    let mut imported_count = 0u32;

    // 导入分类（跳过系统保留分类）
    for cat in &template.categories {
        if cat.id == "Unclassified" || cat.id == "Offline" {
            continue; // 保护系统分类不被覆盖
        }
        conn.execute(
            "INSERT INTO categories (id, name, color, icon_type, icon_value)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(id) DO UPDATE SET
               name=excluded.name,
               color=excluded.color,
               icon_type=excluded.icon_type,
               icon_value=excluded.icon_value",
            rusqlite::params![cat.id, cat.name, cat.color, cat.icon_type, cat.icon_value],
        ).map_err(|e| format!("导入分类 {} 失败：{}", cat.id, e))?;
        imported_count += 1;
    }

    // 导入分类规则
    for rule in &template.category_rules {
        conn.execute(
            "INSERT INTO category_rules (app_or_domain, category_id, is_user_defined)
             VALUES (?1, ?2, ?3)
             ON CONFLICT(app_or_domain) DO UPDATE SET
               category_id=excluded.category_id,
               is_user_defined=excluded.is_user_defined",
            rusqlite::params![rule.app_or_domain, rule.category_id, rule.is_user_defined],
        ).map_err(|e| format!("导入规则 {} 失败：{}", rule.app_or_domain, e))?;
    }

    // 导入离线标签
    for tag in &template.offline_tags {
        conn.execute(
            "INSERT INTO offline_tags (id, label, emoji, color, is_builtin)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(id) DO UPDATE SET
               label=excluded.label,
               emoji=excluded.emoji,
               color=excluded.color,
               is_builtin=excluded.is_builtin",
            rusqlite::params![tag.id, tag.label, tag.emoji, tag.color, tag.is_builtin],
        ).map_err(|e| format!("导入离线标签 {} 失败：{}", tag.id, e))?;
    }

    println!("[ImportTemplate] 导入完成：{} 个分类，{} 条规则，{} 个离线标签",
        template.categories.len(), template.category_rules.len(), template.offline_tags.len());

    Ok(imported_count)
}

