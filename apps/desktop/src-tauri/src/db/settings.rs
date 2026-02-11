/*
[INPUT]  ：DbManager, Settings key-value
[OUTPUT] ：通用配置的读写 (Settings Table)
[POS]    ：db 模块 — 通用设置持久化
[DECISION]：Settings 表使用 key 作为主键，value 存储为字符串。
            主要用于存储非分类性质的全局开关（如迁移状态、AI 偏好等）。
*/
use super::*;

impl DbManager {
    /// 读取设置项
    pub fn get_settings(&self, key: &str) -> Result<Option<String>> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare("SELECT value FROM settings WHERE key = ?1")?;
        let mut rows = stmt.query(params![key])?;
        if let Some(row) = rows.next()? {
            Ok(Some(row.get(0)?))
        } else {
            Ok(None)
        }
    }

    /// 保存/更新设置项
    pub fn save_settings(&self, key: String, value: String) -> Result<()> {
        let conn = self.connect()?;
        conn.execute(
            "INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, cast(strftime('%s','now') as int))
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
            params![key, value],
        )?;
        Ok(())
    }
}
