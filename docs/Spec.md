# 技术规格说明书 (Spec): 智能分类重构

## 1. 技术栈选择
- **Frontend**: React + Vite (维持现状)
- **Backend**: Rust (Tauri) (维持现状)
- **Database**: SQLite (维持现状)

## 2. 数据库设计变更 (Database Schema)

### 2.1 `attribution_rules` (归因规则表)
简化原有设计，专注于“进程名 -> 分类ID”的直接映射。

```sql
CREATE TABLE IF NOT EXISTS attribution_rules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    process_name TEXT NOT NULL UNIQUE, -- 核心匹配字段，如 "chrome.exe"
    category_id TEXT NOT NULL,         -- 关联 categories 表
    is_user_defined BOOLEAN DEFAULT 1, -- 1=用户手动, 0=系统预设
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### 2.2 预设数据 (Preset Data)
系统启动或初始化时，应检查并注入常见应用的默认规则（`is_user_defined = 0`），且**不覆盖用户已修改的规则**（`ON CONFLICT DO NOTHING`）。

## 3. 接口规范 (Tauri Commands)

### 3.1 `set_process_category` (核心/新增)
- **输入**: `process_name: String`, `category_id: String`
- **逻辑**:
  1. **Upsert Rule**: 插入或更新 `attribution_rules` 表。如果存在记录，更新 `category_id` 并设 `is_user_defined = 1`。
  2. **Recalculate History**: 执行批量更新 SQL：
     ```sql
     UPDATE activities 
     SET category = ? 
     WHERE process_name = ?; -- 注意：activities表中字段可能叫 category 或 category_id，需核对代码
     ```
  3. **Return**: 成功/失败。

### 3.2 `get_uncategorized_processes` (辅助)
- **输入**: 无
- **逻辑**: 查询 `activities` 表中 `category` 为 'uncategorized' 或空的去重进程名列表，用于可能的“待办处理”界面。

### 3.3 `auto_classify_activity` (后端内部函数)
- **时机**: 在监听器捕获到新活动写入 DB 前调用。
- **逻辑**:
  1. 查询 `attribution_rules` 匹配 `process_name`。
  2. 若命中 -> 使用对应 `category_id`。
  3. 若未命中 -> 标记为 `uncategorized`。

## 4. 前端组件变更

### 4.1 `Dashboard / ActivityList`
- **新增 ContextMenu**:
  - `RightClick` on row -> `Set Category` -> Submenu `[Category List]`.
  - 点击后调用 `set_process_category`。
  - 调用成功后触发 `onRefresh` 刷新列表数据。

### 4.2 `CategoryManager`
- **简化**:
  - 移除 `RuleManager` 弹窗中关于“优先级”、“正则匹配”等复杂表单。
  - 仅保留基础分类 CRUD。
  - (可选) 展示“该分类下关联的应用”简单列表。

## 5. 迁移计划
- **Phase 1**: 后端实现 `set_process_category` 及历史重算逻辑。
- **Phase 2**: 后端注入内置预设库 (Preset Library)。
- **Phase 3**: 前端 `ActivityList` 增加右键菜单功能。
- **Phase 4**: 清理 `CategoryManager` 旧代码。

## 6. 验证与测试
- **Test Case 1**: 对已存在的 "Notepad.exe" (Uncategorized) 执行 Set Category -> Work。检查 DB 中旧记录是否变为 Work。
- **Test Case 2**: 新打开 Notepad.exe，应自动被记为 Work。
