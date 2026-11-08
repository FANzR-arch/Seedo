/*
[INPUT]  : HTTP Requests from Browser Extension
[OUTPUT] : Shared BrowserState (Arc<Mutex>)
[POS]    : Desktop App Internal Server
[DECISION]: Use tiny_http for minimal dependency footprint. Run in separate thread to avoid blocking main loop.
*/
use std::sync::{Arc, Mutex};

use std::io::Read;
use tiny_http::{Response, Header};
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
    #[allow(dead_code)]
    timestamp: i64,
}

/// Max accepted request body (the extension payload is a few hundred bytes)
const MAX_BODY_BYTES: usize = 64 * 1024;

/// Browser-extension origins we accept (Chrome/Edge/Brave, Firefox, Safari-style)
fn is_extension_origin(origin: &str) -> bool {
    origin.starts_with("chrome-extension://")
        || origin.starts_with("moz-extension://")
        || origin.starts_with("extension://")
}

pub fn handle(mut request: tiny_http::Request, shared_state: Arc<Mutex<BrowserState>>) {
            // [SECURITY] Only browser extensions (or non-browser local clients that
            // send no Origin at all) may talk to us. A normal web page always
            // sends `Origin: https://...`, so it can no longer forge activity.
            let origin = request
                .headers()
                .iter()
                .find(|h| h.field.equiv("Origin"))
                .map(|h| h.value.as_str().to_string());
            let origin_allowed = origin.as_deref().map_or(true, is_extension_origin);
            if !origin_allowed {
                let _ = request.respond(Response::empty(403));
                return;
            }

            // CORS: echo the extension origin instead of a wildcard
            let cors_header = origin
                .as_deref()
                .and_then(|o| Header::from_bytes(&b"Access-Control-Allow-Origin"[..], o.as_bytes()).ok());
            let methods_header = Header::from_bytes(&b"Access-Control-Allow-Methods"[..], &b"GET, POST, OPTIONS"[..]).unwrap();
            let headers_header = Header::from_bytes(&b"Access-Control-Allow-Headers"[..], &b"Content-Type"[..]).unwrap();

            let with_cors = |resp: Response<std::io::Cursor<Vec<u8>>>| match cors_header.clone() {
                Some(h) => resp.with_header(h),
                None => resp,
            };

            // Handle Preflight (OPTIONS)
            if request.method() == &tiny_http::Method::Options {
                let resp = with_cors(Response::from_data(Vec::new()).with_status_code(200))
                    .with_header(methods_header)
                    .with_header(headers_header);
                let _ = request.respond(resp);
                return;
            }

            // Health check for the extension's connection indicator
            if request.url() == "/health" && request.method() == &tiny_http::Method::Get {
                let _ = request.respond(with_cors(Response::from_string(r#"{"ok":true,"app":"seedo"}"#)));
                return;
            }

            if request.url() == "/activity" && request.method() == &tiny_http::Method::Post {
                // [SECURITY] Cap the body size so a huge request can't exhaust memory
                if request.body_length().map_or(false, |len| len > MAX_BODY_BYTES) {
                    let _ = request.respond(with_cors(Response::from_data(Vec::new()).with_status_code(413)));
                    return;
                }
                let mut buf = Vec::new();
                let read_ok = request
                    .as_reader()
                    .take(MAX_BODY_BYTES as u64 + 1)
                    .read_to_end(&mut buf)
                    .is_ok();
                if !read_ok || buf.len() > MAX_BODY_BYTES {
                    let _ = request.respond(with_cors(Response::from_data(Vec::new()).with_status_code(413)));
                    return;
                }
                let content = String::from_utf8_lossy(&buf);
                // Normalize JSON
                if let Ok(payload) = serde_json::from_str::<ActivityPayload>(&content) {
                    if let Ok(mut state) = shared_state.lock() {
                        state.url = payload.url.clone();
                        state.title = payload.title.clone();
                        state.favicon = payload.favicon.clone();
                        state.page_type = payload.page_type.clone();
                        state.last_update = SystemTime::now()
                            .duration_since(UNIX_EPOCH)
                            .map(|d| d.as_secs() as i64)
                            .unwrap_or(0);
                        // Debug: Uncomment to see incoming data
                        // println!("[HTTP Server] Received: {} - {} ({})", payload.url, payload.title, payload.page_type);
                    }
                }
                let _ = request.respond(with_cors(Response::from_string("OK")));
            } else {
                let _ = request.respond(with_cors(Response::from_data(Vec::new()).with_status_code(404)));
            }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tiny_http::{TestRequest, Method};

    #[test]
    fn extension_origin_and_body_limit_preserve_activity_behavior() {
        for origin in ["chrome-extension://x", "moz-extension://x", "extension://x"] {
            assert!(is_extension_origin(origin));
        }
        assert!(!is_extension_origin("https://evil.example"));
        let state = Arc::new(Mutex::new(BrowserState::default()));
        let request = || TestRequest::new().with_method(Method::Post).with_path("/activity")
            .with_body(r#"{"url":"https://example.test","title":"Example","pageType":"article"}"#);
        handle(request().with_header(Header::from_bytes("Origin","https://evil.example").unwrap()).into(),state.clone());
        assert!(state.lock().unwrap().url.is_empty());
        handle(request().with_header(Header::from_bytes("Content-Length","65537").unwrap()).into(),state.clone());
        assert!(state.lock().unwrap().url.is_empty());
        handle(request().with_header(Header::from_bytes("Origin","chrome-extension://x").unwrap()).into(),state.clone());
        assert_eq!(state.lock().unwrap().title,"Example");
        handle(TestRequest::new().with_path("/health").into(),state.clone());
        assert_eq!(state.lock().unwrap().url,"https://example.test");
    }
}
