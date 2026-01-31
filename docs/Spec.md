# 技术规格说明书 (Spec): 智能清单与 AI 记忆

> **Version**: v4.4
> **Based on**: PRD v4.4

## 1. 技术栈选择 (无变更)
- **Frontend**: React + Vite
- **Backend**: Rust (Tauri)
- **Database**: SQLite

---

## 2. 数据库设计变更 (Database Schema)

### 2.1 `attribution_rules` (归因规则表升级)
支持更细粒度的规则匹配。

```sql
CREATE TABLE IF NOT EXISTS attribution_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    match_type TEXT NOT NULL DEFAULT 'process', -- 'process', 'domain', 'domain_keyword'
    match_value TEXT NOT NULL,                  -- process_name 或 domain (e.g., 'bilibili.com')
    keyword TEXT,                               -- 标题或 URL 关键词 (仅 match_type='domain_keyword' 时有效)
    page_type TEXT,                             -- 页面类型 (可选匹配条件)
    category_id TEXT NOT NULL,                  
    priority INTEGER DEFAULT 0,                 -- 优先级：关键词 > 域名 > 进程
    is_user_defined BOOLEAN DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 2.2 迁移脚本
- 将旧表数据迁移至新结构，默认 `match_type='process'`, `priority=0`。

---

## 3. 核心逻辑与算法

### 3.1 智能聚合算法 (Smart Aggregation)
**位置**：Frontend (`src/utils/aggregation.js`) 或 Backend (`main.rs`)
为了 UI 响应速度和灵活性，建议在**后端 API (`get_today_stats`)** 返回聚合后的数据，或前端接收 Raw Events 后聚合。鉴于数据量，v4.4 采用 **Frontend Aggregation** 以便于交互更新。

**聚合 Key 生成逻辑**：
```javascript
function getAggregationKey(event) {
    if (event.app_name === 'Browser') {
        const domain = extractDomain(event.url);
        const pageType = event.page_type || 'unknown';
        return `${domain}::${pageType}`; // e.g., "bilibili.com::video"
    } else {
        return event.process_name; // e.g., "Code.exe"
    }
}
```

### 3.2 规则匹配引擎 (Rule Engine)
**位置**：Backend (`src/db.rs`)

**优先级逻辑**：
1.  **Level 1 (Highest)**: `match_type='domain_keyword'` (Domain + Keyword/Title match)
2.  **Level 2**: `match_type='domain'` (Domain match)
3.  **Level 3**: `match_type='process'` (Process Name match)

**流程**：
当新活动进来时，按优先级倒序查询规则。命中高优先级规则即停止。

---

## 4. 接口规范 (Tauri Commands)

### 4.1 `create_advanced_rule` [NEW]
-   **输入**:
    -   `match_type`: String
    -   `match_value`: String
    -   `keyword`: Option<String>
    -   `category_id`: String
-   **逻辑**:
    1.  Insert into `attribution_rules` with appropriate priority.
        -   `domain_keyword` -> priority 100
        -   `domain` -> priority 50
        -   `process` -> priority 10
    2.  Trigger `recalculate_categories` for affected events.

### 4.2 `get_ai_classification_suggestions` [NEW]
-   **输入**: `date: String`
-   **逻辑**:
    1.  获取当日所有 `category='uncategorized'` 的聚合 segments。
    2.  取 Top 5 Duration 的 segments。
    3.  构建 Prompt 调用 AI。
    4.  返回建议列表：`[{ key: "bilibili.com::video", suggested_category: "entertainment", reason: "..." }]`

---

## 5. AI Prompt 设计

**场景**：每日复盘 & 智能分类
**Prompt 模板**：
```text
分析以下未分类的用户活动，并给出分类建议：
[
  { "name": "bilibili.com", "page_type": "video", "title": "Figma 零基础教学", "duration": "45m" },
  { "name": "github.com", "page_type": "coding", "title": "seedo-v2 pull request", "duration": "30m" }
]

请根据标题和上下文推断分类。
分类选项：[Work, Learning, Entertainment, Social]
返回 JSON 格式：
[
  { "keyword": "Figma", "match_type": "domain_keyword", "category": "Learning", "reason": "Figma tutorial video" },
  ...
]
```

---

## 6. 前端组件变更

### 6.1 `DetailedActivityList.jsx`
-   **渲染逻辑**: 使用聚合后的 Segments 渲染列表。
-   **气泡提示**: 在 `uncategorized` 行显示 "✨"。
    -   点击显示 "AI Suggestion: Learning (Reason: Figma tutorial)".
    -   按钮: "Accept", "Reject".

### 6.2 `AISummaryModal.jsx`
-   **新增 Section**: "Optimization Suggestions".
-   列出 Top N 未分类项的 AI 建议。
-   提供 "Apply All" 按钮。

---

## 7. 迁移计划
1.  **DB Migration**: 升级 `attribution_rules`.
2.  **Backend**: 实现高级规则匹配逻辑。
3.  **Frontend**: 重构 `DetailedActivityList` 支持聚合显示。
4.  **Frontend**: 集成 AI 建议交互。
