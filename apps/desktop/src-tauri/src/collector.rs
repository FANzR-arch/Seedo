/*
[INPUT]  : Windows API, DbManager, AppHandle
[OUTPUT] : Background Activity Collector with AFK Detection
[POS]    : Backend Service (Daemon)
[DECISION]: Run in a separate thread with 1s tick. Buffer events in memory and flush every 10s to minimize DB I/O.
           AFK detection triggers a popup window when user returns after idle threshold.
*/
use crate::db::{DbManager, Event};
use crate::windows_api::{get_foreground_window_info, get_idle_time};
use chrono::Local;
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, WebviewUrl, WebviewWindowBuilder};
use std::thread;

use std::time::{Duration, SystemTime, UNIX_EPOCH};
use crate::http_server::BrowserState; // [NEW]
use url::Url;

// AFK threshold in milliseconds (5 minutes)
const AFK_THRESHOLD_MS: u64 = 5 * 60 * 1000;

struct SessionBuffer {
    current: Option<Event>,
    pending: Vec<Event>,
}

impl SessionBuffer {
    fn new() -> Self {
        Self {
            current: None,
            pending: Vec::new(),
        }
    }

    fn process(&mut self, app_name: String, title: String, path: Option<String>, url: Option<String>, page_type: Option<String>, now_ms: i64) -> Option<Vec<Event>> {
        let should_merge = self.current.as_ref().map_or(false, |curr| {
            curr.app_or_domain == app_name && curr.title == title && curr.url == url
        });

        if should_merge {
            // Extend current session
            if let Some(ref mut curr) = self.current {
                curr.end_ts = now_ms;
            }
            None
        } else {
            // Finalize current session and start new one
            let mut to_flush = None;
            if let Some(curr) = self.current.take() {
                self.pending.push(curr);
                if self.pending.len() >= 10 {
                    to_flush = Some(std::mem::take(&mut self.pending));
                }
            }

            // Start new session
            self.current = Some(Event {
                id: None,
                source: "desktop".to_string(),
                start_ts: now_ms,
                end_ts: now_ms,
                app_or_domain: app_name,
                title,
                url, // [UPDATED]
                path,
                page_type, // [NEW]
                is_redacted: false,
            });

            to_flush
        }
    }

    fn flush_all(&mut self) -> Vec<Event> {
        let mut result = std::mem::take(&mut self.pending);
        if let Some(curr) = self.current.take() {
            result.push(curr);
        }
        result
    }
}

/// AFK 状态机
struct AfkState {
    /// 是否当前处于 AFK 状态
    is_afk: bool,
    /// AFK 开始时间戳（毫秒）
    afk_start_ts: i64,
}

impl AfkState {
    fn new() -> Self {
        Self {
            is_afk: false,
            afk_start_ts: 0,
        }
    }

    /// 处理每秒的 idle 时间检测
    /// 返回 Some((start_ts, end_ts)) 如果用户从 AFK 返回
    fn process(&mut self, idle_ms: u64, now_ms: i64) -> Option<(i64, i64)> {
        if idle_ms >= AFK_THRESHOLD_MS {
            // 进入或保持 AFK 状态
            if !self.is_afk {
                self.is_afk = true;
                // AFK 开始时间 = 当前时间 - idle 时长
                self.afk_start_ts = now_ms - (idle_ms as i64);
                println!("[Collector] User went AFK at {}", self.afk_start_ts);
            }
            None
        } else {
            // 用户活跃
            if self.is_afk {
                // 用户刚从 AFK 返回！
                self.is_afk = false;
                let afk_start = self.afk_start_ts;
                let afk_end = now_ms;
                println!("[Collector] User returned from AFK. Duration: {}s", (afk_end - afk_start) / 1000);
                Some((afk_start, afk_end))
            } else {
                None
            }
        }
    }
}

