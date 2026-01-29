/*
[INPUT]  : HTTP Requests from Browser Extension
[OUTPUT] : Shared BrowserState (Arc<Mutex>)
[POS]    : Desktop App Internal Server
[DECISION]: Use tiny_http for minimal dependency footprint. Run in separate thread to avoid blocking main loop.
*/
use std::sync::{Arc, Mutex};
use std::thread;
use tiny_http::{Server, Response, Header};
use serde::Deserialize;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Clone, Default)]
pub struct BrowserState {
    pub url: String,
    pub title: String,
    pub favicon: String,
    pub page_type: String,
    pub last_update: i64,
}

#[derive(Deserialize)]
struct ActivityPayload {
    url: String,
    title: String,
    #[serde(default)]
    favicon: String,
    #[serde(default)]
    #[serde(rename = "pageType")]
    page_type: String,
    #[serde(default)]
    timestamp: i64,
}

pub fn start_server(shared_state: Arc<Mutex<BrowserState>>) {
    thread::spawn(move || {
        // Bind to localhost
        let server = match Server::http("127.0.0.1:16123") {
            Ok(s) => s,
            Err(e) => {
                eprintln!("Failed to start HTTP server: {}", e);
                return;
            }
        };

        println!("HTTP Server listening on 127.0.0.1:16123");

        for mut request in server.incoming_requests() {
            // CORS Headers
            let cors_header = Header::from_bytes(&b"Access-Control-Allow-Origin"[..], &b"*"[..]).unwrap();
            let methods_header = Header::from_bytes(&b"Access-Control-Allow-Methods"[..], &b"POST, OPTIONS"[..]).unwrap();
            let headers_header = Header::from_bytes(&b"Access-Control-Allow-Headers"[..], &b"Content-Type"[..]).unwrap();

            // Handle Preflight (OPTIONS)
            if request.method() == &tiny_http::Method::Options {
                let _ = request.respond(Response::empty(200)
                    .with_header(cors_header)
                    .with_header(methods_header)
                    .with_header(headers_header));
                continue;
            }

            if request.url() == "/activity" && request.method() == &tiny_http::Method::Post {
                let mut content = String::new();
                if request.as_reader().read_to_string(&mut content).is_ok() {
                    // Normalize JSON
                    if let Ok(payload) = serde_json::from_str::<ActivityPayload>(&content) {
                        if let Ok(mut state) = shared_state.lock() {
                            state.url = payload.url.clone();
                            state.title = payload.title.clone();
                            state.favicon = payload.favicon.clone();
                            state.page_type = payload.page_type.clone();
                            state.last_update = SystemTime::now()
                                .duration_since(UNIX_EPOCH)
                                .unwrap()
                                .as_secs() as i64;
                            // Debug: Uncomment to see incoming data
                            // println!("[HTTP Server] Received: {} - {} ({})", payload.url, payload.title, payload.page_type);
                        }
                    }
                }
                let _ = request.respond(Response::from_string("OK").with_header(cors_header));
            } else {
                let _ = request.respond(Response::empty(404).with_header(cors_header));
            }
        }
    });
}
