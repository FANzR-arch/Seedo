//! Bounded, hidden local Python subprocess. No Agent configuration is modified.
use super::*;
use std::{
    process::{Command, Stdio},
    sync::{atomic::Ordering, Arc},
    thread,
};

fn hidden(command: &mut Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000);
    }
}
pub fn detect_dir() -> Option<PathBuf> {
    let home = std::env::var_os("USERPROFILE")
        .or_else(|| std::env::var_os("HOME"))
        .map(PathBuf::from)?;
    [
        home.join(".claude/skills/agent-worklog"),
        PathBuf::from("D:/00_Formula/05_Skills/agent-worklog"),
        home.join(".agents/skills/agent-worklog"),
    ]
    .into_iter()
    .find(|dir| dir.join("scripts/sync_seedo.py").is_file())
}
fn python(candidates: &[Vec<String>]) -> Option<Vec<String>> {
    candidates
        .iter()
        .find(|candidate| {
            if candidate.is_empty() {
                return false;
            }
            let mut command = Command::new(&candidate[0]);
            command
                .args(&candidate[1..])
                .arg("--version")
                .stdout(Stdio::piped())
                .stderr(Stdio::piped());
            hidden(&mut command);
            command.output().is_ok_and(|out| {
                out.status.success()
                    && (String::from_utf8_lossy(&out.stdout).contains("Python 3.")
                        || String::from_utf8_lossy(&out.stderr).contains("Python 3."))
            })
        })
        .cloned()
}
pub fn status(api: &AgentApi) -> Value {
    let mut value = api
        .sync_status
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .clone();
    value["running"] = json!(api.syncing.load(Ordering::SeqCst));
    value
}
pub fn run(api: Arc<AgentApi>) -> Result<Value, String> {
    if api
        .syncing
        .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
        .is_err()
    {
        return Err("同步正在运行".into());
    }
    let _release = scopeguard::guard((), |_| api.syncing.store(false, Ordering::SeqCst));
    let result = run_inner(&api);
    let value = match &result {
        Ok(value) => value.clone(),
        Err(message) => {
            json!({"last_sync_at":chrono::Local::now().timestamp_millis(),"exit_code":1,"error":message,"summary":null})
        }
    };
    *api.sync_status.lock().map_err(|_| "同步状态暂不可用")? = value;
    result
}
fn run_inner(api: &AgentApi) -> Result<Value, String> {
    let cfg = api.settings()?;
    if cfg["agentlog_enabled"] != true {
        return Err("请在本地 Agent 设置打开 Agent 工作记录".into());
    }
    let configured = cfg["agent_worklog_dir"].as_str().unwrap_or("");
    let dir = if configured.is_empty() {
        detect_dir().ok_or("未找到同步脚本")?
    } else {
        PathBuf::from(configured)
    };
    let script = dir.join("scripts/sync_seedo.py");
    if !script.is_file() {
        return Err("未找到同步脚本".into());
    }
    let candidates = vec![
        vec!["py".into(), "-3".into()],
        vec!["python".into()],
        vec!["python3".into()],
    ];
    let python = python(&candidates).ok_or("未找到 Python")?;
    let mut command = Command::new(&python[0]);
    command
        .args(&python[1..])
        .arg(script)
        .args(["--quiet", "--json"])
        .env("PYTHONUTF8", "1")
        .env("SEEDO_DISCOVERY_FILE", api.dir.join("agent_api.json"))
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    hidden(&mut command);
    let mut child = command.spawn().map_err(|_| "无法启动 Python 同步进程")?;
    let deadline = Instant::now() + Duration::from_secs(120);
    loop {
        match child.try_wait() {
            Ok(Some(_)) => break,
            Ok(None) => {}
            Err(_) => {
                let _ = child.kill();
                let _ = child.wait();
                return Err("无法读取同步进程状态".into());
            }
        }
        if Instant::now() >= deadline {
            let _ = child.kill();
            let _ = child.wait();
            return Err("同步超时，请检查同步路径".into());
        }
        thread::sleep(Duration::from_millis(100));
    }
    let output = child.wait_with_output().map_err(|_| "无法读取同步结果")?;
    let code = output.status.code().unwrap_or(1);
    let summary = if code == 0 {
        parse_summary(&output.stdout)?
    } else {
        Value::Null
    };
    Ok(
        json!({"last_sync_at":chrono::Local::now().timestamp_millis(),"exit_code":code,"summary":summary,
        "error":match code {0=>None,2=>Some("Seedo 未连接或 Agent 工作记录未启用"),_=>Some("同步失败，请检查本地接口与同步路径")}}),
    )
}

fn parse_summary(bytes: &[u8]) -> Result<Value, String> {
    let summary: Value = serde_json::from_slice(bytes).map_err(|_| "同步结果格式无效")?;
    // Keep only numeric counts, never arbitrary subprocess output.
    let mut result = json!({});
    for key in ["accepted", "duplicates", "skipped", "events"] {
        result[key] = json!(summary[key].as_u64().ok_or("同步结果格式无效")?);
    }
    Ok(result)
}
pub fn start(api: Arc<AgentApi>) {
    thread::spawn(move || {
        thread::sleep(Duration::from_secs(60));
        loop {
            let cfg = api.settings().unwrap_or_default();
            let missing_python = status(&api)["error"] == "未找到 Python";
            if cfg["agentlog_enabled"] == true
                && cfg["agentlog_auto_sync"] == true
                && !missing_python
            {
                let _ = run(api.clone());
            }
            thread::sleep(Duration::from_secs(15 * 60));
        }
    });
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn python_candidates_are_injectable() {
        assert!(python(&[vec!["seedo-no-such-python".into()]]).is_none());
        #[cfg(windows)]
        assert!(python(&[vec![
            "cmd.exe".into(),
            "/c".into(),
            "echo".into(),
            "Python 3.14".into()
        ]])
        .is_some());
    }
    #[test]
    fn subprocess_summary_only_retains_valid_counts() {
        let value = parse_summary(
            br#"{"accepted":3,"duplicates":2,"skipped":0,"events":5,"private":"never display"}"#,
        )
        .unwrap();
        assert_eq!(
            value,
            json!({"accepted":3,"duplicates":2,"skipped":0,"events":5})
        );
        assert!(parse_summary(b"invalid").is_err());
        assert!(parse_summary(br#"{"accepted":"not a count"}"#).is_err());
    }
}