/// 在桌面右下角创建独立的弹窗窗口
fn show_return_popup(app_handle: &AppHandle, afk_start: i64, afk_end: i64) {
    let duration_secs = (afk_end - afk_start) / 1000;
    
    // 窗口尺寸（稍大一些确保内容显示完整）
    let window_width = 340.0;
    let window_height = 400.0;
    
    // 右下角定位（使用默认屏幕尺寸估算）
    let (screen_width, screen_height) = (1920.0, 1080.0);
    let x = screen_width - window_width - 20.0;
    let y = screen_height - window_height - 60.0; // 留出任务栏空间
    
    // 构建弹窗 URL（带参数）
    let popup_url = format!("return-popup.html?start={}&end={}&duration={}", afk_start, afk_end, duration_secs);
    
    // 创建独立窗口
    let result = WebviewWindowBuilder::new(
        app_handle,
        "return-popup",
        WebviewUrl::App(popup_url.into())
    )
    .title("Seedo - 回归")
    .inner_size(window_width, window_height)
    .position(x, y)
    .decorations(false)      // 无边框
    .always_on_top(true)     // 置顶
    .resizable(false)        // 不可调整大小
    .skip_taskbar(true)      // 不在任务栏显示
    .transparent(false)      // 禁用透明（避免关闭问题）
    .build();
    
    match result {
        Ok(_) => println!("[Collector] Return popup window created successfully"),
        Err(e) => {
            // 如果窗口已存在，尝试聚焦它
            if e.to_string().contains("already exists") {
                println!("[Collector] Popup window already exists, emitting event instead");
                let _ = app_handle.emit("return-from-idle", serde_json::json!({
                    "start_ts": afk_start,
                    "end_ts": afk_end,
                    "duration_secs": duration_secs
                }));
            } else {
                println!("[Collector] Failed to create popup window: {}", e);
            }
        }
    }
}

pub fn start_collector(db: Arc<Mutex<Option<DbManager>>>, app_handle: AppHandle, browser_state: Arc<Mutex<BrowserState>>) {
    thread::spawn(move || {
        let mut buffer = SessionBuffer::new();
        let mut afk_state = AfkState::new();
        let mut last_flush = Local::now().timestamp_millis();

        loop {
            thread::sleep(Duration::from_millis(1000));

            let now = Local::now().timestamp_millis();
            let now_sec = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs() as i64;
            
            // AFK Detection
            let idle_ms = get_idle_time();
            if let Some((afk_start, afk_end)) = afk_state.process(idle_ms, now) {
                // 用户从 AFK 返回 -> 创建桌面右下角弹窗
                show_return_popup(&app_handle, afk_start, afk_end);
            }

            // 只在非 AFK 状态下记录活动
            if !afk_state.is_afk {
                // Get foreground window
                if let Some((app_name, title, path)) = get_foreground_window_info() {
                    
                    // [NEW] Browser Extension Integration (Enhanced with 10s timeout + title matching)
                    let mut url = None;
                    let mut page_type = None;
                    let app_lower = app_name.to_lowercase();
                    if app_lower == "chrome.exe" || app_lower == "msedge.exe" || app_lower == "brave.exe" {
                        if let Ok(state) = browser_state.lock() {
                            // Strategy: Use title matching for long-term URL persistence (video watching fix)
                            if now_sec - state.last_update < 10 {
                                // Fresh data (<10 seconds): Use directly
                                url = Some(state.url.clone());
                                if !state.page_type.is_empty() {
                                    page_type = Some(state.page_type.clone());
                                }
                            } else if !state.title.is_empty() && title.contains(&state.title) {
                                // Stale data but title still matches: User likely on same page (watching video)
                                url = Some(state.url.clone());
                                if !state.page_type.is_empty() {
                                    page_type = Some(state.page_type.clone());
                                }
                            }
                            // Otherwise: URL stays None (fallback to window title only)
                        }
                    }

                    // Override app_name with domain for websites
                    let mut final_app_name = app_name; 
                    let mut final_path = path;
                    if let Some(ref u) = url {
                         if let Ok(parsed) = Url::parse(u) {
                             if let Some(domain) = parsed.host_str() {
                                 // Strip 'www.' prefix if present
                                 final_app_name = if domain.starts_with("www.") {
                                     domain[4..].to_string()
                                 } else {
                                     domain.to_string()
                                 };
                                 // Clear path for websites so frontend can distinguish them
                                 final_path = None;
                             }
                         }
                    }

                    if let Some(events) = buffer.process(final_app_name, title, final_path, url, page_type, now) {
                        // Flush to DB
                        if let Ok(db_guard) = db.lock() {
                            if let Some(manager) = db_guard.as_ref() {
                                let _ = manager.insert_events_batch(&events);
                            }
                        }
                    }
                }
            }


            // Time-based flush (every 10s)
            if now - last_flush > 10000 {
                let events = buffer.flush_all();
                if !events.is_empty() {
                    if let Ok(db_guard) = db.lock() {
                        if let Some(manager) = db_guard.as_ref() {
                            let _ = manager.insert_events_batch(&events);
                        }
                    }
                }
                last_flush = now;
            }
        }
    });
}
