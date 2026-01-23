# Changelog

## [4.2.0] - 2026-01-23
### Added
- **Internationalization (i18n)**: 实现了全量多语言适配，支持中英文一键切换，涵盖所有视图、设置项及图表标签。
- **Settings Refactor**: 重构设置中心为模块化架构（常规、行为、数据、关于），显著提升可维护性与扩展性。

### Fixed
- **Charts i18n**: 修复了 Statistics 统计页与 Dashboard 概览页中图表 X 轴标签（月份、星期）在切换语言后仍显示中文的问题。
- **Hardcoded Strings**: 彻底清理了统计热力图图例、雷达图分类及数据统计卡片中的硬编码中文文本。
- **i18n Sync**: 实现了翻译字典 (Locales) 与 UI 组件的实时联动，确保界面文字转换零延迟。

<br>

## [4.1.1] - 2026-01-18
### Fixed
- **UI Layout**: 修复统计页面 (Statistics) Header 栏按钮与系统窗口控制按钮（最小化/关闭）重叠的问题。
- **Visual**: 优化统计页面操作栏布局，移除右侧冗余边距，实现与内容卡片边缘的完美右对齐。

### Docs
- **Status**: 标记 README 中 "P0: 完整统计分析" 为完成状态。

## [3.9.1] - 2026-01-16
### Changed
- **Settings**: 更新“关于”页面的 GitHub 链接，指向项目的开源仓库。

## [4.2.0-planned-interaction]
- **feat(ux)**: 引入 "Apple-style" 动效系统 (Spring Physics, Blur)。
- **tech(frontend)**: 计划引入 `framer-motion` 作为动效引擎。
- **feat(ui)**: 优化模态对话框与路由切换的视觉体验。

## [4.1.0-planned]
- **feat(viz)**: 仪表盘对接 Rust 数据，支持"聚焦刷新"。
- **feat(data)**: 启动自动迁移旧版 JSON 数据至 SQLite。
- **feat(privacy)**: 黑名单模式记录完整 Window Title 和 URL。

## [4.0.0-draft] - 2026-01-09
### Planned (Documentation Locked)
- **全域数据追踪 (Omni-Tracking)**:
    - [New] **Web Precision**: 浏览器 (Chrome/Edge) 域名+标题级追踪。
    - [New] **Privacy Shield**: 支持敏感词/域名黑名单（如 Bank, Pay），自动脱敏记录。
- **智能洞察 (AI Insights)**:
    - [New] **Cloud Weekly Report**: 基于 DeepSeek API (Optional) 的周报生成。
- **目标系统 (Goal System)**:
    - [New] **Anti-Addiction**: “限制型”目标（如游戏 < 5h），超时强提醒。
    - [New] **Investment**: “投入型”目标（如开发 > 40h），可视化进度。
- **数据互联**:
    - [Update] 确定本地无限存储策略。
    - [Update] 确认暂无移动端计划。

### Notes
- PRD & Spec 已更新至 v4.0。
- 技术决策：Web 采用 UIAutomation；AI 采用云端 API (Opt-in)。


## [3.2] - 2026-01-04
### Added
- 本地化字体集成：引入思源黑体 (Noto Sans SC) 与 JetBrains Mono (Numbers) 以提升 UI 美观度与易读性。

## [3.1] - 2026-01-04
### Fixed
- 严重内存泄漏修复：通过可见性轮询控制 (Visibility Pause)、静态图标缓存与 DB 紧凑模式，将长时间运行后的内存占用大幅降低。
- 概览页展示优化：实现了可配置的 Top Apps (1-5条) 与活动清单 (2-20条) 显示限制，并优化了窄卡片布局。

## [3.0.0-beta] - Performance & Visualization Update
### ⚡ Performance (性能优化)
- **Buffered Writing**: Implemented `db.js` async buffer, reducing disk I/O frequency to 60s intervals (previously real-time) to eliminate UI lag.
- **Smart Icon Extraction**: Added 3-second duration threshold for icon scraping to prevent resource spikes during rapid window switching.

### 📊 Visualization (可视化增强)
- **Statistics Page**:
    - [NEW] **Activity Heatmap**: Github-style yearly contribution graph.
    - [NEW] **Trend Analysis**: Hourly distribution bar charts.
    - [NEW] **Energy Radar**: Category balance radar chart.
- **Dashboard**:
    - [UI] **Segmented Control**: Refactored Time Range Switcher into a cohesive framed component (Neubrutalism style).
    - [UI] **Header Refactor**: Moved icons to global title bar and removed redundant internal hero cards.
    - [UI] **Tab Transitions**: Added smooth fade-and-slide animations when switching tabs.

## [3.1.0 - 3.8.0] - Completed Features
### Added
- **UI Architecture**: Neubrutalism Design System (Black/White high contrast, hard shadows).
- **Core System**:
    - Independent Date Picker.
    - Network Icon Fallback (50+ standard icons).
    - Settings Center Infrastructure.
- **Data Layer**:
    - JSON Database with caching.
    - Async Monitor (Spawn based) implementation.

## [3.0.0] - Archived (Phase 4)

### Added
- **Phase 4.1: Visual Assets**
    - [NEW] Implemented `get_icon.ps1` for auto-extracting .exe icons.
    - [NEW] Added local icon caching mechanism in `tracker.js`.
    - [UPDATE] Refactored `App.jsx` to prioritize cached icons.
- **Import/Export**
    - [NEW] Implemented `import_tai_data.js` for importing Tai ecosystem data.
    - [NEW] Data verification logic.

### Changed
- **Architecture**
    - Converted to Fractal Documentation structure.
    - Optimized `db.js` with in-memory caching.
