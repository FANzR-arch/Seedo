# Task Checklist: Seedo v4.4 (Smart Review)

## Phase 1: Database & Backend Core
- [x] **Schema Migration**
    - [x] Create `daily_plans` table migration script.
    - [x] Create `attribution_rules` table migration script.
    - [x] Run migration and verify `seedo.db` schema.
- [x] **Rust Commands (Plans)**
    - [x] Implement `save_daily_plan` command.
    - [x] Implement `get_daily_plan` command.
- [x] **Rust Commands (Rules)**
    - [x] Implement `create_rule`, `update_rule`, `delete_rule`, `get_rules` commands.
    - [x] Implement `CategoryStats` calculation logic with rule matching (in-memory aggregation).
    - [x] Expose `get_stats_with_attribution` command.

## Phase 2: Frontend - Daily Intent
- [x] **UI Component: PlanInput**
    - [x] Create `DailyIntentWidget` in Dashboard header.
    - [x] Implement autosave or "Press Enter to Save" logic.
    - [x] Connect to `save_daily_plan` / `get_daily_plan` IPC.

## Phase 3: Frontend - Smart Attribution
- [x] **Rule Management UI**
    - [x] Create "Rules & Categories" Settings page (CRUD).
    - [x] UI Refinement: Merge Rules & Categories (Modal, Left-click edit).
- [ ] **Timeline Integration**
    - [x] Update timeline visualization to use `get_stats_with_attribution`.
    - [ ] Implement Context Menu on timeline items: "Change Category" -> Opens Rule Creator Modal.
- [x] **Bug Fixes (2026-01-29)**
    - [x] Fix right-click category assignment failing (increased refresh delay).
    - [x] Fix missing app icons (corrected mock shim mapping).
    - [x] Fix activity list sorting instability (forced Sort by Duration).
    - [ ] Implement Rule Creator Modal (Input keyword, Select Category).
- [x] **Data Cleanup & Upgrade**
  - [x] Migrate legacy categories (En -> Zh).
  - [x] Expand color palette (Morandi/Macaroon).
  - [x] Auto-classify today's data instantly (Redirect API).

## Phase 4: AI Prompt & Polish
- [ ] **Prompt Generator**
    - [ ] Create "Generate AI Review" button.
    - [ ] Implement logic to format Plan + Stats into clipboard text.
- [ ] **UI Polish**
    - [ ] Ensure "E-Ink" aesthetic for new components.
    - [ ] Verify Internationalization (Translations).

## Phase 5: Verification
- [ ] **Manual Test**: Input plan, run simple app, tag it, generate prompt.
- [ ] **Performance Check**: Ensure Dashboard loads < 2s with 10 rules.
