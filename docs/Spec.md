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

### 2.2 每日复盘表 (daily_summaries) [NEW]
存储 AI 生成的每日总结，避免重复生成。

```sql
CREATE TABLE IF NOT EXISTS daily_summaries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL UNIQUE,  -- 'YYYY-MM-DD'
    content TEXT,               -- 完整总结文本
    score INTEGER,              -- 专注分 (0-100)
    keywords TEXT,              -- JSON Array or CSV: "高效,摸鱼,深度思考"
    created_at INTEGER DEFAULT (cast(strftime('%s','now') as int))
);
```

### 2.3 预设数据 (Preset Data)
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

### 3.4 `get_daily_summary` (AI 复盘) [NEW]
- **输入**: `date: String` ('YYYY-MM-DD')
- **逻辑**: `SELECT * FROM daily_summaries WHERE date = ?`
- **返回**: `Option<SummaryObj>`

### 3.5 `save_daily_summary` (AI 复盘) [NEW]
- **输入**: `date: String`, `content: String`, `score: i32`, `keywords: String`
- **逻辑**: `INSERT OR REPLACE INTO daily_summaries ...`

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

### 4.3 `AISummaryModal` [NEW]
- **功能**:
  - 显示 Loading 状态（生成中）。
  - 展示 Markdown 格式的点评。
  - 展示 0-100 仪表盘分数。
  - 展示关键词标签。
- **配置**:
  - 在 Settings 中增加 "AI Configuration" (API Key / Base URL / Model Name)。
  - 默认兼容 OpenAI 接口格式 (DeepSeek/Moonshot/Gemini)。

## 5. 迁移计划
- **Phase 1**: 后端实现 `set_process_category` 及历史重算逻辑。
- **Phase 2**: 后端注入内置预设库 (Preset Library)。
- **Phase 3**: 前端 `ActivityList` 增加右键菜单功能。
- **Phase 4**: 清理 `CategoryManager` 旧代码。

## 6. 验证与测试
- **Test Case 1**: 对已存在的 "Notepad.exe" (Uncategorized) 执行 Set Category -> Work。检查 DB 中旧记录是否变为 Work。
- **Test Case 2**: 新打开 Notepad.exe，应自动被记为 Work。

---

## 7. v4.3 技术扩展：Evidence & Export

### 7.1 数据库 Schema 扩展

#### `events` 表新增字段
```sql
ALTER TABLE events ADD COLUMN url TEXT;           -- 网页 URL（浏览器扩展提供）
ALTER TABLE events ADD COLUMN path TEXT;          -- 应用程序完整路径
ALTER TABLE events ADD COLUMN page_type TEXT DEFAULT 'unknown'; -- 页面类型标识
```

**page_type 枚举值**：
- `video`: 视频网站（YouTube, Bilibili）
- `course`: 在线课程（Coursera, Udemy）
- `article`: 文章/博客（Medium, 知乎）
- `social`: 社交媒体（Twitter, 微信网页版）
- `coding`: 代码平台（GitHub, StackOverflow）
- `search`: 搜索引擎
- `shopping`: 电商网站
- `unknown`: 未识别

### 7.2 浏览器扩展架构 (Browser Extension)

**技术选型**：Manifest V3 (Chrome/Edge 通用)

**核心文件**：
- `manifest.json`: 声明权限 (`tabs`, `host_permissions: *://localhost/*`)
- `background.js`: Service Worker，监听 `tabs.onActivated` 和 `tabs.onUpdated`
- `popup.html/js`: 状态指示器（可选）

**通信流程**：
```
Browser Tab Change 
  → Service Worker Detects 
  → HTTP POST to 127.0.0.1:16123/activity 
  → Rust HTTP Server 
  → Update BrowserState (in-memory cache) 
  → Collector merges with desktop events
```

**数据格式**：
```json
POST /activity
{
  "url": "https://github.com/user/repo",
  "title": "GitHub - user/repo",
  "page_type": "coding",
  "timestamp": 1706601234567
}
```

### 7.3 Rust HTTP Server (`http_server.rs`)

**框架**: `actix-web` (轻量级异步 HTTP 服务器)

