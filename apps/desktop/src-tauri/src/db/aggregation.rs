/*
[INPUT]  ：DbManager, Event, TaskRule
[OUTPUT] ：聚合段落 (Segment) 列表，并将结果写入 segment 关联表
[POS]    ：db 模块 — 核心聚合引擎 (v4.3)
[DECISION]：使用滑动窗口 (Sliding Window) 算法：
            - 时间间隙 < 10分钟且任务相同 → 合并
            - 匹配 TaskRule 时置信度为 1.0，否则为 0.5。
*/
use super::*;

impl DbManager {
    /// 核心聚合函数：将原始事件聚合为任务段 (Segments)
    pub fn aggregate_segments(&self, start_ts: i64, end_ts: i64) -> Result<Vec<Segment>> {
        let conn = self.connect()?;
        
        let mut stmt = conn.prepare(
            "SELECT id, start_ts, end_ts, app_or_domain, title, url 
             FROM events 
             WHERE start_ts >= ?1 AND start_ts < ?2 
             -- [FIX #5] 加入 offline，AI 总结可以看到离座活动
             AND source IN ('desktop', 'web', 'offline')
             ORDER BY start_ts ASC"
        )?;
        
        let events: Vec<(i64, i64, i64, String, String, Option<String>)> = stmt
            .query_map([start_ts, end_ts], |row| {
                Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?, row.get(4)?, row.get(5)?))
            })?
            .filter_map(|r| r.ok())
            .collect();
        
        let task_rules = self.load_task_rules()?;
        
        // 滑动窗口聚合逻辑
        let mut segments = Vec::new();
        let mut current_segment: Option<Segment> = None;
        
        for (event_id, event_start, event_end, app, title, url) in events {
            let matched_rule = self.match_rule(&app, url.as_deref(), &title, &task_rules);
            
            let should_merge = if let Some(ref curr) = current_segment {
                let time_gap = event_start - curr.end_ts;
                let same_task = matched_rule.as_ref()
                    .map(|r| Some(&r.task_title) == Some(&curr.title))
                    .unwrap_or(false);
                
                if matched_rule.is_some() {
                    same_task && time_gap < 10 * 60 * 1000 // 智能规则匹配，间隙容忍度高 (10min)
                } else {
                    curr.title.contains(&app) && time_gap < 5 * 60 * 1000 // 普通合并 (5min)
                }
            } else { false };
            
            if should_merge {
                if let Some(ref mut curr) = current_segment {
                    curr.end_ts = event_end;
                    curr.event_ids.push(event_id);
                }
            } else {
                if let Some(seg) = current_segment.take() { segments.push(seg); }
                
                let (task_title, category, rule_id, confidence) = if let Some(rule) = matched_rule {
                    (rule.task_title.clone(), rule.category_id.clone(), Some(rule.id.to_string()), 1.0)
                } else {
                    (app.clone(), None, None, 0.5)
                };
                
                current_segment = Some(Segment {
                    id: None, start_ts: event_start, end_ts: event_end, title: task_title,
                    category_id: category, confidence, attribution_rule: rule_id,
                    event_ids: vec![event_id],
                });
            }
        }
        
        if let Some(seg) = current_segment { segments.push(seg); }
        
        // 持久化聚合结果
        self.save_segments(&segments)?;
        Ok(segments)
    }

    /// 内部逻辑：匹配聚合规则
    fn match_rule(&self, app: &str, url: Option<&str>, title: &str, rules: &[TaskRule]) -> Option<TaskRule> {
        for rule in rules {
            let matched = match rule.rule_type.as_str() {
                "domain" | "app" => app.eq_ignore_ascii_case(&rule.pattern),
                "keyword" => {
                    let combined = format!("{} {}", app, title);
                    combined.to_lowercase().contains(&rule.pattern.to_lowercase())
                },
                "url_pattern" => {
                    if let Some(u) = url { u.contains(&rule.pattern) } else { false }
                },
                _ => false
            };
            if matched { return Some(rule.clone()); }
        }
        None
    }

    /// 加载聚合任务规则
    fn load_task_rules(&self) -> Result<Vec<TaskRule>> {
        let conn = self.connect()?;
        let stmt = conn.prepare(
            "SELECT id, rule_type, pattern, task_title, category_id, priority 
             FROM task_rules 
             ORDER BY priority DESC, created_at DESC"
        );
        match stmt {
            Ok(mut s) => {
                let rules = s.query_map([], |row| {
                    Ok(TaskRule {
                        id: row.get(0)?, rule_type: row.get(1)?, pattern: row.get(2)?,
                        task_title: row.get(3)?, category_id: row.get(4)?, priority: row.get(5)?,
                    })
                })?.filter_map(|r| r.ok()).collect();
                Ok(rules)
            },
            Err(_) => Ok(Vec::new()),
        }
    }

    /// 将聚合结果保存到数据库（幂等运行）
    fn save_segments(&self, segments: &[Segment]) -> Result<()> {
        let mut conn = self.connect()?;
        let tx = conn.transaction()?;
        
        // 删除旧的重叠段，确保聚合运行是幂等的
        if let (Some(first), Some(last)) = (segments.first(), segments.last()) {
             tx.execute("DELETE FROM segments WHERE start_ts >= ?1 AND start_ts <= ?2", params![first.start_ts, last.end_ts])?;
        }

        for seg in segments {
            tx.execute(
                "INSERT INTO segments (start_ts, end_ts, title, category_id, confidence, attribution_rule) 
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![seg.start_ts, seg.end_ts, &seg.title, &seg.category_id, seg.confidence, &seg.attribution_rule]
            )?;
            let segment_id = tx.last_insert_rowid();
            for event_id in &seg.event_ids {
                tx.execute("INSERT INTO segment_events (segment_id, event_id) VALUES (?1, ?2)", params![segment_id, event_id])?;
            }
        }
        tx.commit()?;
        Ok(())
    }
}
