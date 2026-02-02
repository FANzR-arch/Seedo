<!--
[INPUT]  ：Table definitions, Index definitions
[OUTPUT] ：Database Schema Documentation
[POS]    ：docs/db_schema.md, Database Reference
[DECISION]：Use SQLite for local-first architecture to ensure 100% user privacy
-->
# Database Schema (SQLite)

## Connection

- **Path**: `app_data_dir/seedo.db`
- **Journal Mode**: WAL (Write-Ahead Logging) for concurrency.
- **Synchronous**: NORMAL (Balance between safety and speed).

## Tables

### `events`

Core table for all tracked activities (Desktop + Web).

| Column          | Type                              | Description                     |
| :-------------- | :-------------------------------- | :------------------------------ |
| `id`            | INTEGER PRIMARY KEY AUTOINCREMENT | Unique ID                       |
| `source`        | TEXT                              | 'desktop' \| 'web' \| 'offline' |
| `start_ts`      | INTEGER                           | Unix Timestamp (ms)             |
| `end_ts`        | INTEGER                           | Unix Timestamp (ms)             |
| `app_or_domain` | TEXT                              | 'Code.exe' or 'github.com'      |
| `title`         | TEXT                              | Window Title or Page Title      |
| `url`           | TEXT                              | Full URL (Web only)             |
| `is_redacted`   | INTEGER                           | 0 or 1 (Boolean)                |
| `created_at`    | INTEGER                           | Record creation time            |

## Indexes

For fast aggregation and queries.

1.  `idx_events_start_ts`: `(start_ts DESC)` - For range queries.
2.  `idx_events_source_start_ts`: `(source, start_ts DESC)` - For "Web Only" or "Desktop Only" views.
3.  `idx_events_app_domain_start_ts`: `(app_or_domain, start_ts DESC)` - For "Show history of this app".
