use super::*;
use std::sync::Arc;
use tauri::{Manager, State};

fn kit_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    if cfg!(debug_assertions) {
        Ok(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../../integrations/agent-kit"))
    } else {
        app.path()
            .resource_dir()
            .map(|dir| dir.join("agent-kit"))
            .map_err(|_| "无法定位工具包".into())
    }
}
#[tauri::command(async)]
pub fn get_agent_api_config(
    app: tauri::AppHandle,
    api: State<Arc<AgentApi>>,
) -> Result<Value, String> {
    let mut cfg = api.settings()?;
    let token = api.token();
    cfg["token_exists"] = json!(token.is_some());
    cfg["token_last4"] = json!(token.map(|s| s[s.len() - 4..].to_string()));
    cfg["kit_dir"] = json!(kit_dir(&app)?);
    cfg["discovery_file"] = json!(api.dir.join("agent_api.json"));
    if cfg["agent_worklog_dir"] == "" {
        cfg["agent_worklog_dir"] = json!(super::sync::detect_dir()
            .map(|p| p.to_string_lossy().into_owned())
            .unwrap_or_default());
    }
    cfg["sync_script_found"] = json!(PathBuf::from(
        cfg["agent_worklog_dir"].as_str().unwrap_or("")
    )
    .join("scripts/sync_seedo.py")
    .is_file());
    Ok(cfg)
}
#[tauri::command(async)]
pub fn set_agent_api_config(
    app: tauri::AppHandle,
    api: State<Arc<AgentApi>>,
    patch: Value,
) -> Result<Value, String> {
    api.patch(patch)?;
    get_agent_api_config(app, api)
}
#[tauri::command(async)]
pub fn regenerate_agent_token(
    app: tauri::AppHandle,
    api: State<Arc<AgentApi>>,
) -> Result<Value, String> {
    api.regenerate_token()?;
    api.refresh_discovery_file()?;
    get_agent_api_config(app, api)
}
#[tauri::command(async)]
pub fn copy_agent_token(api: State<Arc<AgentApi>>) -> Result<String, String> {
    api.token().ok_or("尚未生成令牌".into())
}
#[tauri::command(async)]
pub fn get_agent_api_log(api: State<Arc<AgentApi>>) -> Result<Vec<Value>, String> {
    Ok(api
        .log
        .lock()
        .map_err(|_| "访问记录暂不可用")?
        .iter()
        .cloned()
        .collect())
}
#[tauri::command(async)]
pub fn open_agent_kit_dir(app: tauri::AppHandle) -> Result<(), String> {
    let dir = kit_dir(&app)?;
    if !dir.is_dir() {
        return Err("工具包目录尚未安装".into());
    }
    std::process::Command::new("explorer.exe")
        .arg(dir)
        .spawn()
        .map_err(|_| "无法打开工具包目录")?;
    Ok(())
}

#[tauri::command(async)]
pub fn clear_agent_records(api: State<Arc<AgentApi>>) -> Result<u64, String> {
    api.db
        .clear_agent_records()
        .map_err(|_| "无法清除 Agent 记录".into())
}
#[tauri::command(async)]
pub fn get_agent_summary(api: State<Arc<AgentApi>>, date: String) -> Result<Value, String> {
    let day = crate::http::api_v1::date(&date).map_err(|_| "日期格式无效")?;
    let end = day.succ_opt().ok_or("日期格式无效")?;
    api.db
        .get_agent_summary(
            crate::db::local_midnight_ms(day),
            crate::db::local_midnight_ms(end),
            chrono::Local::now().timestamp_millis(),
        )
        .map_err(|_| "无法读取 Agent 记录".into())
}
#[tauri::command(async)]
pub fn get_agent_summary_range(
    api: State<Arc<AgentApi>>,
    start_date: String,
    end_date: String,
) -> Result<Value, String> {
    let start = crate::http::api_v1::date(&start_date).map_err(|_| "日期格式无效")?;
    let end = crate::http::api_v1::date(&end_date).map_err(|_| "日期格式无效")?;
    if end <= start || (end - start).num_days() > 366 {
        return Err("日期范围无效".into());
    }
    api.db
        .get_agent_summary(
            crate::db::local_midnight_ms(start),
            crate::db::local_midnight_ms(end),
            chrono::Local::now().timestamp_millis(),
        )
        .map_err(|_| "无法读取 Agent 记录".into())
}

#[tauri::command]
pub async fn run_agent_worklog_sync(api: State<'_, Arc<AgentApi>>) -> Result<Value, String> {
    let api = api.inner().clone();
    tauri::async_runtime::spawn_blocking(move || super::sync::run(api))
        .await
        .map_err(|_| "同步线程失败".to_string())?
}
#[tauri::command(async)]
pub fn get_agent_worklog_sync_status(api: State<Arc<AgentApi>>) -> Value {
    super::sync::status(&api)
}
