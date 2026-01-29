use std::sync::{Arc, Mutex};
use std::thread;
use tiny_http::{Server, Response};
use serde::Deserialize;
use std::time::{SystemTime, UNIX_EPOCH};
use log::{info, error};

#[derive(Clone, Default)]
pub struct BrowserState {
    pub url: String,
    pub title: String,
    pub page_type: String,      // NEW: 'video' | 'course' | 'document' | 'social' | 'development' | 'other'
    pub favicon: String,         // NEW: Favicon URL for future use
    pub last_update: i64,
}

#[derive(Deserialize)]
struct ActivityPayload {
    url: String,
    title: String,
    #[serde(default)]
    #[serde(rename = "pageType")]  // JS uses camelCase
    page_type: String,
    #[serde(default)]
    favicon: String,
    #[serde(default)]
    timestamp: i64,
}

pub fn start_server(shared_state: Arc<Mutex<BrowserState>>) {
    thread::spawn(move || {
        let server = match Server::http("127.0.0.1:16123") {
            Ok(s) => s,
            Err(e) => {
                error!("Failed to start HTTP server: {}", e);
                return;
            }
        };

        info!("HTTP Server listening on 127.0.0.1:16123");

        for mut request in server.incoming_requests() {
            if request.url() == "/activity" && request.method() == &tiny_http::Method::Post {
                let mut content = String::new();
                if request.as_reader().read_to_string(&mut content).is_ok() {
                    if let Ok(payload) = serde_json::from_str::<ActivityPayload>(&content) {
                        if let Ok(mut state) = shared_state.lock() {
                            state.url = payload.url;
                            state.title = payload.title;
                            state.page_type = payload.page_type;    // NEW
                            state.favicon = payload.favicon;        // NEW
                            state.last_update = SystemTime::now()
                                .duration_since(UNIX_EPOCH)
                                .unwrap()
                                .as_secs() as i64;
                        }
                    }
                }
                let _ = request.respond(Response::from_string("OK"));
            } else {
                let _ = request.respond(Response::empty(404));
            }
        }
    });
}
