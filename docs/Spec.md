# Tech Spec - Seedo v4.0 (Hybrid Architecture)

## 1. 核心架构演进 (Hybrid Model)

采用 **Electron (Frontend)** + **Rust (Backend)** 的分离架构，彻底解决 Node.js 长期运行的内存泄漏问题。
- **Electron**: 仅负责 UI 渲染、用户交互、系统托盘。
- **Rust Sidecar**: 负责所有重资源任务（监控、存储、计算、Web追踪）。

### 1.1 进程通信 (IPC Protocol)
- **模式**: Stdio (Standard Input/Output).
- **格式**: JSON-RPC 2.0.
- **核心命令**:
    - `get_today_stats`: 前端 `onFocus` 时调用，获取今日分类统计。
    - `sync_legacy_data`: 启动时调用，触发迁移。
    - `update_config`: 更新黑名单列表。
    - `Notification::activity_changed`: (Optional) 仅在调试模式下推送，生产环境由前端主动拉取。

### 1.2 数据存储 (SQLite)
放弃 JSON 文本存储，迁移至 SQLite。

#### Schema
```sql
-- 活动记录表 (亿级数据优化)
CREATE TABLE activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    process_name TEXT NOT NULL,
    window_title TEXT,
    url TEXT, -- Web Tracking
    start_time INTEGER NOT NULL, -- Unix Timestamp (seconds)
    end_time INTEGER NOT NULL,
    duration INTEGER GENERATED ALWAYS AS (end_time - start_time) VIRTUAL,
    category_id TEXT,
    is_afk BOOLEAN DEFAULT 0
);
CREATE INDEX idx_time ON activities(start_time);
CREATE INDEX idx_category ON activities(category_id);

-- 应用元数据表
CREATE TABLE apps (
    process_name TEXT PRIMARY KEY,
    display_name TEXT,
    icon_path TEXT,
    category_id TEXT
);
```

---

## 2. Rust Sidecar 模块设计

### 2.1 核心模块
- **`monitor`**: 
    - Windows API (`user32.dll`) 获取当前窗口。
    - UI Automation (`UIAutomationClient`) 获取浏览器 URL。
    - 状态机：处理 Idle (AFK) 检测。
- **`storage`**:
    - `rusqlite` 连接池管理。
    - 批量写入策略 (Batch Insert) 减少磁盘 I/O。
- **`server`**:
    - 事件循环，处理 Stdin 命令。

### 2.2 性能目标
- **内存**: < 20MB (常驻)。
- **CPU**: < 0.1% (Idle), < 1% (Active Tracking).

---

## 3. Web 精确追踪实现 (Windows Only)
- **库**: `windows-rs`.
- **逻辑**:
    - 当 `GetForegroundWindow` 变更为 `chrome.exe` 或 `msedge.exe`。
    - 触发 `UIAutomation` Walker，查找 `Address Bar`。
    - **Privacy**: 匹配黑名单 -> 脱敏 -> 存库。

## 4. 迁移计划 (Migration Strategy)
### 4.1 json-to-sqlite (Auto on Startup)
- **Rust 模块**: `legacy_import.rs`.
- **流程**:
    1. `main.rs` 启动时，检查 `data/db.json`。
    2. 若存在 `db.json` 且无 `seedo.db` (或标志位):
    3. 解析 JSON 数组，分批 (Batch Size: 1000) 插入 `activities` 表。
    4. 转换规则:
        - `duration` -> (Calculating `end_time` based on accumulation).
        - `appName` -> `process_name`.
    5. 完成后 `fs::rename("db.json", "db.json.bak")`.

### 4.2 前端适配
- `electron/main.js` 监听 `browser-window-focus` 事件，发送 `get_today_stats` IPC 请求。
- Dashboard 组件移除 `setInterval` 轮询，改为被动接收 props 更新。

## 5. 验收标准
- [ ] 连续运行 24h，Rust 进程内存不随时间增长。
- [ ] 能够在 100ms 内查询出“过去一年的总热力图数据”。
- [ ] Web 追踪准确记录 URL。
