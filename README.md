# Seedo · 时间种子

> **点滴记录，皆为成长的养分。**  
> Seedo 是一款极简的电脑使用时长追踪工具，旨在帮助独立开发者和终身学习者复盘时间，找回专注。


---

## 🚀 当前阶段 (Current Stage)
- **版本 (Version)**: v4.2 (i18n & Settings Refactor)
- **聚焦 (Focus)**: 全量国际化支持与极简设置中心
- **状态 (Status)**: 
    - [x] **Core**: Tauri 2 + React Monorepo 架构搭建完成
    - [x] **Backend**: Rust 采集器 + SQLite 存储实现
    - [x] **Frontend**: 每日数据与活动列表展示修复
    - [x] **P0**: 完整统计分析（周/月/年）
    - [x] **P1**: 国际化适配 (i18n) - 中英文完美切换 (v4.2)
    - [x] **P1**: 设置中心重构 - 模块化解耦与翻译字典集成 (v4.2)
    - [x] **Fix**: icon修复 - 实现全路径采集与 DB Schema 升级 (v4.2.1)
    - [x] **P1 离线回归弹窗**: 实现闲置检测与活动补录 (v3.5)。
    - [x] **P2 UI 重构**: 实施 "E-Ink / Paper" 电子墨水主题，统一语义化配色与图标系统 (v3.9)。
    - [x] **P0 数据导入系统**: 支持 CSV/Excel 历史数据导入与智能去重 (v4.0)。
    - [x] **P1 托盘支持**: 已实现最小化至托盘与右键菜单。
    - [x] **P1 自动启动**: 已集成 tauri-plugin-autostart，支持开关机自启。
    - [x] **P0 网站追踪**: 已实现 Chrome/Edge 扩展 (Seedo Helper) + 本地 HTTP 聚合架构。
    - [ ] **P4 目标追踪**: (Planned)

---

## 🌟 核心信条
1. **隐私至上**：数据 100% 留在本地（`data/*.json`），永不上传。
2. **极低干扰**：Ghost Mode 设计，异步采集引擎，CPU 占用 < 1%。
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
  - **动态提取**：自动抓取当前应用图标。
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
