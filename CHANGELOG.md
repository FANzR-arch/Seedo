# CHANGELOG

## [2026-01-29]

### Changed
- **CategoryManager**: 集成 `emoji-picker-react` 库，替换硬编码的 Emoji 列表，提供更全面的图标选择与搜索功能。
- **UI/UX**: 修复了分类编辑弹窗中图标选择器弹出导致的布局变形问题。
- **UI/UX**: 优化了图标选择器的视觉反馈，增加了悬停状态与指示图标。
- **Layout**: 为 Modal 增加了 `overflow: visible` 属性，确保弹出层不被截断。
