/*
[INPUT]  : Stdin (JSON-RPC 2.0 Requests)
[OUTPUT] : Stdout (JSON-RPC 2.0 Responses)
[POS]    : Sidecar Entry Point
[DECISION]: 使用单线程 event loop 模型处理 IPC，简单可靠且易于调试。
*/
mod db;
mod monitor;
mod legacy_import;
mod browser;
mod http_server; // [NEW]

extern crate simplelog;
use simplelog::*;
use std::fs::File;
use log::{info, error};

use std::io::{self, BufRead};
use std::sync::{Arc, Mutex};
use serde::{Deserialize, Serialize};
use crate::db::Database;
use crate::monitor::Monitor;
use crate::http_server::BrowserState;

#[derive(Serialize, Deserialize, Debug)]
struct Request {
    jsonrpc: String,
    method: String,
    params: Option<serde_json::Value>,
    id: Option<serde_json::Value>,
}

#[derive(Serialize, Deserialize, Debug)]
struct Response {
    jsonrpc: String,
    result: Option<serde_json::Value>,
    error: Option<ResponseError>,
    id: Option<serde_json::Value>,
}

#[derive(Serialize, Deserialize, Debug)]
struct ResponseError {
    code: i32,
    message: String,
}


fn main() {
    // 0. Init Logging (File Only, No Console)
    let _ = WriteLogger::init(
        LevelFilter::Info,
        Config::default(),
        File::create("sidecar.log").unwrap_or_else(|_| File::create("sidecar_fallback.log").unwrap())
    );
    info!("Starting Seedo Sidecar...");
    if let Ok(cwd) = std::env::current_dir() {
        info!("Current Working Directory: {:?}", cwd);
    }


    // 1. Initialize DB
    let db = Arc::new(Mutex::new(Database::init("seedo.db").expect("Failed to init DB")));

    // 1.5 Legacy Migration (Auto)
    let legacy_paths = ["data/db.json", "data/db.json.bak", "../../data/db.json", "../data/db.json"];
    for path in legacy_paths.iter() {
        if std::path::Path::new(path).exists() {
            info!("[Main] Attempting migration from: {}", path);
            let _ = legacy_import::migrate(&db, path);
            break; 
        }
    }

    // 1.8 Browser State & Server
    let browser_state = Arc::new(Mutex::new(BrowserState::default()));
    http_server::start_server(browser_state.clone());

    // 2. Start Monitor
    let monitor = Monitor::new(db.clone(), browser_state);
    monitor.start();

    // 3. IPC Loop
    let stdin = io::stdin();
    let mut handle = stdin.lock();
    let mut buffer = String::new();

    loop {
        buffer.clear();
        match handle.read_line(&mut buffer) {
            Ok(0) => break, // EOF
            Ok(_) => {
                let input = buffer.trim();
                if input.is_empty() { continue; }
                
                info!("Received request: {}", input);

                if let Ok(req) = serde_json::from_str::<Request>(input) {
                    process_request(req, &db);
                } else {
                    error!("Invalid JSON: {}", input);
                }
            }
            Err(e) => {
                error!("Error reading stdin: {}", e);
                break;
            }
        }
    }
}

fn process_request(req: Request, db: &Arc<Mutex<Database>>) {
    // Optmized Lock Scope: Lock is dropped immediately after query
    let result = match req.method.as_str() {
        "get_today_stats" => {
             let guard = db.lock().unwrap();
             guard.get_today_stats().unwrap_or(serde_json::json!([]))
        },
        "get_stats_by_date" => {
            let date = req.params.and_then(|p| p["date"].as_str().map(|s| s.to_string())).unwrap_or_default();
             let guard = db.lock().unwrap();
            guard.get_stats_by_date(&date).unwrap_or(serde_json::json!([]))
        },
        "get_stats_by_range" => {
             let range = req.params.and_then(|p| p["range"].as_str().map(|s| s.to_string())).unwrap_or("day".to_string());
             let guard = db.lock().unwrap();
             guard.get_stats_by_range(&range).unwrap_or(serde_json::json!([]))
        },
        "get_heatmap_data" => {
            let guard = db.lock().unwrap();
            guard.get_heatmap_stats().unwrap_or(serde_json::json!({}))
        },
        "set_category" => {
            if let Some(p) = req.params {
                let process = p["process_name"].as_str().unwrap_or("");
                let category = p["category"].as_str().unwrap_or("");
                if !process.is_empty() {
                    let guard = db.lock().unwrap();
                    let _ = guard.upsert_app_category(process, category);
                }
            }
            serde_json::json!({ "success": true })
        },
        _ => serde_json::json!({ "status": "ok", "echo": req.method })
    };

    let response = Response {
        jsonrpc: "2.0".to_string(),
        result: Some(result),
        error: None,
        id: req.id,
    };
    
    // Stdout is EXCLUSIVELY for responses
    let out = serde_json::to_string(&response).unwrap();
    println!("{}", out);
}
