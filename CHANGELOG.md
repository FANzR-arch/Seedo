# CHANGELOG

## [2026-01-29]

### Changed
- **CategoryManager**: 集成 `emoji-picker-react` 库，替换硬编码的 Emoji 列表，提供更全面的图标选择与搜索功能。
- **UI/UX**: 修复了分类编辑弹窗中图标选择器弹出导致的布局变形问题。
- **UI/UX**: 优化了图标选择器的视觉反馈，增加了悬停状态与指示图标。
- **Layout**: 为 Modal 增加了 `overflow: visible` 属性，确保弹出层不被截断。

### Added
- **AI Daily Summary**: 新增 AI 每日复盘功能。
    - **Dashboard**: 在“每日意图”卡片中增加 AI 复盘按钮。
    - **UI**: 新增 `AISummaryModal` 展示每日专注分、关键词及情感化评语。
    - **Settings**: 新增 AI 配置页，支持自定义 OpenAI/DeepSeek API Key。
    - **Backend**: 新增 `daily_summaries` 表及相关存储指令 (v6 migration)。
