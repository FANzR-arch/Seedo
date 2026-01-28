# Technical Specification (Spec)

> **Version**: 4.4 (Smart Review)
> **Status**: Draft
> **Updated**: 2026-01-28

## 1. 数据库概要 (Database Schema)

### 1.1 新增表：`daily_plans`
存储用户的每日意图。
```sql
CREATE TABLE daily_plans (
    id TEXT PRIMARY KEY,          -- UUID
    date TEXT NOT NULL UNIQUE,    -- YYYY-MM-DD
    content TEXT,                 -- 用户输入的 Markdown 文本
    status TEXT DEFAULT 'active', -- active, archived
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 1.2 新增表：`attribution_rules`
存储归因规则，实现“越用越准”。
```sql
CREATE TABLE attribution_rules (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,           -- 规则名称 (e.g., "VSCode Project A")
    category TEXT NOT NULL,       -- 归属分类 (e.g., "Development", "Design")
    priority INTEGER DEFAULT 0,   -- 优先级 (数字越大越优先)
    
    -- 匹配条件 (JSON)
    -- 格式: { "app_name": "Code", "title_keyword": "Seedo", "url_keyword": null }
    match_criteria TEXT NOT NULL, 
    
    is_system BOOLEAN DEFAULT 0,  -- 是否系统预设
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 1.3 字段扩展：`activity_logs`
不做硬性 Schema 变更，而是通过 Runtime Join 或 View 关联规则。
*(考虑到性能，暂不给 log 表加 category 字段，而是查询时动态计算，或者每日归档时计算 snapshot)*

---

## 2. 接口设计 (API / IPC)

### 2.1 每日意图管理
- `get_daily_plan(date: string) -> Plan | null`
- `save_daily_plan(date: string, content: string) -> Plan`

### 2.2 规则与归类
- `get_rules() -> Rule[]`
- `create_rule(criteria: RuleCriteria, category: string) -> Rule`
- `update_rule(id: string, updates: Partial<Rule>) -> Rule`
- `delete_rule(id: string) -> void`

### 2.3 核心统计增强
- `get_stats_with_attribution(date: string)`
  - **逻辑**：
    1. 拉取当日原始 `activity_logs`。
    2. 拉取所有 `attribution_rules` (按 priority 降序)。
    3. 内存中遍历 logs，匹配第一条命中的 Rule。
    4. 未命中的归为 "Uncategorized" 或按默认 App 类型归类。
    5. 返回聚合后的 `CategoryStats`。

---

## 3. 模块设计

### 3.1 自动归类引擎 (Auto-Categorizer)
- **位置**：Rust Core (Backend)
- **时机**：
  - 查询统计时实时计算 (Real-time aggregation)。
  - *优点*：修改规则后，刷新页面立即生效，无须重跑批处理。
  - *风险*：若当日 Log 量极大 (>10k)，需评估性能。若慢则引入 Cache。

### 3.2 AI Prompt 生成器 (Prompt Builder)
- **位置**：Frontend (React)
- **逻辑**：
  - Template String 注入数据：
    ```javascript
    const prompt = `
    我是 Seedo 用户，这是我今天的记录：
    【今日意图】
    ${plan.content}

    【实际投入】
    - ${stats.topCategory1}: ${stats.duration1}
    - ${stats.topCategory2}: ${stats.duration2}
    ...
    
    请像一位温和的效率教练一样，对比我的意图和实际情况，给出 3 点简短的总结与建议。
    `;
    ```

---

## 4. 迁移策略
- **数据迁移**：`scripts/migrate_v4.4.sql` 创建新表。
- **预设规则初始化**：首次启动时，写入一套通用的 System Rules。

---

## 5. 测试计划
- **Unit Test**: 测试 Rule Matcher 的匹配逻辑（正则/包含/完全匹配）。
- **Integration Test**: 模拟一天 Logs，应用规则，验证聚合结果准确性。
