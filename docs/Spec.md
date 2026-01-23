# Tech Spec - Seedo v4.2 (i18n & Settings Refactor)

## 1. 核心架构 (Tauri 2.0)
采用 **Tauri 2.0 (Rust Core)** + **React (Vite)** 的现代化架构。
- **Main Process (Rust)**: 负责系统监控、数据采集（Windows API）、SQLite 存储及 IPC 调度。
- **Render Process (React)**: 负责 UI 展示、数据可视化与用户交互。

### 1.0 前端技术栈 (Frontend Stack) - v4.2
- **Framework**: React 18 + Vite
- **Styling**: Vanilla CSS (High performance) / Lucide Icons
- **i18n**: 全局翻译字典（Locales）驱动的轻量化国际化方案
- **Animation**: **Framer Motion**
    - 用于实现复杂的 Layout Animation 和 Spring Physics。



### 1.1 进程通信 (IPC Protocol)
- **模式**: Stdio (Standard Input/Output).
- **格式**: JSON-RPC 2.0.
- **核心命令**:
    - `get_today_stats`: 前端 `onFocus` 时调用，获取今日分类统计。
    - `get_stats_summary`: 获取指定时间范围内的汇总数据 (Bar/Line Chart)。
        - Args: `{ start: u64, end: u64, dimension: "day" | "week" | "month" }`
    - `sync_legacy_data`: 启动时调用，触发迁移。
    - `update_config`: 更新黑名单列表。
    - `toggle_tray`: 控制托盘显示/隐藏。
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

## 3. Web 精确追踪实现 (Browser Extension)
- **架构**: Browser Extension -> HTTP (Localhost) -> Rust Sidecar.
- **Extension (Seedo Helper)**:
    - 监听 `tabs.onActivated` 与 `tabs.onUpdated`。
    - 将当前活动页面的 `url` 和 `title` 发送至 `http://127.0.0.1:16123/activity`。
- **Sidecar (Rust)**:
    - `monitor.rs` 维护一个 `BrowserState` (Thread-safe).
    - 当 `GetForegroundWindow` 检测到 Chrome/Edge 时，优先读取 `BrowserState` 的缓存数据。
    - **Fallback**: 若 HTTP 数据过期 (>3s)，则仅记录窗口标题。
- **Privacy**: 
    - 扩展端不做过滤（保持轻量）。
    - 核心过滤逻辑仍在 Rust 端（黑名单匹配 -> 脱敏）。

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

## 6. 系统集成 (System Integration)

### 6.1 系统托盘 (System Tray)
- **Crate**: `tauri::SystemTray`
- **Menu Items**:
    - `Show/Hide`: 切换主窗口可见性。
    - `Pause/Resume`: 暂停/恢复记录 (Updates `is_paused` in Rust state).
    - `Quit`: 真正退出应用。
- **Event Handling**:
    - `SystemTrayEvent::LeftClick`: Toggle window visibility.
    - `WindowEvent::CloseRequested`: Intercept and hide window instead of exiting (unless quitting from Tray).

### 6.2 开机自启 (Auto-start)
- **Plugin**: `tauri-plugin-autostart`.
- **Logic**:
    - 前端 Settings 页面 toggle 开关 -> Invoke `plugin:autostart|enable` / `disable`.
    - 启动参数处理: 检查 `std::env::args()` 是否包含 `--silent` (需在 autostart 配置中添加)，如果包含则不显示主窗口。

## 7. 统计查询性能优化
- **聚合查询**: SQL `GROUP BY` 代替应用层遍历。
- **预计算 (Optional)**: 如果数据量 > 100万行，考虑建立 `daily_stats` 中间表。本次迭代暂不引入，先做索引优化。
    - `CREATE INDEX idx_start_time ON activities(start_time);`

## 9. 交互与动效规范 (Interaction Specs)
### 9.1 动画物理参数 (Spring Physics)
为了保证“果味”的一致性，全局统一使用以下 Spring 参数：
- **Standard Spring**: `{ type: "spring", stiffness: 300, damping: 30 }` (用于一般位移)
- **Stiff Spring**: `{ type: "spring", stiffness: 500, damping: 25 }` (用于强调/回弹)
- **Soft Spring**: `{ type: "spring", stiffness: 120, damping: 20 }` (用于背景/次要元素)

### 9.2 路由切换 (Page Transitions)
- 使用 `AnimatePresence` 包裹 `Routes`。
- 模式: `wait` (前一个页面退出后，新页面再进入) 或 `popLayout`。
- 效果:
    - **Enter**: `opacity: 0, x: 20` -> `opacity: 1, x: 0`
    - **Exit**: `opacity: 1, x: 0` -> `opacity: 0, x: -20`

### 9.3 模态框 (Modals)
- **Overlay**: `Framer Motion` 的 `motion.div` 实现 `backdrop-filter: blur(8px)`。
- **Content**: 
    - `initial={{ opacity: 0, scale: 0.95 }}`
    - `animate={{ opacity: 1, scale: 1 }}`
    - `exit={{ opacity: 0, scale: 0.95 }}`


## 8. 验收标准
- [ ] 连续运行 24h，Rust 进程内存不随时间增长。
- [ ] 能够在 100ms 内查询出“过去一年的总热力图数据”。
- [ ] 托盘菜单响应灵敏，< 200ms。
- [ ] 重启并在任务管理器中确认 seedo.exe 自动启动。
