# Changelog

## [3.0.0-alpha] - 2026-01-02
### Added
- [Planning] 启动“生活记录仪”工作流，设计“回归弹窗”方案。
- [Planning] 确定数据互联方案，将支持 CSV/XLSX 导出并兼容 Tai 格式。
- [Planning] 确定 PowerShell 图标提取技术方案，实现图标自动化。
- [Audit] 完成全工程治理审计，补全了所有分形文档头部。

## [2.9.0] - 2026-01-01
### Added
- **Dynamic Charts**: 支持 Day/Week/Month/Year 四种时间维度的切换与趋势图展示。
- **Window Controls**: 自定义了最小化、最大化和关闭按钮，适配无边框窗口。
- **Icon Customization**: 支持读取 `/public/icons` 下的 PNG 图片作为应用图标。
- **Trend Logic**: 后端 `db.js` 新增聚合逻辑，返回适合图表渲染的时间序列数据。

### Changed
- **Performance**: 优化了数据拉取频率，非今日视图下减少刷新次数以节省性能。
- **Docs**: 更新了 README 和 PRD 以反映当前架构。

## [2.5.0] - 2026-01-01
### Added
- **Theme Engine**: 引入 "Natural/Soft" 主题系统，支持 Light/Dark 模式切换。
- **I18n**: 完整的中英文切换支持 (`locales.js`)。
- **TitleBar**: 独立的拖拽区域，解决了全窗口拖拽导致的交互冲突。

### Changed
- Refactored `App.jsx` layouts for better responsive behavior.

## [2.0.0] - 2025-12-31
### Added
- **Mock Data**: 测试数据注入功能 (Internal Tool)。
- **Visuals**: 引入 Recharts 替换原有纯 HTML 进度条。

## [1.0.0] - 2025-12-31
### Initial Release
- Core tracking functionality (PowerShell).
- Local JSON storage.
- Basic Dashboard.
