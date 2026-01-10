use crate::db::{DbManager, Event};
use crate::windows_api::get_foreground_window_info;
use chrono::Local;
use std::sync::{Arc, Mutex};
/*
[INPUT]  ：Windows API, DbManager
[OUTPUT] ：Background Activity Collector
[POS]    ：Backend Service (Daemon)
[DECISION]：Run in a separate thread with 1s tick. Buffer events in memory and flush every 10s to minimize DB I/O.
*/
use std::thread;
use std::time::Duration;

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

    fn process(&mut self, app_name: String, title: String, now_ms: i64) -> Option<Vec<Event>> {
        let should_merge = self.current.as_ref().map_or(false, |curr| {
            curr.app_or_domain == app_name && curr.title == title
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
                url: None,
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

pub fn start_collector(db: Arc<Mutex<Option<DbManager>>>) {
    thread::spawn(move || {
        let mut buffer = SessionBuffer::new();
        let mut last_flush = Local::now().timestamp_millis();

        loop {
            thread::sleep(Duration::from_millis(1000));

            let now = Local::now().timestamp_millis();

            // Get foreground window
            if let Some((app_name, title)) = get_foreground_window_info() {
                if let Some(events) = buffer.process(app_name, title, now) {
                    // Flush to DB
                    if let Ok(db_guard) = db.lock() {
                        if let Some(manager) = db_guard.as_ref() {
                            let _ = manager.insert_events_batch(&events);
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
