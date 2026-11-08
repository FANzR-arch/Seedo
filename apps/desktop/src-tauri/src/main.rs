/*
[INPUT]  ：Tauri Core, DbManager, Windows API
[OUTPUT] ：Tauri Application Entry Point
[POS]    ：Rust Backend Root
[DECISION]：Use Arc<Mutex<Option<DbManager>>> for thread-safe shared state between UI commands and background collector.
*/
#![cfg_attr(
    all(not(debug_assertions), target_os = "windows"),
    windows_subsystem = "windows"
)]

mod db;
mod collector;
mod windows_api;
mod migration;
mod icon;
mod http_server; // [NEW]
mod http;
mod agent_api;
mod export; // [NEW] v4.3
mod import_export; // [NEW] v4.5

use crate::db::DbManager;
use crate::collector::start_collector;
use crate::http_server::BrowserState; // [NEW]
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, TrayIconBuilder, TrayIconEvent},
    Manager, State,
};
use tauri_plugin_autostart::MacosLauncher;
use std::sync::{Arc, Mutex};
use chrono::Datelike;

struct AppState {
    db: Arc<Mutex<Option<DbManager>>>,
}

// Synchronous DB work runs on Tauri's worker pool so queries and lock waits
// cannot block the native event loop used for window dragging and repainting.
#[tauri::command(async)]
fn list_events(state: State<AppState>) -> Result<Vec<db::Event>, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.list_events(50).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn debug_insert_fake_data(state: State<AppState>) -> Result<String, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.debug_insert_fake_data().map_err(|e| e.to_string())?;
        Ok("Inserted fake data".to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn debug_clear_offline_data(state: State<AppState>) -> Result<String, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.clear_offline_activities().map_err(|e| e.to_string())?;
        Ok("Cleared offline activities".to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn delete_offline_activity(state: State<AppState>, id: i64) -> Result<String, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.delete_offline_activity(id).map_err(|e| e.to_string())?;
        Ok("Deleted".to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn update_offline_activity(state: State<AppState>, id: i64, tag_id: String, start_ts: i64, duration_secs: i64) -> Result<String, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.update_offline_activity(id, tag_id, start_ts, duration_secs).map_err(|e| e.to_string())?;
        Ok("Updated".to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn get_today_stats(state: State<AppState>) -> Result<serde_json::Value, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.get_today_stats().map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn get_stats_by_range(state: State<AppState>, range: String, anchor_date: Option<String>) -> Result<serde_json::Value, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.get_stats_by_range(&range, anchor_date).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn get_stats_by_date(state: State<AppState>, date: String) -> Result<serde_json::Value, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.get_stats_by_date(&date).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn get_activities_by_date(state: State<AppState>, date: String) -> Result<Vec<db::DetailedEvent>, String> {
    if let Some(manager) = state.db.lock().unwrap_or_else(|e| e.into_inner()).as_ref() {
        manager.get_activities_by_date(&date).map_err(|e| e.to_string())
    } else {
        Err("Database not initialized".to_string())
    }
}

#[tauri::command(async)]
fn get_activities_by_range(state: State<AppState>, start_ts: i64, end_ts: i64) -> Result<Vec<db::DetailedEvent>, String> {
    if let Some(manager) = state.db.lock().unwrap_or_else(|e| e.into_inner()).as_ref() {
        manager.get_activities_by_range(start_ts, end_ts).map_err(|e| e.to_string())
    } else {
        Err("Database not initialized".to_string())
    }
}

#[tauri::command(async)]
fn get_activities_for_ai(state: State<AppState>, date: String) -> Result<serde_json::Value, String> {
    if let Some(manager) = state.db.lock().unwrap_or_else(|e| e.into_inner()).as_ref() {
        manager.get_activities_for_ai(&date).map_err(|e| e.to_string())
    } else {
        Err("Database not initialized".to_string())
    }
}

#[tauri::command(async)]
fn get_categories(state: State<AppState>) -> Result<Vec<serde_json::Value>, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.get_categories().map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn save_categories(state: State<AppState>, categories: Vec<serde_json::Value>) -> Result<bool, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.save_categories(categories).map_err(|e| e.to_string())?;
        Ok(true)
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn set_category_rule(state: State<AppState>, app_or_domain: String, category_id: String) -> Result<bool, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.set_category_rule(&app_or_domain, &category_id).map_err(|e| e.to_string())?;
        Ok(true)
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn get_heatmap_data(state: State<AppState>, year: Option<i32>) -> Result<serde_json::Value, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    let year_val = year.unwrap_or_else(|| chrono::Local::now().year());
    
    if let Some(manager) = db.as_ref() {
        manager.get_heatmap_data(year_val).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn submit_offline_activity(state: State<AppState>, start_ts: i64, duration_secs: i64, label: String) -> Result<(), String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.submit_offline_activity(start_ts, duration_secs, label).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn export_standard_package(
    state: State<AppState>,
    start_ts: i64,
    end_ts: i64,
    range_preset: String,
    redact: bool,
) -> Result<String, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        crate::export::export_standard_package(
            manager,
            start_ts,
            end_ts,
            &range_preset,
            redact,
        )
    } else {
        Err("DB not initialized".to_string())
    }
}

// [NEW] v4.4
#[tauri::command(async)]
fn save_daily_plan(state: State<AppState>, date: String, content: String) -> Result<db::DailyPlan, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.save_daily_plan(date, content).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn get_daily_plan(state: State<AppState>, date: String) -> Result<Option<db::DailyPlan>, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.get_daily_plan(&date).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn create_rule(state: State<AppState>, name: String, category: String, priority: i32, match_criteria: String) -> Result<db::AttributionRule, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.create_rule(name, category, priority, match_criteria).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn update_rule(state: State<AppState>, id: String, name: Option<String>, category: Option<String>, priority: Option<i32>, match_criteria: Option<String>) -> Result<(), String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.update_rule(id, name, category, priority, match_criteria).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn delete_rule(state: State<AppState>, id: String) -> Result<(), String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.delete_rule(id).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn get_attribution_rules(state: State<AppState>) -> Result<Vec<db::AttributionRule>, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.get_attribution_rules().map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn get_stats_with_attribution(state: State<AppState>, date: String) -> Result<serde_json::Value, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.get_stats_with_attribution(&date).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn save_daily_summary(state: State<AppState>, date: String, content: String, score: i32, keywords: String) -> Result<db::DailySummary, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.save_daily_summary(date, content, score, keywords).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn get_daily_summary(state: State<AppState>, date: String) -> Result<Option<db::DailySummary>, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.get_daily_summary(&date).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

// [NEW] Offline Tags
#[tauri::command(async)]
fn get_offline_tags(state: State<AppState>) -> Result<Vec<db::OfflineTag>, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.get_offline_tags().map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn add_offline_tag(state: State<AppState>, label: String, emoji: String, color: String) -> Result<(), String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.add_offline_tag(label, emoji, color).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn update_offline_tag(state: State<AppState>, id: String, label: String, emoji: String, color: String) -> Result<(), String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.update_offline_tag(id, label, emoji, color).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn delete_offline_tag(state: State<AppState>, id: String) -> Result<(), String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.delete_offline_tag(id).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn update_offline_event_tag(state: State<AppState>, event_id: i64, new_tag_id: String) -> Result<(), String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.update_offline_event_tag(event_id, new_tag_id).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn get_offline_activities(state: State<AppState>, date: String) -> Result<Vec<serde_json::Value>, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.get_offline_activities(&date).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn get_daily_review_composite(state: State<AppState>, date: String) -> Result<serde_json::Value, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.get_daily_review_composite(&date).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command(async)]
fn get_monthly_review_stats(state: State<AppState>, year: i32, month: i32) -> Result<Vec<serde_json::Value>, String> {
    let db = state.db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db.as_ref() {
        manager.get_monthly_review_stats(year, month).map_err(|e| e.to_string())
    } else {
        Err("DB not initialized".to_string())
    }
}

#[tauri::command]
fn set_collector_paused(paused: bool) -> Result<(), String> {
    collector::set_paused(paused);
    Ok(())
}

#[tauri::command]
async fn open_logs_dir(app: tauri::AppHandle) -> Result<(), String> {
    let log_dir = app.path().app_log_dir().map_err(|e| e.to_string())?;
    if !log_dir.exists() {
        std::fs::create_dir_all(&log_dir).map_err(|e| e.to_string())?;
    }
    
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .arg(log_dir)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
async fn ai_proxy(
    url: String, 
    method: String, 
    headers: std::collections::HashMap<String, String>, 
    body: Option<String>
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        // [FIX] The default ureq agent has no read timeout: a stalled provider
        // left the AI modal loading forever. Bound connect + total time.
        let agent = ureq::AgentBuilder::new()
            .timeout_connect(std::time::Duration::from_secs(15))
            .timeout(std::time::Duration::from_secs(90))
            .build();
        let mut req = if method.to_uppercase() == "POST" { agent.post(&url) } else { agent.get(&url) };
        for (k, v) in headers { req = req.set(&k, &v); }
        let res = if let Some(b) = body { req.send_string(&b) } else { req.call() };
        match res {
            Ok(r) => r.into_string().map_err(|e| e.to_string()),
            Err(ureq::Error::Status(code, r)) => {
                let err_txt = r.into_string().unwrap_or_default();
                Err(format!("HTTP {}: {}", code, err_txt))
            },
            Err(e) => Err(e.to_string()),
        }
    }).await.map_err(|e| e.to_string())?
}

fn main() {
    // [FIX] 强制修正工作目录 (CWD)
    // 原因：Windows 开机自启时，CWD 默认为 C:\Windows\system32，导致相对路径资源加载失败并引发 Panic
    if let Ok(exe_path) = std::env::current_exe() {
        if let Some(exe_dir) = exe_path.parent() {
            let _ = std::env::set_current_dir(exe_dir);
        }
    }

    tauri::Builder::default()
        // Must be the first plugin: a second launch (e.g. autostart + manual
        // start, or installed + dev build) would otherwise run a second
        // collector against the same database. Focus the existing window instead.
        .plugin(tauri_plugin_single_instance::init(|app, _argv, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .manage(AppState { db: Arc::new(Mutex::new(None)) })
        .plugin(
            tauri_plugin_log::Builder::default()
                .targets([
                    tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::Folder {
                        path: std::path::PathBuf::from("logs"),
                        file_name: None,
                    }),
                    tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::Stdout),
                    tauri_plugin_log::Target::new(tauri_plugin_log::TargetKind::LogDir { file_name: None }),
                ])
                .max_file_size(2 * 1024 * 1024) // 2MB
                .rotation_strategy(tauri_plugin_log::RotationStrategy::KeepAll)
                .build(),
        )
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec![])))
        .setup(|app| {
            // [NEW] Panic Hook for Crash Reporting
            std::panic::set_hook(Box::new(move |info| {
                let msg = format!("CRASH OBSERVED: {}", info);
                log::error!("{}", msg);
                eprintln!("{}", msg);
            }));

            let db_manager = DbManager::new(app.handle());
            crate::migration::check_and_migrate_legacy_data(app.handle(), &db_manager);
            let agent_api = Arc::new(agent_api::AgentApi::new(db_manager.clone(), app.path().app_data_dir()?, app.package_info().version.to_string()));
            agent_api.initialize();
            let api_context = http::context(agent_api.clone(), app.handle().clone());
            agent_api::sync::start(agent_api.clone());
            app.manage(agent_api);
            
            let state = app.state::<AppState>();
            {
                let mut db_lock = state.db.lock().map_err(|e| e.to_string())?;
                *db_lock = Some(db_manager);
            }
        
            // [NEW] 1. Initialize Browser State
            let browser_state = Arc::new(Mutex::new(BrowserState::default()));
            
            // [NEW] 2. Start HTTP Server
            http_server::start_server(browser_state.clone(), api_context);

            // 3. Anonymous usage heartbeat (install id + version only, no activity
            //    data). Users can turn it off in Settings: key `telemetry_enabled`
            //    = "false" in the settings table. Default: enabled.
            let telemetry_enabled = state
                .db
                .lock()
                .unwrap_or_else(|e| e.into_inner())
                .as_ref()
                .and_then(|manager| manager.get_settings("telemetry_enabled").ok().flatten())
                .map(|value| value.trim() != "false")
                .unwrap_or(true);
            let _app_handle_telemetry = app.handle().clone();
            if telemetry_enabled { std::thread::spawn(move || {
                let app_handle = _app_handle_telemetry;
                let version = app_handle.package_info().version.to_string();
                let app_dir = app_handle.path().app_data_dir().unwrap_or_default();
                if !app_dir.exists() { let _ = std::fs::create_dir_all(&app_dir); }
                let id_path = app_dir.join("install_id");
                let install_id = if id_path.exists() {
                    std::fs::read_to_string(&id_path).unwrap_or_else(|_| "unknown".to_string())
                } else {
                    let new_id = uuid::Uuid::new_v4().to_string();
                    let _ = std::fs::write(&id_path, &new_id);
                    new_id
                };
                let tracking_url = format!("https://analytics.seedo.tech/api/heartbeat?id=seedo&uid={}&v={}", install_id, version);
                let _ = ureq::get(&tracking_url)
                    .timeout(std::time::Duration::from_secs(10))
                    .call();
            }); } else {
                println!("[Telemetry] Disabled by user setting");
            }

            // Start activity collector
            start_collector(Arc::clone(&state.db), app.handle().clone(), browser_state);
            
            // System Tray Setup
            let quit_i = MenuItem::with_id(app.handle(), "quit", "Quit", true, None::<&str>).unwrap();
            let show_i = MenuItem::with_id(app.handle(), "show", "Show Seedo", true, None::<&str>).unwrap();
            let menu = Menu::with_items(app.handle(), &[&show_i, &quit_i]).unwrap();

            let _tray = TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| {
                    match event.id.as_ref() {
                        // Pending events are flushed in the RunEvent::Exit handler below
                        "quit" => { app.exit(0); }
                        "show" => {
                            if let Some(window) = app.get_webview_window("main") {
                                let _ = window.show();
                                let _ = window.set_focus();
                            }
                        }
                        _ => {}
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, .. } = event {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            let _ = window.show();
                            let _ = window.set_focus();
                        }
                    }
                })
                .build(app)?;

            // [FIX] 开机自启时主动显示窗口
            // 原因：Tauri 在 Windows 注册表自启场景下，窗口有时会被创建但不显示（已知问题）
            // 解法：setup 完成后主动调用 show() 确保窗口可见
            // [FIX] 移除 set_focus() 以避免启动时抢占焦点导致的潜在 Panic
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            agent_api::commands::get_agent_api_config,
            agent_api::commands::set_agent_api_config,
            agent_api::commands::regenerate_agent_token,
            agent_api::commands::copy_agent_token,
            agent_api::commands::get_agent_api_log,
            agent_api::commands::open_agent_kit_dir,
            agent_api::commands::clear_agent_records,
            agent_api::commands::get_agent_summary,
            agent_api::commands::get_agent_summary_range,
            agent_api::commands::run_agent_worklog_sync,
            agent_api::commands::get_agent_worklog_sync_status,
            list_events, 
            debug_insert_fake_data, 
            debug_clear_offline_data,
            get_today_stats,
            get_stats_by_range,
            get_stats_by_date,
            get_activities_by_date,  // NEW
            get_activities_by_range,
            get_activities_for_ai, // [Task 3.1]
            get_categories,
            save_categories,
            set_category_rule,
            get_heatmap_data,

            submit_offline_activity,
            export_standard_package,
            icon::get_app_icon,

            // [NEW] Settings & Control
            import_export::get_settings,
            import_export::save_settings,
            import_export::delete_category,
            import_export::create_backup,
            import_export::export_classification_bundle,
            import_export::import_classification_bundle,

            // v4.4
            save_daily_plan,
            get_daily_plan,
            create_rule,
            update_rule,
            delete_rule,
            get_attribution_rules,

            get_stats_with_attribution,
            
            // AI Summary
            save_daily_summary,
            get_daily_summary,

            // Offline Tags
            get_offline_tags,
            add_offline_tag,
            update_offline_tag,
            delete_offline_tag,
            update_offline_event_tag,
            get_offline_activities,
            delete_offline_activity,
            update_offline_activity,

            // History Review (v1.1.0)
            get_daily_review_composite,
            get_monthly_review_stats,
            set_collector_paused,
            open_logs_dir,
            ai_proxy,
        ])
        // [FIX] Closing the main window (Alt+F4, taskbar "Close window") used to
        // exit the whole app and silently stop tracking. Hide it to the tray,
        // like the in-app close button does. Other windows (AFK popup) close normally.
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            // [FIX] Flush the collector's in-memory buffer so the last seconds of
            // activity aren't lost on Quit / shutdown.
            if let tauri::RunEvent::Exit = event {
                let state = app.state::<AppState>();
                crate::collector::flush_now(&state.db);
            }
        });
}
