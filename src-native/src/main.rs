/*
[INPUT]  : Stdin (JSON-RPC 2.0 Requests)
[OUTPUT] : Stdout (JSON-RPC 2.0 Responses)
[POS]    : Sidecar Entry Point
[DECISION]: 使用单线程 event loop 模型处理 IPC，简单可靠且易于调试。
*/
mod db;
mod monitor;
mod legacy_import;
mod browser; // [NEW]

use std::io::{self, BufRead, Write};
use std::sync::{Arc, Mutex};
use serde::{Deserialize, Serialize};
use crate::db::Database;
use crate::monitor::Monitor;

#[derive(Serialize, Deserialize, Debug)]
struct Request {
    jsonrpc: String,
    method: String,
    params: Option<serde_json::Value>,
    id: Option<u64>,
}

#[derive(Serialize, Deserialize, Debug)]
struct Response {
    jsonrpc: String,
    result: Option<serde_json::Value>,
    error: Option<ResponseError>,
    id: Option<u64>,
}

#[derive(Serialize, Deserialize, Debug)]
struct ResponseError {
    code: i32,
    message: String,
}

// ...


fn main() {
    // 1. Initialize DB
    let db = Arc::new(Mutex::new(Database::init("seedo.db").expect("Failed to init DB")));

    // 1.5 Legacy Migration (Auto)
    // Assuming data/db.json relative to execute path
    // In production, execute path is resources/, data/ is parallel?
    // In dev, execute path is target/release/, data/ is ../../data/
    // Let's try flexible paths or just hardcode for dev MVP.
    let legacy_paths = ["data/db.json", "../../data/db.json", "../data/db.json"];
    for path in legacy_paths.iter() {
        if std::path::Path::new(path).exists() {
            let _ = legacy_import::migrate(&db, path);
            break; 
        }
    }

    // 2. Start Monitor

    // 2. Start Monitor
    let monitor = Monitor::new(db.clone());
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
                
                if let Ok(req) = serde_json::from_str::<Request>(input) {
                    process_request(req, &db);
                } else {
                    eprintln!("Invalid JSON: {}", input);
                }
            }
            Err(e) => {
                eprintln!("Error reading stdin: {}", e);
                break;
            }
        }
    }
}

fn process_request(req: Request, db: &Arc<Mutex<Database>>) {
    let result = match req.method.as_str() {
        "get_today_stats" => {
             db.lock().unwrap().get_today_stats().unwrap_or(serde_json::json!([]))
        },
        _ => serde_json::json!({ "status": "ok", "echo": req.method })
    };

    let response = Response {
        jsonrpc: "2.0".to_string(),
        result: Some(result),
        error: None,
        id: req.id,
    };
    
    let out = serde_json::to_string(&response).unwrap();
    println!("{}", out);
}
