# Seedo v2

Seedo is a local-first Windows desktop time-tracking app with AI review. The desktop app records active app and window activity, the browser extension reports page context over `http://127.0.0.1:16123/activity`, and the primary dataset stays in a local SQLite database.

## Current Repo Status

- Current repo version: `4.3.4`
- Stable in the current tree:
  - desktop activity tracking and time aggregation
  - browser extension sidecar for `url`, `title`, `favicon`, `pageType`, `timestamp`
  - category management, offline tags, daily intent, AI summary
  - export center, classification bundle import/export, SQLite backup
- Explicitly not available in the current desktop build:
  - full history import
  - built-in auto updater
  - Excel/XLSX data export or import

## Actual Capability Matrix

- Raw export `event`: `csv`, `json`
- Raw export `segment`: `json`
- Report export `doc`: `markdown`
- Classification bundle import/export: available
- SQLite backup: available
- History import: unavailable and should fail clearly

## Repository Layout

- `apps/desktop`: Tauri + Rust desktop backend
- `apps/webui`: React dashboard and settings UI
- `apps/landing-page`: marketing site
- `apps/extension`: Chrome/Edge extension for browser-side activity
- `docs/`: project documentation
- `artifacts/`: audit outputs and generated reports
- `scripts/`: diagnostics, maintenance, migration, and helper scripts

## Local Agent integration

Settings → Local Agent enables authenticated, loopback-only time data access for Claude Code and Codex.
The bundled `seedo` skill reads time data, while `agent-worklog` optionally syncs timestamp-based Agent activity into a separate timeline.
`worklog-report` uses these values for daily and weekly reports. Read access, write-back and Agent work recording each default to disabled.
Installation and troubleshooting are in [the Agent toolkit guide](integrations/agent-kit/README.md).

## Data and Runtime Notes

- Desktop database path: `%APPDATA%/com.seedo.desktop/seedo.db`
- Backup output path: `%APPDATA%/com.seedo.desktop/backups/*.sqlite3`
- Extension endpoint: `POST http://127.0.0.1:16123/activity`
- AI mode is BYOK only; the project does not ship hosted user API keys

## Development

```bash
npm install
npm run dev:web
npm run dev:landing
npm run dev:desktop
npm run build --workspace=seedo-webui
npm run build --workspace=seedo-landing-page
cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml
```

- `cargo tauri dev` fails with "no such command" because the Tauri CLI is an npm dependency here; run `npm run dev` (= `dev:desktop`) from the repo root.
- If port 3000 is busy, a Vite process from an earlier run is still alive; stop it first.
- The browser preview (`dev:web`) has no desktop backend, so all numbers are 0. That is expected.

## Documentation Guide

- `项目说明.md`: current project overview, functionality guide, usage guide, data paths, and known limitations
