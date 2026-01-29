/*
[INPUT]  : Windows API (User32, UIAutomation)
[OUTPUT] : Current Activity State
[POS]    : Core Logic Layer
[DECISION]: 使用 Windows-rs crate 访问原生 API。Web 追踪使用 UIAutomation 遍历元素树。
*/
use windows::{
    core::*,
    Win32::Foundation::*,
    Win32::System::Threading::*,
    Win32::UI::WindowsAndMessaging::*,

    Win32::System::Com::*,
};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use crate::db::Database;
use crate::browser;
use crate::http_server::BrowserState; // [NEW]

// [NEW] Blacklist Configuration
const BLACKLIST: &[&str] = &["bank", "password", "porn", "wallet", "secret"];

pub struct Monitor {
    db: Arc<Mutex<Database>>,
    browser_state: Arc<Mutex<BrowserState>>,
}

impl Monitor {
    pub fn new(db: Arc<Mutex<Database>>, browser_state: Arc<Mutex<BrowserState>>) -> Self {
        Monitor { db, browser_state }
    }

    pub fn start(&self) {
        let db = self.db.clone();
        let browser_state = self.browser_state.clone();
        
        thread::spawn(move || {
            // Initialize COM for UIAutomation (Must be in the thread)
            unsafe { CoInitializeEx(None, COINIT_MULTITHREADED).ok() };
            log::info!("[Monitor] Thread started successfully");

            let mut last_process = String::new();
            let mut last_title = String::new();
            let mut last_url = None;
            let mut last_page_type = None;  // NEW: Track page type
            let mut start_time = current_unix_time();
            
            log::info!("[Monitor] Entering monitoring loop");
            let mut iteration = 0;

            loop {
                thread::sleep(Duration::from_secs(1));
                iteration += 1;
                
                if iteration % 10 == 0 {
                    log::info!("[Monitor] Heartbeat: iteration {}", iteration);
                }

                let (process, title, mut url, full_path) = get_foreground_info();

                // [NEW] Browser Extension Integration (Enhanced)
                if process == "chrome.exe" || process == "msedge.exe" {
                    if let Ok(state) = browser_state.lock() {
                        let now = current_unix_time();
                        
                        // Strategy: Use title matching for long-term URL persistence
                        if now - state.last_update < 10 { 
                            // Fresh data (< 10 seconds): Use directly
                            url = Some(state.url.clone());
                            last_page_type = if !state.page_type.is_empty() {
                                Some(state.page_type.clone())
                            } else {
                                None
                            };
                        } else if !state.title.is_empty() && title.contains(&state.title) {
                            // Stale data but title still matches: User likely on same page (watching video)
                            url = Some(state.url.clone());
                            last_page_type = if !state.page_type.is_empty() {
                                Some(state.page_type.clone())
                            } else {
                                None
                            };
                        }
                        // Otherwise: URL stays None (fallback to window title only)
                    }
                }
                let now = current_unix_time();

                // Check if activity changed
                if process != last_process || title != last_title || url != last_url {
                     // Save previous activity (if valid)
                    if !last_process.is_empty() {
                         let _ = db.lock().unwrap().insert_activity(
                            &last_process,
                            &last_title,
                            last_url.as_deref(),
                            last_page_type.as_deref(),  // NEW: Pass page type
                            start_time,
                            now 
                        );
                    }
                    
                    // Upsert App Path on process change
                    if (process != last_process) && full_path.is_some() {
                         if let Some(ref path) = full_path {
                            let _ = db.lock().unwrap().upsert_app_path(&process, path);
                        }
                    }

                    // Update state
                    last_process = process;
                    last_title = title;
                    last_url = url;
                    start_time = now;
                }
            }
        });
    }
}

fn current_unix_time() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs() as i64
}

fn get_foreground_info() -> (String, String, Option<String>, Option<String>) {
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.0 == 0 {
            return ("Unknown".to_string(), "Unknown".to_string(), None, None);
        }

        // 1. Get Window Title
        let mut title_buf = [0u16; 512];
        let len = GetWindowTextW(hwnd, &mut title_buf);
        let mut title = String::from_utf16_lossy(&title_buf[..len as usize]);

        // 2. Get Process Name
        let mut process_id = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut process_id));
        let process_handle = OpenProcess(PROCESS_QUERY_INFORMATION | PROCESS_VM_READ, false, process_id);
        
        
        let mut process_name = "Unknown".to_string();
        let mut full_path = None;

        if let Ok(handle) = process_handle {
            let mut path_buf = vec![0u16; 1024];
            let mut size = path_buf.len() as u32;
            
            let result = QueryFullProcessImageNameW(
                handle, 
                PROCESS_NAME_WIN32, 
                PWSTR(path_buf.as_mut_ptr()), 
                &mut size
            );
            
            if result.is_ok() {
                let path_str = String::from_utf16_lossy(&path_buf[..size as usize]);
                full_path = Some(path_str.clone());
                
                // Extract just the filename (e.g., "chrome.exe" from "C:\Program Files\Google\Chrome\chrome.exe")
                if let Some(filename) = path_str.split('\\').last() {
                    process_name = filename.to_string();
                }
            }
            let _ = CloseHandle(handle);
        }


        // 3. Web Tracking (Precision)
        let mut url = None;
        if title.contains("Google Chrome") || title.contains("Edge") {
             url = browser::get_url(hwnd);
        }

        // 4. Privacy Shield (Blacklist)
        let mut sensitive = false;
        
        // Check Title
        for &keyword in BLACKLIST {
            if title.to_lowercase().contains(keyword) {
                sensitive = true;
                break;
            }
        }
        
        // Check URL
        if !sensitive {
            if let Some(ref u) = url {
                for &keyword in BLACKLIST {
                    if u.to_lowercase().contains(keyword) {
                        sensitive = true;
                        break;
                    }
                }
            }
        }

        if sensitive {
            title = "Restricted Content".to_string();
            url = None; // Hide URL completely
        }

        (process_name, title, url, full_path)
    }
}
