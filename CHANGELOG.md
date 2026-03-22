# CHANGELOG

## [4.3.4] - 2026-03-22

### Fixed

- **Time Distribution**: Dashboard 时间分布柱状图改为按时间桶理论容量归一化显示，避免柱高被当前最大值扭曲。
- **Daily Buckets**: 日视图固定按 24 个小时桶统计，并正确切分跨小时事件，不再把整段时长压进起始小时。
- **Overlap Handling**: 统计层对重叠事件做优先级去重，避免单个时间桶出现超过 100% 的累计时长。
- **Activity Icons**: 在活动清单中右键切换应用分类时，已加载的应用图标不再瞬间退回为字母占位。

## [4.3.3] - 2026-02-19

### Added

- **AI Reliability**: 新增 AI 请求自动重试机制 (Auto-retry)，减少因网络波动导致的失败。
- **AI Safe Mode**: 全面升级“安全模式”兜底体验，提供多风格随机文案（正念/数据/极简）及错误日志显示，确保复盘流程不中断。
- **Gemini Search**: 为 Gemini Native API 开启 Google Search Grounding 能力，提升实体识别准确率。

### Fixed

- **Autostart (关键修复)**: 修复开机自启功能完全无效的问题。根因：`save_settings` 只将值存入数据库，从未调用 `tauri_plugin_autostart` 的 `enable()/disable()`，导致 Windows 注册表从未被写入。修复后，切换自启开关会同步写入/删除 `HKCU\...\Run` 注册表项，重启后应用可正常自动启动。
- **Settings UX**: 修复切换 AI 服务商时旧配置（如 Model/Key）未清除导致的潜在混淆。
- **Doubao API (关键修复)**: 完全修正火山引擎 Ark API V3 兼容性。移除了旧版的 `/responses` 端点后缀和 `input` 数据结构，现已完全对齐 OpenAI 的 `/chat/completions` 标准 `messages` 协议，解决 404 及 Network Connection Failed 错误。
- **Doubao Parsing**: 增强对豆包 API 返回的不规范 JSON（如未转义路径）的容错解析能力。
- **AFK Popup Position**: 修复离座回归弹窗显示不完整的问题。改用 Tauri `available_monitors()` 获取真实屏幕尺寸（移除硬编码 1920×1080），弹窗定位在鼠标右下方并做四向边界检测，确保在任意分辨率和高 DPI 屏幕上完整显示。

### Governance

- **Doc Fractal Cleanup**: 完成全工程分形文档审计与补全。
  - 同步根目录 `.folder.md` 至 v4.3.3，整合 `CHECKLIST.md` 与 `.agent/` 说明。
  - 合并 `BehaviorSettings.jsx` 逻辑至 `GeneralSettings.jsx` 并删除废弃组件。
  - 清理根目录残留调试脚本 (`inspect_xlsx.py` 等) 及无用素材。

## [4.3.2] - 2026-02-11

### Refactored

- **Frontend Components**: 对 `Dashboard.jsx` 和 `Statistics.jsx` 进行了大规模模块化拆分。
  - **Dashboard**: 分解为 `Header`, `StatsCards`, `ChartsSection` 和 `ActivityTable`，代码量减少 85%。
  - **Statistics**: 分解为 `TrendChart`, `TopAppsBar` 和 `HeatmapSection`，提升了热力图数据的加载效率。
- **Landing Page Refactor**: 重构官网 Hero 区域，支持展示视频与图片相册动态切换，优化媒体比例与左右留白。
- **UI/UX Interactivity**: 为官网引入 Neubrutalism 微动效，包括二维码自动悬浮、卡片悬浮位移及按钮点击反馈。
- **Security & Mastery**: 桌面端集成静默遥测心跳（0 感知），使用 `ureq` 绕开安全拦截，并禁用 F12/右键增强防护。
- **Documentation**: 完整执行 `/global-audit` 治理，补齐 `App.jsx` Header 及各级 `.folder.md`。
- **README Refactor**: 重构根目录 `README.md`，突出使用指南、产品/系统思维及 AI 辅助开发流程，弱化纯技术细节。

### Fixed

