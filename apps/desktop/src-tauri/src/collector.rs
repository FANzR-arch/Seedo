/*
[INPUT]  : Windows API, DbManager, AppHandle
[OUTPUT] : Background Activity Collector with AFK Detection
[POS]    : Backend Service (Daemon)
[DECISION]: Run in a separate thread with 1s tick. Buffer events in memory and flush every 10s to minimize DB I/O.
           AFK detection triggers a popup window when user returns after idle threshold.
*/
use crate::db::{DbManager, Event};
use crate::windows_api::{get_foreground_window_info, get_idle_time, get_cursor_position};
use chrono::{Local, TimeZone};
use std::sync::{Arc, Mutex, OnceLock};
use std::sync::atomic::{AtomicBool, Ordering}; // [NEW]
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};
use std::thread;

use std::time::Duration;
use crate::http_server::BrowserState;
use url::Url;

// [NEW] Global pause flag
static IS_PAUSED: AtomicBool = AtomicBool::new(false);

pub fn is_paused() -> bool {
    IS_PAUSED.load(Ordering::SeqCst)
}

pub fn set_paused(paused: bool) {
    IS_PAUSED.store(paused, Ordering::SeqCst);
    println!("[Collector] Tracking paused: {}", paused);
}

// AFK threshold in milliseconds (15 minutes)
const AFK_THRESHOLD_MS: u64 = 15 * 60 * 1000;

/// Max distance between two ticks that still counts as continuous activity.
/// Anything longer (lock screen without foreground window, a stalled thread,
/// sleep...) is NOT credited to the previous window.
const MERGE_GAP_MS: i64 = 10_000;

/// A loop iteration that took longer than this means the machine was asleep /
/// hibernating (the thread was frozen).
const SLEEP_GAP_MS: i64 = 30_000;

/// Upper bound on finished sessions kept in memory if the DB keeps failing
const MAX_PENDING: usize = 500;

/// Local midnight (ms) of the day containing `ts_ms`
fn local_day_start_ms(ts_ms: i64) -> Option<i64> {
    let dt = Local.timestamp_millis_opt(ts_ms).single()?;
    let naive = dt.date_naive().and_hms_opt(0, 0, 0)?;
    Local.from_local_datetime(&naive).earliest().map(|d| d.timestamp_millis())
}

/// "(3) Inbox - Gmail" -> "Inbox - Gmail" (unread counters change often and
/// would otherwise break the window-title / tab-title match)
fn strip_counter_prefix(s: &str) -> &str {
    let t = s.trim_start();
    if t.starts_with('(') {
        if let Some(end) = t.find(") ") {
            let inner = &t[1..end];
            if !inner.is_empty() && inner.chars().all(|c| c.is_ascii_digit() || c == '+') {
                return &t[end + 2..];
            }
        }
    }
    t
}

/// Does the foreground browser window show the tab the extension reported?
fn browser_title_matches(window_title: &str, tab_title: &str) -> bool {
    let tab = strip_counter_prefix(tab_title).trim();
    if tab.is_empty() {
        return false;
    }
    window_title.contains(tab) || strip_counter_prefix(window_title).contains(tab)
}

struct SessionBuffer {
    /// The session currently being extended. Once persisted it carries its DB
    /// row id, and later flushes only extend that row's end_ts.
    current: Option<Event>,
    /// Finished sessions not yet (fully) written.
    pending: Vec<Event>,
}

impl SessionBuffer {
    fn new() -> Self {
        Self {
            current: None,
            pending: Vec::new(),
        }
    }

    /// Split the running session at local midnight so a single row never spans
    /// two days (per-day lists filter on start_ts).
    fn split_at_midnight(&mut self, now_ms: i64) {
        let (curr_start, curr_end) = match self.current.as_ref() {
            Some(curr) => (curr.start_ts, curr.end_ts),
            None => return,
        };
        if now_ms - curr_end > MERGE_GAP_MS {
            return; // not continuous; a fresh session will start anyway
        }
        let (curr_day, now_day) = match (local_day_start_ms(curr_start), local_day_start_ms(now_ms)) {
            (Some(a), Some(b)) => (a, b),
            _ => return,
        };
        if curr_day == now_day {
            return;
        }
        let midnight = now_day;
        if let Some(mut finished) = self.current.take() {
            finished.end_ts = midnight;
            let next = Event {
                id: None,
                source: finished.source.clone(),
                start_ts: midnight,
                end_ts: midnight,
                app_or_domain: finished.app_or_domain.clone(),
                title: finished.title.clone(),
                url: finished.url.clone(),
                path: finished.path.clone(),
                page_type: finished.page_type.clone(),
                is_redacted: finished.is_redacted,
            };
            self.pending.push(finished);
            self.current = Some(next);
        }
    }

