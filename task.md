# Task Checklist: Seedo v4.4 (Smart Review)

## Phase 1: Database & Backend Core
- [ ] **Schema Migration**
    - [ ] Create `daily_plans` table migration script.
    - [ ] Create `attribution_rules` table migration script.
    - [ ] Run migration and verify `seedo.db` schema.
- [ ] **Rust Commands (Plans)**
    - [ ] Implement `save_daily_plan` command.
    - [ ] Implement `get_daily_plan` command.
- [ ] **Rust Commands (Rules)**
    - [ ] Implement `create_rule`, `update_rule`, `delete_rule`, `get_rules` commands.
    - [ ] Implement `CategoryStats` calculation logic with rule matching (in-memory aggregation).
    - [ ] Expose `get_stats_with_attribution` command.

## Phase 2: Frontend - Daily Intent
- [ ] **UI Component: PlanInput**
    - [ ] Create `DailyIntentWidget` in Dashboard header.
    - [ ] Implement autosave or "Press Enter to Save" logic.
    - [ ] Connect to `save_daily_plan` / `get_daily_plan` IPC.

## Phase 3: Frontend - Smart Attribution
- [ ] **Rule Management UI**
    - [ ] Create "Rules & Categories" Settings page (CRUD).
- [ ] **Timeline Integration**
    - [ ] Update timeline visualization to use `get_stats_with_attribution`.
    - [ ] Implement Context Menu on timeline items: "Change Category" -> Opens Rule Creator Modal.
    - [ ] Implement Rule Creator Modal (Input keyword, Select Category).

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
