-- Seedo v4.4 Migration Script
-- Schema Version: 3
-- 1. daily_plans: Stores user's daily intent/plan
CREATE TABLE IF NOT EXISTS daily_plans (
    id TEXT PRIMARY KEY,          -- UUID
    date TEXT NOT NULL UNIQUE,    -- YYYY-MM-DD
    content TEXT,                 -- Markdown content
    status TEXT DEFAULT 'active', -- active, archived
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. attribution_rules: Stores auto-categorization rules
CREATE TABLE IF NOT EXISTS attribution_rules (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,           -- Rule name
    category TEXT NOT NULL,       -- Target category
    priority INTEGER DEFAULT 0,   -- Priority (higher = first match)
    match_criteria TEXT NOT NULL, -- JSON: { "app_name": "...", "title": "..." }
    is_system BOOLEAN DEFAULT 0,  -- System-defined rule
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
