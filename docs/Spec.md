# Tech Spec - Seedo v3.0

## 1. 核心改进方案

### 1.1 系统图标自动提取 (Icon Extractor)
- **技术**: PowerShell `[System.Drawing.Icon]::ExtractAssociatedIcon` + `SaveToBitmap`.
- **缓存结构**:
    - 目录: `/public/icons/cache/` (注意：Electron 生产环境需存到 `userData`, 此处为开发环境).
    - 映射: 维护 `category_map.json` 或直接利用文件名 `processName.png`。
- **生命周期**: 
    - `Tracker` 发现新进程 -> 检查 `cache` 目录是否存在对应 PNG -> 不存在则 `Spawn` 提取脚本 -> 提取完成通知前端刷新。

### 1.2 精确网站追踪 (Web Tracking)
- **技术**: PowerShell `System.Windows.Automation`.
- **逻辑**:
    1. 识别 `ProcessName` 为 `chrome`, `msedge`.
    2. 调用 `AutomationElement.FromHandle`.
    3. 查找 `ControlType.Edit` (地址栏) 获取 URL。
- **性能熔断**: 若单次获取耗时 > 500ms，标记该窗口 1 分钟内不再尝试。
- **触发器**: `tracker.js` 监测到 `$idleSeconds` 从 > 300 骤降为 < 5。
- **UI 实现**: 
    - 采用 Electron 的 `transparent` 窗口 或 主窗口 Portal。
    - **倒计时**: 开启 `setTimeout` 实现 15s 自动关闭逻辑。
    - **记录逻辑**: 若用户点击，则在 `db.db` 中插入一条 `processName: "Offline: {Tag}"` 的记录，时间跨度为刚才的静默期。

### 1.3 自定义数据结构 (Custom Data)
- **分类配置 (`categories.json`)**:
    ```json
    [
      { "id": "dev", "name": "开发", "color": "#10b981", "icon": "code" },
      { "id": "design", "name": "设计", "color": "#f472b6", "icon": "pen-tool" },
      { "id": "entertainment", "name": "娱乐", "color": "#60a5fa", "icon": "gamepad-2" }
    ]
    ```
- **离线标签配置 (`offline_tags.json`)**:
    ```json
    [ "健身", "手机", "社交", "灵感" ]
    ```
- **存储路径**: `electron/data/` (与 `db.json` 同级).

### 1.5 目标系统 (Goal Tracking)
- **数据结构 (`settings.json` 扩展)**:
    ```json
    {
      "goals": [
        {
          "id": "goal_1",
          "type": "weekly",
          "category": "dev",
          "targetHours": 40,
          "specificApps": ["Code.exe"]
        }
      ]
    }
    ```
- **计算逻辑**:
    ```javascript
    const weekStart = getMonday(new Date());
    const weeklyTotal = activities
      .filter(a => a.category === goal.category)
      .filter(a => new Date(a.startTime) >= weekStart)
      .reduce((sum, a) => sum + a.duration, 0);
    const progress = (weeklyTotal / 3600) / goal.targetHours;
    ```

### 1.4 统计页可视化 (Statistics Visualization)
- **趋势图 (Trends)**:
    - **库**: Recharts `BarChart`.
    - **交互**: 点击柱体 (Bar) 触发 `console.log` (MVP) 或筛选时间范围。
    - **数据源**: `stats.trend` (需确保后端聚合了该数据).
- **雷达图 (Radar)**:
    - **库**: Recharts `RadarChart`.
    - **逻辑**: 展示各分类 (`categories`) 的时长占比。
    - **交互**: Hover 显示具体时长。

## 2. 性能架构设计 (Async & Event-Driven)

### 2.1 异步追踪核心 (Non-blocking Tracker)
- **核心变更**: `execSync` (同步阻塞) -> `spawn` (异步非阻塞).
- **实现模式**:
    - 主循环不再 sleep，而是通过 `setTimeout` 调度下一次检查。
    - 每次检查使用 `child_process.spawn` 执行 PowerShell 脚本。
    - 通过 `stdout` 回调获取结果，处理完成后再调度下一次检查。
    - **优势**: 即便 PowerShell 执行慢（如 500ms），也不会阻塞 Electron 主线程，UI 始终响应。

### 2.2 混合追踪逻辑 (Hybrid Strategy)
为了平衡“高性能”与“高精度”：
1. **全局窗口**: 
    - 维持 1s 一次的轻量级 `GetForegroundWindow` 检查 (C# P/Invoke via PowerShell one-liner or simple executable if possible, otherwise fast PS).
    - 仅当 Window Handle 变化时，才触发“完整信息采集” (ProcessPath, Title, etc.)。
2. **浏览器应用 (Chrome/Edge)**:
    - 当活跃窗口是浏览器时，启动一个**独立的子循环**。
    - 每 3-5 秒查询一次 UIAutomation 接口获取 URL (此操作较重，但不阻塞主线程)。
    - 若 URL 变化，视为新活动记录。

### 2.3 内存与渲染优化
- **数据层**: 
    - `db.js`: 写入操作去抖动 (Debounce)，攒够数据或应用退出时才 flush 到磁盘。
    - 内存中仅保留“当天数据”用于显示，历史数据按需加载。
- **IPC 通信**: 减少 `tracker` -> `renderer` 的高频 IPC 发送，仅在状态变更时通知前端。

## 3. 数据交换格式 (Tai 兼容)
导出表头设计：
| 程序名称 | 开始时间 | 结束时间 | 持续时长 | 分类 |
| :-- | :-- | :-- | :-- | :-- |
| chrome.exe | 2026-01-01 10:00:00 | 2026-01-01 10:05:00 | 300s | 工作 |

## 4. 验证计划
- **压力测试**: 生成 10 万条 Mock 数据，验证导出 Excel 的时间。
- **功耗监测**: 使用 Windows 任务管理器观察 Tracker 在后台运行时的 CPU 占用（目标 < 0.5%）。
- **兼容性**: 确保生成的 .xlsx 文件在 Microsoft Excel 2019+ 和 WPS 中正常打开。
