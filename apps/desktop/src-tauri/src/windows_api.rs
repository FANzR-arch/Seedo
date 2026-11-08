/*
[INPUT]  ：windows crate (Win32 API)
[OUTPUT] ：Foreground Window Information, System Idle Time
[POS]    ：OS Integration Layer
[DECISION]：Use Unsafe Rust to interact with Win32 FFI. Return Option<string> to handle cases where window info is unavailable safely.
*/
#[cfg(windows)]
use windows::{
    core::PWSTR,
    Win32::{
        Foundation::{CloseHandle, MAX_PATH, POINT},
        System::Threading::{GetCurrentProcessId, OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION},
        UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowTextW, GetWindowThreadProcessId, GetCursorPos},
        UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO},
        System::SystemInformation::GetTickCount,
    },
};

#[derive(serde::Serialize, Clone, Copy, Debug)]
pub struct CursorPosition {
    pub x: i32,
    pub y: i32,
}

#[cfg(windows)]
pub fn get_foreground_window_info() -> Option<(String, String, Option<String>)> {
    unsafe {
        let hwnd = GetForegroundWindow();
        if hwnd.0.is_null() {
            return None;
        }

        // Get window title
        let mut title_buffer = [0u16; 512];
        let len = GetWindowTextW(hwnd, &mut title_buffer);
        let title = if len > 0 {
            String::from_utf16_lossy(&title_buffer[..len as usize])
        } else {
            String::from("(No Title)")
        };

        // Get process name and path
        let mut process_id = 0u32;
        GetWindowThreadProcessId(hwnd, Some(&mut process_id));
        
        if process_id == GetCurrentProcessId() {
            return None; // Ignore self
        }

        let (process_name, full_path) = get_process_info(process_id).unwrap_or_else(|| ("Unknown".to_string(), None));

        Some((process_name, title, full_path))
    }
}

#[cfg(windows)]
pub fn get_cursor_position() -> Option<CursorPosition> {
    unsafe {
        let mut point = POINT { x: 0, y: 0 };
        if GetCursorPos(&mut point).is_ok() {
             Some(CursorPosition { x: point.x, y: point.y })
        } else {
            None
        }
    }
}

#[cfg(windows)]
fn get_process_info(process_id: u32) -> Option<(String, Option<String>)> {
    unsafe {
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process_id).ok()?;
        // [FIX] HANDLE has no Drop in windows 0.58: close it explicitly, otherwise
        // the collector leaks one process handle per second.
        let _close_guard = scopeguard::guard(handle, |h| {
            let _ = CloseHandle(h);
        });

        let mut path_buffer = vec![0u16; MAX_PATH as usize];
        let mut size = path_buffer.len() as u32;
        
        let result = QueryFullProcessImageNameW(
            handle,
            windows::Win32::System::Threading::PROCESS_NAME_WIN32,
            PWSTR(path_buffer.as_mut_ptr()),
            &mut size,
        );
        
        if result.is_ok() && size > 0 {
            let path = String::from_utf16_lossy(&path_buffer[..size as usize]);
            // Extract filename from path
            if let Some(filename) = path.rsplit('\\').next() {
                return Some((filename.to_string(), Some(path)));
            }
        }
        None
    }
}

#[cfg(not(windows))]
pub fn get_foreground_window_info() -> Option<(String, String, Option<String>)> {
    // [FIX #9] 签名与 Windows 版本对齐（3 元组：app_name, title, path）
    None
}

/// 获取系统空闲时间（自上次键鼠操作起的毫秒数）
/// Returns milliseconds since last user input (keyboard/mouse).
#[cfg(windows)]
pub fn get_idle_time() -> u64 {
    unsafe {
        let mut last_input_info = LASTINPUTINFO {
            cbSize: std::mem::size_of::<LASTINPUTINFO>() as u32,
            dwTime: 0,
        };
        
        if GetLastInputInfo(&mut last_input_info).as_bool() {
            let current_tick = GetTickCount();
            // Handle potential tick count wrap-around (after ~49 days)
            let idle_ms = if current_tick >= last_input_info.dwTime {
                current_tick - last_input_info.dwTime
            } else {
                // Wrapped around
                (u32::MAX - last_input_info.dwTime) + current_tick + 1
            };
            return idle_ms as u64;
        }
        0
    }
}

#[cfg(not(windows))]
pub fn get_idle_time() -> u64 {
    // Placeholder for non-Windows systems
    0
}

#[cfg(not(windows))]
pub fn get_cursor_position() -> Option<CursorPosition> {
    None
}
