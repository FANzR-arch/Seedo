/*
[INPUT]  ：rusqlite, serde_json, chrono, tauri, uuid
[OUTPUT] ：SQLite Database Manager（通过子模块提供完整 CRUD 能力）
[POS]    ：Data Persistence Layer — 模块入口与公共类型定义
[DECISION]：将 1780 行的单文件 db.rs 拆分为 7 个子模块，每个 ≤300 行。
            DbManager 的 impl 块分布在各子模块中，Rust 允许跨文件 impl。
*/

// ---- 公共依赖，子模块通过 use super::* 引用 ----
use rusqlite::{params, Connection, Result};
use chrono::{Local, TimeZone, Datelike};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

// ---- 子模块声明 ----
mod core;
mod events;
mod stats;
mod offline;
mod categories;
mod aggregation;
mod review;
mod settings;
mod time_buckets;

// ---- 公共结构体定义 ----

/// 单条活动事件（桌面/浏览器/离线）
#[derive(Debug, Serialize, Deserialize)]
pub struct Event {
    pub id: Option<i64>,
    pub source: String,
    pub start_ts: i64,
    pub end_ts: i64,
    pub app_or_domain: String,
    pub title: String,
    pub url: Option<String>,
    pub path: Option<String>,
    pub page_type: Option<String>,
    pub is_redacted: bool,
}

/// 聚合段落（多个 Event 合并为一个任务段）
#[derive(Debug, Serialize, Deserialize)]
pub struct Segment {
    pub id: Option<i64>,
    pub start_ts: i64,
    pub end_ts: i64,
    pub title: String,
    pub category_id: Option<String>,
    pub confidence: f32,
    pub attribution_rule: Option<String>,
    pub event_ids: Vec<i64>,
}

/// 任务归因规则（聚合引擎使用）
#[derive(Debug, Clone)]
pub struct TaskRule {
    pub id: i64,
    pub rule_type: String,
    pub pattern: String,
    pub task_title: String,
    pub category_id: Option<String>,
    pub priority: i32,
}

/// 离线活动标签
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct OfflineTag {
    pub id: String,
    pub label: String,
    pub emoji: String,
    pub color: String,
    pub is_builtin: bool,
}

/// 每日意图计划
#[derive(Debug, Serialize, Deserialize)]
pub struct DailyPlan {
    pub id: String,
    pub date: String,
    pub content: String,
    pub status: String,
    pub created_at: Option<String>,
}

/// AI 每日总结
#[derive(Debug, Serialize, Deserialize)]
pub struct DailySummary {
    pub id: Option<i64>,
    pub date: String,
    pub content: String,
    pub score: i32,
    pub keywords: String,
    pub created_at: Option<i64>,
}

/// 智能归因规则（用户可管理）
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AttributionRule {
    pub id: String,
    pub name: String,
    pub category: String,
    pub priority: i32,
    pub match_criteria: String,
    pub is_system: bool,
}

// ---- DbManager 结构体 ----

/// 数据库管理器：持有 SQLite 文件路径，所有方法通过 connect() 获取连接
pub struct DbManager {
    path: String,
}
