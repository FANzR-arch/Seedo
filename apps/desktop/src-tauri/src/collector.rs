/*
[INPUT]  : Windows API, DbManager, AppHandle
[OUTPUT] : Background Activity Collector with AFK Detection
[POS]    : Backend Service (Daemon)
[DECISION]: Run in a separate thread with 1s tick. Buffer events in memory and flush every 10s to minimize DB I/O.
           AFK detection triggers a popup window when user returns after idle threshold.
*/
use crate::db::{DbManager, Event};
use crate::windows_api::{get_foreground_window_info, get_idle_time, get_cursor_position};
use chrono::Local;
use std::sync::{Arc, Mutex};
use std::sync::atomic::{AtomicBool, Ordering}; // [NEW]
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};
use std::thread;

use std::time::{Duration, SystemTime, UNIX_EPOCH};
use crate::http_server::BrowserState;
use url::Url;

// [NEW] Global pause flag
static IS_PAUSED: AtomicBool = AtomicBool::new(false);

pub fn set_paused(paused: bool) {
    IS_PAUSED.store(paused, Ordering::SeqCst);
    println!("[Collector] Tracking paused: {}", paused);
}

// AFK threshold in milliseconds (15 minutes)
const AFK_THRESHOLD_MS: u64 = 15 * 60 * 1000;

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

/// 触发从 AFK 返回的事件：在鼠标附近创建弹窗，自动适配真实屏幕尺寸
fn show_return_popup(app_handle: &AppHandle, afk_start: i64, afk_end: i64) {
    let duration_secs = (afk_end - afk_start) / 1000;

    // 获取鼠标当前位置（物理像素坐标）
    let cursor_pos = get_cursor_position().unwrap_or(crate::windows_api::CursorPosition { x: 0, y: 0 });
    println!("[Collector] AFK return popup, cursor at ({}, {})", cursor_pos.x, cursor_pos.y);

    // 弹窗尺寸（逻辑像素）
    let popup_w = 380.0_f64;
    let popup_h = 540.0_f64;

    // 弹窗距离鼠标的偏移量（鼠标右下方）
    let offset = 16.0_f64;

    // 通过 Tauri 获取所有显示器信息，找到鼠标所在的显示器
    // 若获取失败则回退到以鼠标为中心的定位
    let (screen_x, screen_y, screen_w, screen_h, scale) = app_handle
        .available_monitors()
        .ok()
        .and_then(|monitors| {
            // 找到包含鼠标坐标的显示器（使用物理像素比较）
            monitors.into_iter().find(|m| {
                let pos = m.position();
                let size = m.size();
                let sf = m.scale_factor();
                // 显示器的物理像素范围
                let mx = pos.x as f64;
                let my = pos.y as f64;
                let mw = size.width as f64;
                let mh = size.height as f64;
                (cursor_pos.x as f64) >= mx
                    && (cursor_pos.x as f64) < mx + mw
                    && (cursor_pos.y as f64) >= my
                    && (cursor_pos.y as f64) < my + mh
            })
        })
        .map(|m| {
            let pos = m.position();
            let size = m.size();
            let sf = m.scale_factor();
            // 返回显示器的逻辑坐标原点、逻辑尺寸、缩放比例
            (
                pos.x as f64 / sf,
                pos.y as f64 / sf,
                size.width as f64 / sf,
                size.height as f64 / sf,
                sf,
            )
        })
        .unwrap_or_else(|| {
            // 回退：以鼠标为参考，假设 1080p 屏幕
            println!("[Collector] Could not detect monitor, using fallback positioning");
            (0.0, 0.0, 1920.0, 1080.0, 1.0)
        });

    // 将鼠标物理坐标转换为逻辑坐标（Tauri position 使用逻辑像素）
    let cursor_lx = cursor_pos.x as f64 / scale;
    let cursor_ly = cursor_pos.y as f64 / scale;

    // 初始位置：鼠标右下方偏移
    let mut pos_x = cursor_lx + offset;
    let mut pos_y = cursor_ly + offset;

    // 边界检测：确保弹窗完整显示在屏幕内，留 8px 安全边距
    let margin = 8.0_f64;
    let right_limit  = screen_x + screen_w - popup_w - margin;
    let bottom_limit = screen_y + screen_h - popup_h - margin;

    // 如果右侧放不下，改为鼠标左侧
    if pos_x > right_limit {
        pos_x = cursor_lx - popup_w - offset;
    }
    // 如果左侧也放不下（极端情况），贴左边界
    if pos_x < screen_x + margin {
        pos_x = screen_x + margin;
    }

    // 如果下方放不下，改为鼠标上方
    if pos_y > bottom_limit {
        pos_y = cursor_ly - popup_h - offset;
    }
    // 如果上方也放不下（极端情况），贴上边界
    if pos_y < screen_y + margin {
        pos_y = screen_y + margin;
    }

    println!("[Collector] Popup position (logical): ({:.0}, {:.0})", pos_x, pos_y);

    let url_str = format!("/index.html?mode=popup&start={}&end={}&duration={}", afk_start, afk_end, duration_secs);
    let url = WebviewUrl::App(url_str.into());

    // 如果弹窗已存在，更新位置并重新聚焦
    if let Some(win) = app_handle.get_webview_window("afk_popup") {
        let _ = win.set_position(tauri::Position::Logical(tauri::LogicalPosition { x: pos_x, y: pos_y }));
        let _ = win.set_focus();
        let _ = win.show();
        let _ = win.emit("return-from-idle", serde_json::json!({
            "start_ts": afk_start,
            "end_ts": afk_end,
            "duration_secs": duration_secs
        }));
    } else {
        // 创建新弹窗，使用逻辑像素定位
        let win_builder = WebviewWindowBuilder::new(app_handle, "afk_popup", url)
            .title("Seedo - AFK Return")
            .inner_size(popup_w, popup_h)
            .position(pos_x, pos_y)
            .decorations(false)
            .transparent(true)
            .always_on_top(true)
            .skip_taskbar(true)
            .resizable(false)
            .visible(false); // [FIX] Start hidden to prevent flash, frontend will show it

        match win_builder.build() {
            Ok(_) => println!("[Collector] Popup window created at ({:.0}, {:.0})", pos_x, pos_y),
            Err(e) => println!("[Collector] Failed to create popup window: {}", e),
        }
    }
}

pub fn start_collector(db: Arc<Mutex<Option<DbManager>>>, app_handle: AppHandle, browser_state: Arc<Mutex<BrowserState>>) {
    thread::spawn(move || {
        let mut buffer = SessionBuffer::new();
        let mut afk_state = AfkState::new();
        let mut last_flush = Local::now().timestamp_millis();

        loop {
            // [NEW] Check pause state
            if IS_PAUSED.load(Ordering::SeqCst) {
                thread::sleep(Duration::from_secs(5));
                continue;
            }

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
                    
                    // [FIX #3] 去除 .exe 后缀，防止产生 "App" vs "App.exe" 重复数据
                    if final_app_name.to_lowercase().ends_with(".exe") {
                        let len = final_app_name.len();
                        final_app_name = final_app_name[..len - 4].to_string();
                    }
                    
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
