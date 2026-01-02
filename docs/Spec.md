# Tech Spec - Seedo v3.0

## 1. 核心改进方案

### 1.1 系统图标自动提取 (Icon Extractor)
- **方案**: 利用 PowerShell 的 `[System.Drawing.Icon]::ExtractAssociatedIcon` 方法。
- **流程**:
    1. Tracker 捕捉到新进程路径。
    2. 主进程调用 PowerShell 提取图标句柄并保存为临时 PNG（`/userData/icons_cache/`）。
    3. 渲染进程通过相对路径或 Base64 加载该图标。
    4. **优化**: 建立文件路径到图标 ID 的映射缓存，避免重复提取。

### 1.2 数据导出与 XLSX 支持
- **库选型**: 
    - `exceljs` (支持流式写入，适合大数据导出)。
    - `csv-writer` (原生支持，内存占用极低)。
- **逻辑**: 在主进程中执行，不阻塞 UI 渲染。导出时将 JSON 数据按“开始/结束”时间点拆分为行格式。

### 1.3 恢复活动检测与弹窗 (Life Logger)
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
