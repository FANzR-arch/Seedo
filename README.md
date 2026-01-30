# Seedo · 时间种子

> **点滴记录，皆为成长的养分。**  
> Seedo 是一款极简的电脑使用时长追踪工具，旨在帮助独立开发者和终身学习者复盘时间，找回专注。


---

## 🚀 当前阶段 (Current Stage)
- **版本 (Version)**: v4.3 (Evidence Tracking & Export)
- **聚焦 (Focus)**: 行为证据链、导出中心与数据可解释性
- **状态 (Status)**: 
    - [x] **Core**: Tauri 2 + React Monorepo 架构
    - [x] **Backend**: Rust 采集器 + SQLite 存储
    - [x] **P0 行为证据链**: 应用/窗口/URL 完整追踪 (Auto-Media 增强)
    - [x] **P0 导出中心**: 支持 CSV/JSON/Markdown 导出 (v4.3)
    - [x] **P0 网站追踪**: Chrome/Edge 精确 URL 采集
    - [x] **P1 国际化**: 中英文热切换
    - [x] **P1 任务化归因**: 后端聚合引擎 + 前端规则管理界面 (Category-Based)
    - [x] **P2 本地/云端 AI 分析**: v1 (Context Aware Daily Review)

---

## 🌟 核心信条
1. **证据优先**：记录尽可能真实、可核验的行为线索，避免凭空“猜测”。
2. **可控交付**：数据默认本地，通过“导出”将价值交还给用户；AI 只是可选的增强。
3. **分形文档**：遵循 Antigravity Rules，文档与代码同步演进。

## 🛠️ 技术架构
- **系统层**：Tauri v2 (Rust Core)
- **追踪引擎**：Rust Native Collector (High Performance)
- **存储中心**：SQLite (Local Database)
- **通信协议**：Tauri IPC (Invoke/Event)
- **用户界面**：React + Recharts (E-Ink Theme)

## 🎨 特性概览 (Features)
- **电子墨水美学 (E-Ink)**：
  - 橄榄绿/陶土色/纸白色的功能性配色。
  - 极简边框与高可读性字体。
- **智能离线补录**：
  - 自动检测离座行为，归来时智能询问去向。
- **无缝数据迁移**：
  - 兼容 Seedo 历史数据一键导入。
  - **自适应图标中心**：
  - **智能提取**：自动抓取当前应用图标。
  - **Emoji 增强**：集成全量 Emoji 库，支持搜索与自定义上传。
  - **高级配色**：内置莫兰迪/种子品牌色系，支持界面深度联动。
  - **网络兜底**：集成 50+ 常用应用标准图标。
- **全能仪表盘与统计**：
  - **多维切换**：按天、周、月、年精准回溯。
  - **独立统计页**：深度分析应用使用习惯。

## 📁 目录蓝图
- `/apps/desktop`: **[Tauri Core]** 主进程大脑，集成 Rust 采集器 (Collector) 与 HTTP Server。
- `/apps/webui`: **[Frontend]** 渲染进程皮肤，包含 Dashboard, Settings 等 React 组件。
- `/src-native`: **[Legacy/Reference]** 旧版独立 Sidecar 代码（已迁移至 Tauri 主进程）。
- `/scripts`: 工具箱，含 Build 脚本、数据迁移工具等。
- `/docs`: 精确同步的 PRD、Spec 与 API 文档。
- `/UXdesign`: **[Assets]** 设计资源与素材文件。
- `/userdata`: **[Data]** 用户本地数据与偏好设置。

## 📜 决策记录 (Decision Records)
- **[DR-001] 异步追踪架构**：底层 Monitor 改为非阻塞 Spawn 消息管道模式，彻底解决 UI 卡顿。
- **[DR-002] 事件驱动同步**：弃用传统轮询，仅在窗口焦点切换时触发打点。
- **[DR-003] 三级图标回退**：本地缓存 > 网络库 > 首字母，确保 100% 视觉覆盖。
- **[DR-004] 独立设置分层**：引入 `settings.js` 管理非业务配置，解耦数据交互。
- **[DR-005] 批量导入策略**：采用复合键 (`process_time_duration`) 进行 O(1) 查重，支持万级数据秒级导入。
