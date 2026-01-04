# Changelog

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
