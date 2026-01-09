use std::io::{self, BufRead, Write};
use serde::{Deserialize, Serialize};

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

fn main() {
    // Basic Stdio Loop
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
                
                // Echo for now (MVP)
                if let Ok(req) = serde_json::from_str::<Request>(input) {
                    process_request(req);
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

fn process_request(req: Request) {
    // Mock Response
    let response = Response {
        jsonrpc: "2.0".to_string(),
        result: Some(serde_json::json!({ "status": "ok", "echo": req.method })),
        error: None,
        id: req.id,
    };
    
    let out = serde_json::to_string(&response).unwrap();
    println!("{}", out);
}
