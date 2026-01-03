# Changelog

## [3.9.0] - In Progress (Phase 9)
### Focus
- **Topic**: Functionality Alignment & UX Refactoring
- **Active Tasks**:
    - [WIP] Settings UI Pagination Refactor
    - [WIP] Statistics Page Enhancement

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
