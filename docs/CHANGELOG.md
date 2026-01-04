# Changelog

## [4.0-planning] - 2026-01-05
### Planned
- **数据互联 (Data Interop)**:
    - 数据导入：支持从 Tai CSV/XLSX 导入历史数据，带去重逻辑
    - 数据导出：导出为 CSV/XLSX 格式，兼容 Excel 2019+
- **网站追踪 (Web Tracking)**:
    - 域名级别追踪（github.com, bilibili.com）
    - 3秒低频轮询，性能熔断机制
- **离线补偿 (Return Popup)**:
    - 离座>5分钟回归时弹窗
    - 自定义快捷标签（健身、手机、社交、灵感）
    - 15秒倒计时自动关闭
- **目标追踪 (Goal Tracking)**:
    - 每周/每月目标设置
    - Dashboard 进度卡片展示
    - 应用内轻量提醒

### Notes
- 基于用户访谈确定优先级：P0(数据导入) > P1(离线弹窗) > P2(网站追踪) > P3(数据导出) > P4(目标追踪)
- 预计工期：8周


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