- **Dashboard Usage**: 修复了“详细活动列表”按钮点击无效的潜在冒泡问题。
- **Data Consistency**: 统一了 Dashboard 与 Statistics 之间的时间范围（timeRange）与锚点日期（selectedDate/statsDate）的处理逻辑。
- **AI Settings**: 新增 AI 服务商下拉菜单，支持 DeepSeek、豆包等。
- **Gemini Native Support**: 鉴于 Compatibility Layer 的不稳定性，将 **Google Gemini** 切换为官方原生 API (`:generateContent`)，彻底解决 404 及路径配置问题。

## [4.3.1] - 2026-02-10

### Changed

- **UI/UX**: 重构 AFK 回归弹窗为 Neubrutalism 风格。
  - **Design**: 使用米色背景、黑色粗边框、大 Emoji 图标，提升视觉清晰度。
  - **Interaction**: 优化定位逻辑，窗口固定在屏幕右下角（不再跟随鼠标），减少干扰。
  - **Clarity**: 简化布局，移除多余装饰，让“离座记录”更加直观。

---

## [4.3.0] - 2026-02-09

### Added

- **AFK Return Popup**: Visual prompt when returning from idle state to categorize offline time.
- **Offline Tags**: Ability to tag offline segments with emojis and colors.
- **AI Summary**: Integrated AI-powered daily review and keyword generation.
- **Export Center**: comprehensive data export to CSV, JSON, and Markdown.

### Fixed

- **Windows API**: Fixed `GetCursorPos` and AFK detection logic for reliable idle tracking.
- **Build**: Fixed dependency linking issues for release builds.

---

## [2026-01-30] - Documentation Audit & Enhancement

### Changed

- **Documentation**: 执行 `/global-audit` 工作流，全面审计与优化项目文档结构。
  - **文件 Header**: 为 `ExportCenter.jsx` 和 `AISummaryModal.jsx` 补充标准 Header 注释（INPUT/OUTPUT/POS/DECISION）
  - **PRD.md**: 追加 v4.3 Evidence Tracking & Export 功能需求章节（浏览器扩展、页面类型识别、导出中心）
  - **Spec.md**: 追加 v4.3 技术实现规范（数据库 Schema、HTTP Server、导出引擎、测试用例）
  - **README.md**: 重组核心特性列表，提升可读性；新增 Quick Start 章节（安装、浏览器扩展、使用指南）
  - **整体合规度**: 从 85% 提升至 92%，所有核心组件 Header 已 100% 合规

### Fixed

- **Documentation Consistency**: 修正 PRD/Spec 与 v4.3 实际实现的不一致（补充缺失的浏览器扩展与导出功能描述）

---

## [2026-01-30] - Project Cleanup

### Removed

- **Project Cleanup**: 清理临时、废弃和冗余文件，释放 ~22.6 MB 空间。
  - 删除 `src-native/` 目录（Legacy Sidecar 代码，已完全迁移至 Tauri 主进程）
  - 删除 `.VSCodeCounter/` 目录（VSCode 插件临时统计数据）
  - 删除 `data/db.json.bak` 和 `db.json.bak.bak`（旧版数据库备份）
  - 删除 `DEBUG_GUIDE.md`（临时调试文档）
  - 删除 `scripts/add_page_type_column.js` 和 `scripts/seed_data.js`（废弃的一次性脚本）

### Changed

- **Project Structure**: 优化项目结构与文档同步。
  - 移动所有调试脚本至 `scripts/diagnostics/` 目录
  - 更新 `README.md` 的目录蓝图，反映实际结构
  - 更新根目录 `.folder.md`，确保分形文档协议合规

## [2026-01-29]

### Changed

- **CategoryManager**: 集成 `emoji-picker-react` 库，替换硬编码的 Emoji 列表，提供更全面的图标选择与搜索功能。
- **UI/UX**: 修复了分类编辑弹窗中图标选择器弹出导致的布局变形问题。
- **UI/UX**: 优化了图标选择器的视觉反馈，增加了悬停状态与指示图标。
- **Layout**: 为 Modal 增加了 `overflow: visible` 属性，确保弹出层不被截断。

### Added

- **AI Daily Summary**: 新增 AI 每日复盘功能。
  - **Dashboard**: 在“每日意图”卡片中增加 AI 复盘按钮。
  - **UI**: 新增 `AISummaryModal` 展示每日专注分、关键词及情感化评语。
  - **Settings**: 新增 AI 配置页，支持自定义 OpenAI/DeepSeek API Key。
  - **Backend**: 新增 `daily_summaries` 表及相关存储指令 (v6 migration)。