    /// Returns true when enough finished sessions piled up to warrant a write.
    fn process(&mut self, app_name: String, title: String, path: Option<String>, url: Option<String>, page_type: Option<String>, now_ms: i64) -> bool {
        self.split_at_midnight(now_ms);

        let continuous = self
            .current
            .as_ref()
            .map_or(false, |curr| now_ms - curr.end_ts <= MERGE_GAP_MS);
        let same_window = self.current.as_ref().map_or(false, |curr| {
            curr.app_or_domain == app_name && curr.title == title && curr.url == url
        });

        if same_window && continuous {
            // Extend current session
            if let Some(ref mut curr) = self.current {
                curr.end_ts = now_ms;
            }
            return false;
        }

        // [FIX] The switch happened somewhere between the previous tick and now.
        // Start the new session where the previous one ended so the ~1s between
        // ticks isn't lost on every window switch. After a gap, start at now.
        let start_ts = match self.current.as_ref() {
            Some(curr) if continuous => curr.end_ts,
            _ => now_ms,
        };

        if let Some(curr) = self.current.take() {
            self.pending.push(curr);
        }

        self.current = Some(Event {
            id: None,
            source: "desktop".to_string(),
            start_ts,
            end_ts: now_ms,
            app_or_domain: app_name,
            title,
            url, // [UPDATED]
            path,
            page_type, // [NEW]
            is_redacted: false,
        });

        self.pending.len() >= 10
    }

    /// Write pending sessions and the running one. The running session stays
    /// in memory (with its row id) and keeps being extended, so a time-based
    /// flush no longer drops the second between chunks nor creates a new row
    /// every 10 seconds.
    fn persist(&mut self, manager: &DbManager) {
        let had_current = self.current.is_some();
        let mut batch = std::mem::take(&mut self.pending);
        if let Some(curr) = self.current.take() {
            batch.push(curr);
        }
        if batch.is_empty() {
            return;
        }

        match manager.upsert_collector_events(&batch) {
            Ok(ids) => {
                for (evt, id) in batch.iter_mut().zip(ids) {
                    evt.id = Some(id);
                }
                if had_current {
                    self.current = batch.pop();
                }
            }
            Err(e) => {
                log::error!("[Collector] Failed to write events: {}", e);
                eprintln!("[Collector] Failed to write events: {}", e);
                if had_current {
                    self.current = batch.pop();
                }
                // Keep finished sessions for the next attempt (bounded)
                if batch.len() > MAX_PENDING {
                    let overflow = batch.len() - MAX_PENDING;
                    batch.drain(0..overflow);
                }
                self.pending = batch;
            }
        }
    }

    /// Persist everything, then forget the running session so nothing after
    /// this point is credited to it.
    fn close(&mut self, manager: Option<&DbManager>) {
        match manager {
            Some(manager) => {
                self.persist(manager);
                self.current = None;
            }
            None => {
                // DB unavailable: keep the finished session for a later write
                if let Some(curr) = self.current.take() {
                    self.pending.push(curr);
                }
            }
        }
    }
}

static BUFFER: OnceLock<Mutex<SessionBuffer>> = OnceLock::new();

fn buffer() -> &'static Mutex<SessionBuffer> {
    BUFFER.get_or_init(|| Mutex::new(SessionBuffer::new()))
}

/// Flush the in-memory buffer to the DB (used on app exit).
/// Lock order is always buffer -> db (same as the collector thread).
pub fn flush_now(db: &Arc<Mutex<Option<DbManager>>>) {
    let mut buf = buffer().lock().unwrap_or_else(|e| e.into_inner());
    let db_guard = db.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(manager) = db_guard.as_ref() {
        buf.persist(manager);
    }
}

