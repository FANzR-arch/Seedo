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

## 2. 性能架构设计 (Zero-Lag Pattern)
- **数据层**: 
    - `db.js` 实现 `throttleWrite`：不要每秒写盘，改为攒够 1 分钟或应用关闭前写盘。
    - 使用内存中的 `Map` 替代频繁的数组扫描。
- **渲染层**:
    - **Canvas/SVG 优化**: 控制 Recharts 的动画点数，大数据下关闭 `isAnimationActive`。
    - **CSS 优化**: 严格限制 `backdrop-filter` 仅在非活动大面积区域使用。

## 3. 数据交换格式 (Tai 兼容)
导出表头设计：
| 程序名称 | 开始时间 | 结束时间 | 持续时长 | 分类 |
| :-- | :-- | :-- | :-- | :-- |
| chrome.exe | 2026-01-01 10:00:00 | 2026-01-01 10:05:00 | 300s | 工作 |

## 4. 验证计划
- **压力测试**: 生成 10 万条 Mock 数据，验证导出 Excel 的时间。
- **功耗监测**: 使用 Windows 任务管理器观察 Tracker 在后台运行时的 CPU 占用（目标 < 0.5%）。
- **兼容性**: 确保生成的 .xlsx 文件在 Microsoft Excel 2019+ 和 WPS 中正常打开。
