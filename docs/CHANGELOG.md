# Changelog

## [4.4.0] - Planned
### Added
- **Smart Review (智能复盘)**: 引入 "Plan vs. Actual" 闭环机制。
- **Daily Intent**: 支持输入“每日意图”，与实际行为进行对比。
- **Auto-Categorization**: 基于规则引擎的自动归类系统，支持“越用越准”的即时纠错。
- **AI Prompter**: 一键生成“复盘 Prompt”，支持手动分析。

## [4.2.0] - 2026-01-23
### Added
- **Internationalization (i18n)**: 实现了全量多语言适配，支持中英文一键切换。
- **Settings Refactor**: 重构设置中心，分离常规、行为、数据、关于模块。
- **Web Tracking**: 实装 Chrome/Edge 浏览器精确追踪 (URL/Title)。
- **System Integration**: 
    - 系统托盘 (Tray Icon) 与后台运行支持。
    - 开机自启 (Auto-start) 功能。

### Fixed
- **Charts i18n**: 修复统计图表日期标签不跟随语言切换的问题。
- **Hardcoded Strings**: 清理 UI 硬编码文本。

## [4.1.1] - 2026-01-18
### Fixed
- **UI Layout**: 修复统计页面 Header 与窗口控制按钮重叠问题。

## [4.0.0] - 2026-01-09
### Major
- **Omni-Tracking**: 数据架构升级，支持 Web 精确追踪字段。
- **Data Import**: 上线历史数据导入工具 (CSV/JSON/Excel)。

## [3.9.0] - 2026-01-04
### Added
- **E-Ink UI**: 全新电子墨水设计语言 (Neo-brutalism)。
- **Font**: 集成 Noto Sans SC 与 JetBrains Mono。

## [3.1.0] - 2026-01-04
### Fixed
- **Memory Leak**: 修复长期运行后的内存泄漏问题 (Visibility Pause)。
- **Performance**: 优化 DB 写入缓冲策略 (Buffered Writing)。

## [3.0.0] - Reference
- **Archived**: 旧版独立 Sidecar 归档。