/// AFK 状态变化
enum AfkTransition {
    None,
    /// 刚进入 AFK，参数为实际开始空闲的时间（毫秒）
    Entered(i64),
    /// 从 AFK 返回，参数为 (开始, 结束)
    Returned(i64, i64),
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
    fn process(&mut self, idle_ms: u64, now_ms: i64) -> AfkTransition {
        if idle_ms >= AFK_THRESHOLD_MS {
            // 进入或保持 AFK 状态
            if !self.is_afk {
                self.is_afk = true;
                // AFK 开始时间 = 当前时间 - idle 时长
                self.afk_start_ts = now_ms - (idle_ms as i64);
                println!("[Collector] User went AFK at {}", self.afk_start_ts);
                return AfkTransition::Entered(self.afk_start_ts);
            }
            AfkTransition::None
        } else if self.is_afk {
            // 用户刚从 AFK 返回！
            self.is_afk = false;
            let afk_start = self.afk_start_ts;
            let afk_end = now_ms;
            println!("[Collector] User returned from AFK. Duration: {}s", (afk_end - afk_start) / 1000);
            AfkTransition::Returned(afk_start, afk_end)
        } else {
            AfkTransition::None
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
        // Target only the popup window: a plain emit() broadcasts to every
        // webview and would also open the in-app popup in the main window.
        let _ = app_handle.emit_to("afk_popup", "return-from-idle", serde_json::json!({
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
        let mut afk_state = AfkState::new();
        let mut last_flush = Local::now().timestamp_millis();
        let mut last_loop: Option<i64> = None;
        let mut was_paused = false;

        // Persist + forget the running session (pause / AFK / sleep).
        // Optionally trim desktop rows recorded after `trim_after`.
        let close_session = |trim_after: Option<i64>| {
            let mut buf = buffer().lock().unwrap_or_else(|e| e.into_inner());
            let db_guard = db.lock().unwrap_or_else(|e| e.into_inner());
            let manager = db_guard.as_ref();
            buf.close(manager);
            if let (Some(cutoff), Some(manager)) = (trim_after, manager) {
                if let Err(e) = manager.trim_desktop_events_after(cutoff) {
                    log::error!("[Collector] Failed to trim AFK tail: {}", e);
                }
            }
        };

        loop {
            // [NEW] Check pause state
            if IS_PAUSED.load(Ordering::SeqCst) {
                if !was_paused {
                    // [FIX] Close the running session so the paused period is not
                    // merged into it (and credited) on resume.
                    was_paused = true;
                    close_session(None);
                }
                last_loop = None;
                thread::sleep(Duration::from_secs(5));
                continue;
            }
            was_paused = false;

            thread::sleep(Duration::from_millis(1000));

            let now = Local::now().timestamp_millis();
            let loop_gap = last_loop.map_or(0, |prev| now - prev);
            last_loop = Some(now);

            // AFK Detection
            let idle_ms = get_idle_time();
            let transition = afk_state.process(idle_ms, now);
            let returned_now = matches!(transition, AfkTransition::Returned(..));
            match transition {
                AfkTransition::Entered(afk_start) => {
                    // [FIX] The foreground window kept being extended during the
                    // whole idle threshold. Give that idle tail back.
                    close_session(Some(afk_start));
                }
                AfkTransition::Returned(afk_start, afk_end) => {
                    // 用户从 AFK 返回 -> 创建桌面右下角弹窗
                    show_return_popup(&app_handle, afk_start, afk_end);
                }
                AfkTransition::None => {}
            }

            // [FIX] Sleep / hibernate: the thread was frozen. If the user woke the
            // PC with a key press, idle time is ~0 and no AFK fires, so handle the
            // gap here: never credit it to the last window, and offer the AFK
            // popup when it is at least as long as the AFK threshold.
            if loop_gap > SLEEP_GAP_MS && !afk_state.is_afk && !returned_now {
                let gap_start = now - loop_gap;
                println!("[Collector] Detected suspend gap of {}s", loop_gap / 1000);
                close_session(None);
                if loop_gap >= AFK_THRESHOLD_MS as i64 {
                    show_return_popup(&app_handle, gap_start, now);
                }
            }

            // 只在非 AFK 状态下记录活动
            if !afk_state.is_afk {
                // Get foreground window
                if let Some((app_name, title, path)) = get_foreground_window_info() {

                    // [NEW] Browser Extension Integration (title matching required)
                    let mut url = None;
                    let mut page_type = None;
                    let app_lower = app_name.to_lowercase();
                    if app_lower == "chrome.exe" || app_lower == "msedge.exe" || app_lower == "brave.exe" {
                        if let Ok(state) = browser_state.lock() {
                            // [FIX] Always require the window title to show the reported
                            // tab. Freshness alone isn't enough: another browser, an
                            // unfocused window or an incognito window would otherwise
                            // inherit the last reported URL. Stale data is still used
                            // while the title matches (long video sessions).
                            let has_state = !state.url.is_empty() && state.last_update > 0;
                            if has_state && browser_title_matches(&title, &state.title) {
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

                    let mut buf = buffer().lock().unwrap_or_else(|e| e.into_inner());
                    if buf.process(final_app_name, title, final_path, url, page_type, now) {
                        let db_guard = db.lock().unwrap_or_else(|e| e.into_inner());
                        if let Some(manager) = db_guard.as_ref() {
                            buf.persist(manager);
                        }
                    }
                }
            }

            // Time-based flush (every 10s)
            if now - last_flush > 10000 {
                let mut buf = buffer().lock().unwrap_or_else(|e| e.into_inner());
                let db_guard = db.lock().unwrap_or_else(|e| e.into_inner());
                if let Some(manager) = db_guard.as_ref() {
                    buf.persist(manager);
                }
                last_flush = now;
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn local_ts(year: i32, month: u32, day: u32, hour: u32, minute: u32, sec: u32) -> i64 {
        Local
            .with_ymd_and_hms(year, month, day, hour, minute, sec)
            .single()
            .unwrap()
            .timestamp_millis()
    }

    fn tick(buf: &mut SessionBuffer, app: &str, now: i64) {
        buf.process(app.to_string(), format!("{} window", app), None, None, None, now);
    }

    #[test]
    fn window_switch_does_not_lose_the_tick_gap() {
        let mut buf = SessionBuffer::new();
        let t0 = local_ts(2026, 3, 2, 10, 0, 0);
        for i in 0..5 {
            tick(&mut buf, "Code", t0 + i * 1000);
        }
        tick(&mut buf, "chrome", t0 + 5000);
        assert_eq!(buf.pending.len(), 1);
        assert_eq!(buf.pending[0].end_ts, t0 + 4000);
        // New session starts where the previous one ended
        assert_eq!(buf.current.as_ref().unwrap().start_ts, t0 + 4000);
    }

    #[test]
    fn long_gap_is_not_credited_to_previous_window() {
        let mut buf = SessionBuffer::new();
        let t0 = local_ts(2026, 3, 2, 10, 0, 0);
        tick(&mut buf, "Code", t0);
        tick(&mut buf, "Code", t0 + 1000);
        // e.g. the machine slept for an hour, same window on wake
        let wake = t0 + 3600 * 1000;
        tick(&mut buf, "Code", wake);
        assert_eq!(buf.pending.len(), 1);
        assert_eq!(buf.pending[0].end_ts, t0 + 1000);
        let curr = buf.current.as_ref().unwrap();
        assert_eq!(curr.start_ts, wake);
    }

    #[test]
    fn sessions_are_split_at_local_midnight() {
        let mut buf = SessionBuffer::new();
        let before = local_ts(2026, 3, 2, 23, 59, 58);
        let midnight = local_ts(2026, 3, 3, 0, 0, 0);
        tick(&mut buf, "Code", before);
        tick(&mut buf, "Code", before + 1000);
        tick(&mut buf, "Code", before + 3000);
        assert_eq!(buf.pending.len(), 1);
        assert_eq!(buf.pending[0].end_ts, midnight);
        let curr = buf.current.as_ref().unwrap();
        assert_eq!(curr.start_ts, midnight);
        assert_eq!(curr.end_ts, before + 3000);
    }

    #[test]
    fn browser_titles_match_with_unread_counters() {
        assert!(browser_title_matches("(3) Inbox - Gmail - Google Chrome", "(4) Inbox - Gmail"));
        assert!(browser_title_matches("GitHub - Microsoft Edge", "GitHub"));
        assert!(!browser_title_matches("YouTube - Google Chrome", "GitHub"));
        assert!(!browser_title_matches("Anything", ""));
    }
}
