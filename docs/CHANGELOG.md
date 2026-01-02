# Changelog

## [3.0.0] - In Progress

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
