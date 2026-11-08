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
#[tauri::command]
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
    Ok(cfg)
}
#[tauri::command]
pub fn set_agent_api_config(
    app: tauri::AppHandle,
    api: State<Arc<AgentApi>>,
    patch: Value,
) -> Result<Value, String> {
    api.patch(patch)?;
    get_agent_api_config(app, api)
}
#[tauri::command]
pub fn regenerate_agent_token(
    app: tauri::AppHandle,
    api: State<Arc<AgentApi>>,
) -> Result<Value, String> {
    api.regenerate_token()?;
    api.refresh_discovery_file()?;
    get_agent_api_config(app, api)
}
#[tauri::command]
pub fn copy_agent_token(api: State<Arc<AgentApi>>) -> Result<String, String> {
    api.token().ok_or("尚未生成令牌".into())
}
#[tauri::command]
pub fn get_agent_api_log(api: State<Arc<AgentApi>>) -> Result<Vec<Value>, String> {
    Ok(api
        .log
        .lock()
        .map_err(|_| "访问记录暂不可用")?
        .iter()
        .cloned()
        .collect())
}
#[tauri::command]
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

#[tauri::command]
pub fn clear_agent_records(api: State<Arc<AgentApi>>) -> Result<u64, String> {
    api.db
        .clear_agent_records()
        .map_err(|_| "无法清除 Agent 记录".into())
}
#[tauri::command]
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
#[tauri::command]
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
