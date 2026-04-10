# Seedo v2 Audit and Regression Checklist

> Effective version: `v4.3.4`
> Updated: `2026-03-24`

This checklist reflects the current repository state. It should be used for audit passes and release regression, not as a wishlist for future features.

## 1. Build Baseline

- [ ] `npm run build --workspace=seedo-webui`
- [ ] `npm run build --workspace=seedo-landing-page`
- [ ] `cargo check --manifest-path apps/desktop/src-tauri/Cargo.toml`
- [ ] Confirm no accidental edits under `apps/desktop/src-tauri/gen/schemas/*.json`

## 2. Desktop Core

- [ ] Desktop app starts without panic and Dashboard renders
- [ ] Today view refreshes after date or range changes
- [ ] Active app tracking continues writing usable `events`
- [ ] AFK / offline activity flow still creates valid offline records
- [ ] Category deletion also cleans related `task_rules`

## 3. Settings and Data

- [ ] Settings page reads `app_settings` and `ai_config` from backend storage
- [ ] Auto-start toggle updates the effective OS auto-start state
- [ ] Backup button creates a `.sqlite3` file under `%APPDATA%/com.seedo.desktop/backups`
- [ ] History import entry shows "unavailable" instead of pretending success
- [ ] Category template export/import still round-trips `categories`, `category_rules`, and `offline_tags`

## 4. Export Center

- [ ] Report mode exports Markdown only
- [ ] Event export supports only `CSV` and `JSON`
- [ ] Segment export supports only `JSON`
- [ ] Unsupported format combinations are blocked or fail clearly
- [ ] Privacy redact mode removes sensitive title/URL text from exports

## 5. Extension Contract

- [ ] Extension can reach `127.0.0.1:16123`
- [ ] `/activity` payload contains `url`, `title`, optional `favicon`, optional `pageType`, optional `timestamp`
- [ ] Local HTTP server updates shared browser state from incoming payloads

## 6. Explicit Limits

- [ ] Docs do not claim full history import is available
- [ ] Docs do not claim Excel/XLSX export or import exists
- [ ] Docs do not claim the auto updater is currently enabled
- [ ] Any unverified desktop-only flow is marked as unverified, not assumed passed
