# Spec: 历史复盘日历技术方案

> **对应 PRD**：v1.1.0
> **类型**：Technical Specification
> **日期**：2026-02-01

## 1. 架构概览 (Architecture)

### 1.1 模块划分

- **Database**: 新增 `daily_reviews` 表存储每日意图与复盘。
- **Backend (Rust)**:
  - 新增 `Review` 模块，负责 CRUD 操作。
  - 新增“月度状态聚合”接口，高效查询一个月内每天的打卡状态（避免 N+1 查询）。
- **Frontend (React)**:
  - `HistoryPage`: 路由级容器。
  - `CalendarWidget`: 定制化日历组件，渲染“绿点”与“树苗”。
  - `ReviewDetail`: 右侧详情面板，复用现有的图表组件。

## 2. 数据库设计 (Database Schema)

### 2.1 新增表：`daily_reviews`

| Column       | Type                | Description                            |
| :----------- | :------------------ | :------------------------------------- |
| `id`         | INTEGER PRIMARY KEY | 自增 ID                                |
| `date_str`   | TEXT                | 日期，格式 `YYYY-MM-DD` (Unique Index) |
| `intention`  | TEXT                | 用户输入的每日意图                     |
| `ai_summary` | TEXT                | AI 生成的复盘内容 (JSON/Markdown)      |
| `score`      | INTEGER             | (Optional) AI 给出的专注评分           |
| `created_at` | INTEGER             | 创建时间戳                             |
| `updated_at` | INTEGER             | 更新时间戳                             |

### 2.2 索引

- `idx_daily_reviews_date`: On `date_str` (Unique).

## 3. 接口定义 (Tauri Commands)

### 3.1 `get_monthly_stats(year: i32, month: i32)`

- **功能**：获取指定月份每天的状态（用于渲染日历）。
- **Return (JSON)**:
  ```json
  [
    { "date": "2026-02-01", "has_activity": true, "has_review": true, "activity_score": 85 },
    { "date": "2026-02-02", "has_activity": true, "has_review": false, "activity_score": 40 },
    ...
  ]
  ```
- **Logic**:
  - 查询 `events` 表判断当日是否有记录。
  - 查询 `daily_reviews` 表判断当日是否有复盘。
  - 聚合返回。

### 3.2 `get_review_by_date(date_str: String)`

- **功能**：获取指定日期的详情。
- **Return**: `Option<DailyReview>`

### 3.3 `save_daily_review(date_str: String, intention: String, ai_summary: String)`

- **功能**：保存或更新复盘记录。
- **Trigger**: 用户在 Dashboard 点击“生成复盘”并成功后调用。

## 4. 前端组件设计 (Frontend)

### 4.1 目录结构

```bash
src/
  pages/
    HistoryPage.jsx      # [NEW] 历史主页
  components/
    history/
      CalendarView.jsx   # [NEW] 左侧日历
      DayDetail.jsx      # [NEW] 右侧详情
      ShareCard.jsx      # [NEW] 分享卡片生成器
```

### 4.2 路由配置

- 在 `App.jsx` 或 `RouterProvider` 中添加 `/history` 路由。
- Sidebar 新增导航 Item。

## 5. 迁移与兼容性

- **Schema Migration**: Tauri 启动时自动检查并创建 `daily_reviews` 表。
- **旧数据**: 现有用户的 `events` 数据保留，但旧日期的 `daily_reviews` 为空（从功能上线日起开始积累）。

## 6. 测试计划

1.  **DB 测试**: 手动插入一条 future date 的 review，验证约束。
2.  **UI 测试**: 切换月份，验证 `get_monthly_stats` 性能（应 < 100ms）。
3.  **边界测试**: 点击“未来日期”，应显示“暂无数据”。
