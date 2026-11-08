pub mod api_v1;
mod auth;
mod legacy;
use crate::agent_api::AgentApi;
pub use legacy::BrowserState;
use std::{
    io::Read,
    sync::{
        atomic::{AtomicUsize, Ordering},
        Arc, Mutex,
    },
};
use tiny_http::{Header, Response, Server};

pub fn start_server(browser: Arc<Mutex<BrowserState>>, ctx: Arc<api_v1::ApiContext>) {
    std::thread::spawn(move || {
        let server = match Server::http("127.0.0.1:16123") {
            Ok(server) => server,
            Err(err) => {
                log::error!("[HTTP Server] Could not bind 127.0.0.1:16123: {}", err);
                return;
            }
        };
        let active = Arc::new(AtomicUsize::new(0));
        for mut request in server.incoming_requests() {
            if request
                .url()
                .split('?')
                .next()
                .unwrap_or("")
                .starts_with("/api/v1/")
            {
                if active
                    .fetch_update(Ordering::SeqCst, Ordering::SeqCst, |n| {
                        (n < 4).then_some(n + 1)
                    })
                    .is_err()
                {
                    let _ = request.respond(
                        Response::from_string(
                            api_v1::error(503, "busy", "接口繁忙，请重试")
                                .body
                                .to_string(),
                        )
                        .with_status_code(503)
                        .with_header(
                            Header::from_bytes("Content-Type", "application/json; charset=utf-8")
                                .unwrap(),
                        ),
                    );
                    continue;
                }
                let ctx = ctx.clone();
                let active = active.clone();
                std::thread::spawn(move || {
                    let _release = scopeguard::guard((), |_| {
                        active.fetch_sub(1, Ordering::SeqCst);
                    });
                    let url = url::Url::parse(&format!("http://127.0.0.1{}", request.url()));
                    let mut req = api_v1::ApiRequest {
                        method: request.method().as_str().into(),
                        path: String::new(),
                        query: Default::default(),
                        headers: Default::default(),
                        body: vec![],
                    };
                    if let Ok(url) = url {
                        req.path = url.path().into();
                        req.query = url.query_pairs().into_owned().collect();
                    }
                    for h in request.headers() {
                        let key = h.field.as_str().as_str().to_ascii_lowercase();
                        if req
                            .headers
                            .insert(key.clone(), h.value.as_str().into())
                            .is_some()
                            && ["host", "origin", "authorization"].contains(&key.as_str())
                        {
                            req.headers
                                .insert("origin".into(), "duplicate-header".into());
                        }
                    }
                    let result = if request.body_length().is_some_and(|n| n > api_v1::MAX_BODY) {
                        api_v1::error(413, "payload_too_large", "请求体过大")
                    } else if request
                        .as_reader()
                        .take(api_v1::MAX_BODY as u64 + 1)
                        .read_to_end(&mut req.body)
                        .is_err()
                    {
                        api_v1::error(400, "bad_request", "无法读取请求")
                    } else {
                        api_v1::handle(&req, &ctx)
                    };
                    let _ = request.respond(
                        Response::from_string(result.body.to_string())
                            .with_status_code(result.status)
                            .with_header(
                                Header::from_bytes(
                                    "Content-Type",
                                    "application/json; charset=utf-8",
                                )
                                .unwrap(),
                            ),
                    );
                });
            } else {
                legacy::handle(request, browser.clone());
            }
        }
    });
}

pub fn context(api: Arc<AgentApi>, app: tauri::AppHandle) -> Arc<api_v1::ApiContext> {
    use tauri::Emitter;
    let mut context = api_v1::ApiContext::new(api);
    context.on_written = Some(Box::new(move |kind, key| {
        let _ = app.emit(
            "agent_data_written",
            serde_json::json!({"kind":kind,"key":key}),
        );
    }));
    Arc::new(context)
}