**端点设计**：
- `POST /activity` - 接收浏览器扩展上报的活动数据
- `GET /health` - 健康检查（用于扩展判断服务是否就绪）

**关键逻辑**：
```rust
#[post("/activity")]
async fn receive_activity(
    data: web::Json<BrowserActivityPayload>,
    state: web::Data<AppState>
) -> HttpResponse {
    // 更新全局 BrowserState（Arc<Mutex<BrowserState>>）
    let mut browser = state.browser.lock().await;
    browser.update(data.url.clone(), data.title.clone(), data.page_type.clone());
    HttpResponse::Ok().finish()
}
```

**并发安全**：
- `BrowserState` 使用 `Arc<Mutex<>>` 包裹，collector 线程与 HTTP 线程共享读写。
- collector 在捕获窗口时，优先读取 `BrowserState` 的最新数据。

### 7.4 导出引擎 (`export.rs`)

**Command**: `export_data`

**输入参数**：
- `start_ts`: 起始时间戳 (Unix ms)
- `end_ts`: 结束时间戳
- `level`: 'event' | 'segment' | 'doc'
- `format`: 'csv' | 'json' | 'markdown'
- `redact`: bool (是否脱敏)

**实现逻辑**：

1. **Event 级导出**：
   ```sql
   SELECT * FROM events 
   WHERE start_ts >= ? AND start_ts < ?
   ORDER BY start_ts ASC;
   ```
   - CSV: 直接序列化为表格。
   - JSON: 数组格式返回。

2. **Segment 级导出**（聚合同名活动）：
   ```rust
   // 按 app_or_domain + title 分组，合并连续时间段
   let segments = aggregate_events_into_segments(events);
   ```

3. **Doc 级导出**（Markdown 报告）：
   ```markdown
   # Seedo Activity Report
   **Date**: 2026-01-30
   **Total Time**: 8h 25m
   
   ## Category Breakdown
   - Work: 4h 30m (53%)
   - Entertainment: 2h 15m (27%)
   ...
   
   ## Detailed Timeline
   - 09:00 - 10:30 | VS Code | Coding...
   ```

**隐私脱敏**：
- 若 `redact = true`，URL 仅保留域名，Title 替换为 `[REDACTED]`。

### 7.5 前端集成

**新增组件**：
- `ExportCenter.jsx`: 导出中心主界面
  - Mode 切换：报告模式 / 原始数据模式
  - Prompt Library：展示预设模板（`prompts.js`）
  - 时间范围选择器
  - 下载/复制按钮

**Prompt 管理** (`prompts.js`):
```javascript
export const PROMPTS = {
  daily_report: {
    template: `基于以下数据生成日报：\n{{EXPORTED_DATA}}\n要求：...`
  },
  weekly_review: { ... },
  focus_analysis: { ... }
};
```

### 7.6 迁移与兼容性

**数据库迁移**：
- 首次启动 v4.3 时，自动执行 `ALTER TABLE` 添加 `url`, `path`, `page_type` 字段。
- 旧数据这些字段为 NULL，不影响现有功能。

**降级兼容**：
- 若浏览器扩展未安装，`BrowserState` 为空，collector 仍使用桌面端数据。
- 若 HTTP Server 启动失败（端口占用），应记录警告日志但不阻止主应用运行。

### 7.7 测试用例

**Test Case 1**: 浏览器扩展集成
1. 安装扩展并打开 `youtube.com/watch?v=xxx`。
2. 检查 `events` 表中对应记录的 `url` 和 `page_type` 字段。
3. 预期：`url` 为完整 YouTube URL，`page_type` 为 `video`。

**Test Case 2**: 导出功能
1. 在导出中心选择"今天"、"CSV 格式"、"Event 级"。
2. 下载文件并用 Excel 打开。
3. 预期：包含 `url`, `page_type` 列，中文字段无乱码。

**Test Case 3**: AI Prompt 复制
1. 选择"日报"模板，点击"复制 Prompt"。
2. 粘贴到 ChatGPT 并提交。
3. 预期：AI 能基于数据生成有价值的复盘报告。
