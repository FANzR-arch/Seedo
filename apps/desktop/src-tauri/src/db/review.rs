/*
[INPUT]  ：DbManager, DailyPlan, DailySummary
[OUTPUT] ：每日计划、AI 总结、月度复盘数据汇总
[POS]    ：db 模块 — 心理复盘与历史回顾层
[DECISION]：复盘数据以日期字符串 "YYYY-MM-DD" 作为主键，方便日历定位。
            使用 HashSet 优化月度状态查询（Activity/Plan/Summary 的并集）。
*/
use super::*;
use std::collections::{HashSet, HashMap};

impl DbManager {
    /// 保存每日意向计划
    pub fn save_daily_plan(&self, date: String, content: String) -> Result<DailyPlan> {
        let conn = self.connect()?;
        let id = uuid::Uuid::new_v4().to_string();
        
        conn.execute(
            "INSERT INTO daily_plans (id, date, content, status) 
             VALUES (?1, ?2, ?3, 'active')
             ON CONFLICT(date) DO UPDATE SET 
                content=excluded.content,
                updated_at=CURRENT_TIMESTAMP",
            params![id, date, content],
        )?;
        
        self.get_daily_plan(&date).map(|opt| opt.expect("Plan should exist"))
    }

    /// 获取每日意向计划
    pub fn get_daily_plan(&self, date: &str) -> Result<Option<DailyPlan>> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare("SELECT id, date, content, status, created_at FROM daily_plans WHERE date = ?1")?;
        
        let mut rows = stmt.query_map([date], |row| {
            Ok(DailyPlan {
                id: row.get(0)?,
                date: row.get(1)?,
                content: row.get(2)?,
                status: row.get(3)?,
                created_at: row.get(4)?,
            })
        })?;
        
        if let Some(row) = rows.next() {
            Ok(Some(row?))
        } else {
            Ok(None)
        }
    }

    /// 保存 AI 每日总结复盘
    pub fn save_daily_summary(&self, date: String, content: String, score: i32, keywords: String) -> Result<DailySummary> {
        let conn = self.connect()?;
        
        conn.execute(
            "INSERT INTO daily_summaries (date, content, score, keywords) 
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(date) DO UPDATE SET 
                content=excluded.content,
                score=excluded.score,
                keywords=excluded.keywords,
                created_at=(cast(strftime('%s','now') as int))",
            params![date, content, score, keywords],
        )?;

        self.get_daily_summary(&date).map(|opt| opt.expect("Summary should exist"))
    }
    
    /// 获取 AI 每日总结复盘
    pub fn get_daily_summary(&self, date: &str) -> Result<Option<DailySummary>> {
        let conn = self.connect()?;
        let mut stmt = conn.prepare("SELECT id, date, content, score, keywords, created_at FROM daily_summaries WHERE date = ?1")?;
        
        let mut rows = stmt.query_map([date], |row| {
             Ok(DailySummary {
                id: row.get(0)?,
                date: row.get(1)?,
                content: row.get(2)?,
                score: row.get(3)?,
                keywords: row.get(4)?,
                created_at: row.get(5)?,
             })
        })?;
        
        if let Some(row) = rows.next() {
            Ok(Some(row?))
        } else {
            Ok(None)
        }
    }

    /// 获取日的复合复盘数据（计划 + 总结）
    pub fn get_daily_review_composite(&self, date: &str) -> Result<serde_json::Value> {
        let plan = self.get_daily_plan(date)?;
        let summary = self.get_daily_summary(date)?;
        
        Ok(serde_json::json!({
            "date": date,
            "plan": plan,
            "summary": summary
        }))
    }

    /// 获取指定月份的打卡/复盘统计数据（历史复盘日历使用）
    pub fn get_monthly_review_stats(&self, year: i32, month: i32) -> Result<Vec<serde_json::Value>> {
        let start_date = chrono::NaiveDate::from_ymd_opt(year, month as u32, 1).unwrap();
        let next_month = if month == 12 {
            chrono::NaiveDate::from_ymd_opt(year + 1, 1, 1).unwrap()
        } else {
             chrono::NaiveDate::from_ymd_opt(year, (month + 1) as u32, 1).unwrap()
        };
        
        let start_ts = start_date.and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();
        let end_ts = next_month.and_hms_opt(0, 0, 0).unwrap().and_local_timezone(Local).unwrap().timestamp_millis();

        let conn = self.connect()?;

        // 1. 获取有活动数据的日期
        let mut stmt_events = conn.prepare(
            "SELECT DISTINCT strftime('%Y-%m-%d', datetime(start_ts/1000, 'unixepoch', 'localtime')) as day 
             FROM events 
             WHERE start_ts >= ?1 AND start_ts < ?2"
        )?;
        let activity_days: HashSet<String> = stmt_events.query_map([start_ts, end_ts], |row| row.get(0))?
            .filter_map(|r| r.ok())
            .collect();

        // 2. 获取有 AI 总结的日期及其分数
        let start_str = start_date.format("%Y-%m-%d").to_string();
        let end_str = next_month.format("%Y-%m-%d").to_string();
        
        let mut stmt_summaries = conn.prepare(
            "SELECT date, score FROM daily_summaries WHERE date >= ?1 AND date < ?2"
        )?;
        let summary_map: HashMap<String, i32> = stmt_summaries.query_map([start_str, end_str], |row| {
             Ok((row.get::<_, String>(0)?, row.get::<_, i32>(1)?))
        })?
        .filter_map(|r| r.ok())
        .collect();

        // 3. 获取有计划的日期
        let mut stmt_plans = conn.prepare(
            "SELECT date FROM daily_plans WHERE date >= ?1 AND date < ?2"
        )?;
        let plan_days: HashSet<String> = stmt_plans.query_map([start_date.format("%Y-%m-%d").to_string(), next_month.format("%Y-%m-%d").to_string()], |row| row.get(0))?
            .filter_map(|r| r.ok())
            .collect();

        // 4. 合并并生成结果列表
        let mut result = Vec::new();
        let days_in_month = next_month.signed_duration_since(start_date).num_days();

        for i in 0..days_in_month {
            let d = start_date + chrono::Duration::days(i);
            let d_str = d.format("%Y-%m-%d").to_string();
            
            let has_activity = activity_days.contains(&d_str);
            let has_summary = summary_map.contains_key(&d_str);
            let has_plan = plan_days.contains(&d_str);
            let score = summary_map.get(&d_str).cloned().unwrap_or(0);
            
            if has_activity || has_summary || has_plan {
                result.push(serde_json::json!({
                    "date": d_str,
                    "has_activity": has_activity,
                    "has_summary": has_summary,
                    "has_plan": has_plan,
                    "score": score
                }));
            }
        }

        Ok(result)
    }
}
