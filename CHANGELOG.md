# CHANGELOG

## [4.4.0] - Unreleased

### Added

- Authenticated local Agent API with strict input validation, privacy settings, token rotation and in-memory access history.
- Local Agent settings, a standalone Seedo skill, CLI, and ownership-aware installers.
- Independent Agent session storage and work intervals, synchronized by agent-worklog over loopback HTTP.
- Agent dashboard card, session list, timeline, history summary, AI context and redacted export support.
- Explicitly enabled intention and review write-back with server-side scoring and cross-language parity tests.
- Optional Seedo time data in worklog-report, with graceful fallback when Seedo is unavailable.

### Internal

- SQLite WAL mode and a three-second busy timeout support concurrent collectors and local API requests.
- Product version files remain at 4.3.4 pending the release decision.

## [4.3.4] - 2026-03-24

### Fixed

- Category rule CRUD now persists through `task_rules`, which matches the table used by the aggregation pipeline.
- Deleting a category now also removes related `task_rules`.
- `create_backup` now creates a real SQLite backup file under the app data `backups/` directory.
- `import_data` no longer returns fake success. The current desktop build reports history import as unavailable.
- Settings now use one effective auto-start path: the UI writes `launch_at_startup`, and the backend applies the real `tauri_plugin_autostart` change.
- Data Settings and About pages were synced with the actual `v4.3.4` capability set.

### Docs

- Rewrote `README.md`, `CHECKLIST.md`, `docs/PRD.md`, `docs/db_schema.md`, and `docs/AUTO_UPDATER_FLOW.md` to match the current codebase.
- Cleaned `docs/` into source-of-truth docs plus `docs/research/` archival material.

## [4.3.3] - 2026-02-19

### Added

- AI request auto-retry
- Safe-mode fallback for AI summary generation
- Gemini native API path

### Fixed

- Auto-start reliability issues
- Doubao/OpenAI-compatible request handling
- AFK popup positioning across different screen sizes

## [4.3.2] - 2026-02-11

### Changed

- Dashboard and Statistics component refactor
- Landing page hero and interaction refresh
- Export Center and AI provider configuration expansion

### Fixed

- Dashboard/detail interaction consistency
- Gemini API compatibility

## [4.3.1] - 2026-02-10

### Changed

- AFK return popup visual and positioning refresh

## [4.3.0] - 2026-02-09

### Added

- AFK return popup
- Offline tags
- AI daily summary
- Export Center
