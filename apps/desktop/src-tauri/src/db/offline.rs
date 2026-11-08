/*
[INPUT]  ：DbManager, OfflineTag 结构体
[OUTPUT] ：离线活动记录与标签管理 CRUD
[POS]    ：db 模块 — 离线活动管理
[DECISION]：离线活动存储在 events 表中，source 标识为 'offline'。
            标签 ID 使用 timestamp 基于的字符串生成。
*/
use super::*;

impl DbManager {
    /// 获取所有离线活动标签
    pub fn get_offline_tags(&self) -> Result<Vec<OfflineTag>> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare("SELECT id, label, emoji, color, is_builtin FROM offline_tags ORDER BY created_at")?;
        
        let iter = stmt.query_map([], |row| {
             Ok(OfflineTag {
                 id: row.get(0)?,
                 label: row.get(1)?,
                 emoji: row.get(2)?,
                 color: row.get(3)?,
                 is_builtin: row.get::<_, i32>(4)? != 0,
             })
        })?;
        
        let tags: Vec<OfflineTag> = iter.filter_map(|r| r.ok()).collect();
        Ok(tags)
    }

    /// 添加自定义离线活动标签
    pub fn add_offline_tag(&self, label: String, emoji: String, color: String) -> Result<()> {
        let conn = self.connect()?;
        let id = format!("custom_{}", chrono::Local::now().timestamp_millis());
        
        conn.execute(
            "INSERT INTO offline_tags (id, label, emoji, color, is_builtin) VALUES (?1, ?2, ?3, ?4, 0)",
            params![id, label, emoji, color]
        )?;
        Ok(())
    }

    /// 更新离线活动标签（名称 / emoji / 颜色），内置标签也允许修改外观
    pub fn update_offline_tag(&self, id: String, label: String, emoji: String, color: String) -> Result<()> {
        let conn = self.connect()?;
        let changed = conn.execute(
            "UPDATE offline_tags SET label = ?2, emoji = ?3, color = ?4 WHERE id = ?1",
            params![id, label, emoji, color],
        )?;
        if changed == 0 {
            return Err(rusqlite::Error::QueryReturnedNoRows);
        }
        Ok(())
    }

    /// 删除自定义离线活动标签
    pub fn delete_offline_tag(&self, id: String) -> Result<()> {
        let conn = self.connect()?;
        conn.execute("DELETE FROM offline_tags WHERE id = ?1 AND is_builtin = 0", params![id])?;
        Ok(())
    }
    
    /// 更新某条离线活动的标签
    pub fn update_offline_event_tag(&self, event_id: i64, new_tag_id: String) -> Result<()> {
        let conn = self.connect()?;
        let tag_label: String = conn.query_row(
            "SELECT label FROM offline_tags WHERE id = ?1", 
            params![new_tag_id], 
            |row| row.get(0)
        ).unwrap_or(new_tag_id.clone());

        conn.execute(
            "UPDATE events SET app_or_domain = ?1, title = ?2 WHERE id = ?3 AND source = 'offline'",
            params![new_tag_id, format!("Offline: {}", tag_label), event_id]
        )?;
        Ok(())
    }

    /// 获取指定日期的离线活动列表
    pub fn get_offline_activities(&self, date_str: &str) -> Result<Vec<serde_json::Value>> {
        let date = chrono::NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
            .unwrap_or_else(|_| Local::now().date_naive());
        let start_ts = local_midnight_ms(date);
        let next_day = local_midnight_ms(date.succ_opt().unwrap_or(date));

        let conn = self.connect()?;
        let mut stmt = conn.prepare(
            "SELECT e.id, e.start_ts, e.end_ts, (e.end_ts - e.start_ts)/1000 as duration, 
                    e.app_or_domain, 
                    COALESCE(t.label, e.app_or_domain) as label,
                    COALESCE(t.emoji, '⏸️') as emoji,
                    COALESCE(t.color, '#9CA3AF') as color
             FROM events e
             LEFT JOIN offline_tags t ON e.app_or_domain = t.id
             WHERE e.source = 'offline' AND e.end_ts > ?1 AND e.start_ts < ?2
             ORDER BY e.start_ts DESC"
        )?;

        let iter = stmt.query_map([start_ts, next_day], |row| {
             let raw_start: i64 = row.get(1)?;
             let raw_end: i64 = row.get(2)?;
             // Part of the record inside this day, so a 23:30–00:30 entry shows
             // 30 min on each day while keeping the raw times for editing.
             let clipped_duration = ((raw_end.min(next_day) - raw_start.max(start_ts)) / 1000).max(0);
             let crosses_day = raw_start < start_ts || raw_end > next_day;
             Ok(serde_json::json!({
                 "id": row.get::<_, i64>(0)?,
                 "start_ts": raw_start,
                 "end_ts": raw_end,
                 "duration": row.get::<_, i64>(3)?,
                 "clipped_duration": clipped_duration,
                 "crosses_day": crosses_day,
                 "starts_before_day": raw_start < start_ts,
                 "ends_after_day": raw_end > next_day,
                 "tag_id": row.get::<_, String>(4)?,
                 "label": row.get::<_, String>(5)?,
                 "emoji": row.get::<_, String>(6)?,
                 "color": row.get::<_, String>(7)?
             }))
        })?;

        let list: Vec<serde_json::Value> = iter.filter_map(|r| r.ok()).collect();
        Ok(list)
    }

    /// 提交一条离线活动记录
    pub fn submit_offline_activity(&self, start_ts: i64, duration_secs: i64, label: String) -> Result<()> {
        let conn = self.connect()?;
        let end_ts = start_ts + duration_secs * 1000;
        
        conn.execute(
             "INSERT INTO events (source, start_ts, end_ts, app_or_domain, title, url, path, is_redacted)
              VALUES ('offline', ?1, ?2, ?3, ?4, NULL, NULL, 0)",
             params![start_ts, end_ts, label, format!("Offline: {}", label)]
        )?;
        Ok(())
    }

    /// 清空所有离线活动（调试使用）
    pub fn clear_offline_activities(&self) -> Result<()> {
        let conn = self.connect()?;
        conn.execute("DELETE FROM events WHERE source = 'offline'", [])?;
        Ok(())
    }

    /// 删除单条离线活动
    pub fn delete_offline_activity(&self, id: i64) -> Result<()> {
        let conn = self.connect()?;
        // Only offline rows: a wrong id must never delete tracked desktop events
        conn.execute("DELETE FROM events WHERE id = ?1 AND source = 'offline'", params![id])?;
        Ok(())
    }

    /// 更新离线活动（起始时间、时长、标签）
    pub fn update_offline_activity(&self, id: i64, tag_id: String, start_ts: i64, duration_secs: i64) -> Result<()> {
        let conn = self.connect()?;
        let end_ts = start_ts + duration_secs * 1000;
        let title = format!("Offline: {}", tag_id);
        conn.execute(
            "UPDATE events SET app_or_domain = ?1, title = ?2, start_ts = ?3, end_ts = ?4 WHERE id = ?5 AND source = 'offline'",
            params![tag_id, title, start_ts, end_ts, id]
        )?;
        Ok(())
    }

    /// 调试专用：插入一些伪造的离线数据
    pub fn debug_insert_fake_data(&self) -> Result<()> {
        let now = chrono::Local::now();
        let today = now.date_naive().and_hms_opt(0, 0, 0).unwrap();
        let start_of_day = today.and_local_timezone(chrono::Local).unwrap().timestamp_millis();
        
        let t1 = start_of_day + 15 * 3600 * 1000;
        self.submit_offline_activity(t1, 90 * 60, "rest".to_string())?;

        let t2 = start_of_day + 10 * 3600 * 1000;
        self.submit_offline_activity(t2, 15 * 60, "phone".to_string())?;

        let t3 = start_of_day + 12 * 3600 * 1000;
        self.submit_offline_activity(t3, 30 * 60, "food".to_string())?;
        
        let t4 = start_of_day + 14 * 3600 * 1000;
        self.submit_offline_activity(t4, 20 * 60, "thinking".to_string())?;

        Ok(()) 
    }
}
