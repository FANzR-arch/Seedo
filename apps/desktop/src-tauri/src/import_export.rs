/*
[INPUT]  ：DbManager, tauri::api::dialog
[OUTPUT] ：Tauri Commands for Data Import/Export/Backup
[POS]    ：Rust Backend - Data Service Layer
[DECISION]：Encapsulate all file-system intensive operations here. Use native dialogs for better UX.
*/
use crate::db::DbManager;
use serde_json::Value;
use std::fs;
use std::path::PathBuf;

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
pub async fn save_settings(db: tauri::State<'_, crate::AppState>, key: String, value: String) -> Result<(), String> {
    let db_lock = db.db.lock().map_err(|e| e.to_string())?;
    if let Some(manager) = db_lock.as_ref() {
        manager.save_settings(key, value).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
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
    // [Note] Real dialog requires tauri-plugin-dialog in v2.
    // For now, return the target backup path recommendation.
    let app_dir = _app.path().app_data_dir().map_err(|e| e.to_string())?;
    let backup_path = app_dir.join(format!("seedo_backup_{}.json", chrono::Local::now().format("%Y%m%d_%H%M%S")));
    
    // Future: Use pick_file / save_file from tauri-plugin-dialog
    Ok(backup_path.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn import_data(_app: tauri::AppHandle, _db: tauri::State<'_, crate::AppState>, _path: String) -> Result<u32, String> {
    // Future: Parse JSON from _path and call db.insert_events_batch
    // Implementation requires parsing the legacy/backup format
    Ok(0)
}
