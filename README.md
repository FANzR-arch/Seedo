# Seedo · 时间种子

> **点滴记录，皆为成长的养分。**  
> Seedo 是一款极简的电脑使用时长追踪工具，旨在帮助独立开发者和终身学习者复盘时间，找回专注。

## 🔭 Vision

- **北极星指标**：**每日既定意图达成率**。我们不制造时长焦虑，只关注你是否度过了“有意识”的一天。
- **商业模式**：**Freemium (买断制)**。核心功能免费，高级能力付费，永远不需要账号，数据永远属于你。
- **核心体验**：**全息追踪 + 电子墨水美学**。用最精准的数据（URL级），呈现最安静的报表。

---

## 🚀 当前阶段 (Current Stage)

- **版本 (Version)**: v4.3.1 (Refactor & Governance)
- **聚焦 (Focus)**: 模块化重构、分形文档治理与多维统计增强
- **状态 (Status)**:
  - [x] **Core**: 瘦身后的组件化 Dashboard 与 Statistics
  - [x] **Architecture**: 解析为 Header/Cards/Charts/Table 的分形结构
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
- **通信协议**：Tauri IPC (Invoke/Event) + HTTP Server (Browser Extension)
- **用户界面**：React + Recharts (E-Ink Theme)

---

## 🚀 Quick Start

### 安装

1. **下载安装包**：
   - 前往 [Releases](../../releases) 下载最新版 Windows 安装包 (`.msi`)
   - 双击安装，按提示完成

2. **首次启动**：
   - 应用会自动初始化数据库 (`%APPDATA%/com.seedo.desktop/seedo.db`)
   - 后台采集器立即开始工作，无需任何配置

### 可选：安装浏览器扩展（推荐）

> 💡 扩展可精确追踪网页 URL 与页面类型，大幅提升数据价值。

1. 打开 Chrome/Edge，进入 `chrome://extensions/`
2. 启用右上角"开发者模式"
3. 点击"加载已解压的扩展程序"，选择 `apps/extension/` 目录
4. 扩展启用后，浏览器活动将自动同步到 Seedo

### 开始使用

- **查看今日数据**：启动后默认显示 Dashboard，实时更新
- **设置分类**：右键点击活动列表中的任意应用 → "分类为..." → 选择分类
- **导出报告**：进入"设置" → "导出中心" → 选择时间范围与格式 → 下载或复制 AI Prompt
- **AI 复盘**：在 Dashboard 顶部"每日意图"区域输入今日计划 → 点击右侧"生成复盘"按钮

### 开发者本地运行

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 构建生产版本
npm run build
```

---

## 🎨 核心特性 (Features)

### 📊 智能追踪与分析

- **精确到秒的活动记录**：自动捕获应用切换、窗口标题与 URL（需浏览器扩展）
- **页面类型识别**：区分视频、课程、文章、社交等不同浏览行为
- **多维度统计视图**：按天/周/月/年回溯，支持分类饼图、热力图与趋势分析
- **AI 每日复盘**：对比意图与实际行为，生成专注分数与关键词（支持 OpenAI/DeepSeek 等）

### 🎨 电子墨水美学 (E-Ink Inspired)

- **功能性配色**：橄榄绿/陶土色/纸白色主题，深浅模式一键切换
- **Neubrutalism 设计语言**：极简边框、高对比度、零噪音
- **自适应图标系统**：本地提取 → 网络库 → Emoji，100% 视觉覆盖

### 📤 数据主权与导出

- **多格式导出**：CSV (Excel 友好) / JSON (开发者) / Markdown (AI 报告)
- **AI Prompt 库**：内置日报/周报/深度分析模板，一键生成可直接投喂 ChatGPT 的数据包
- **隐私脱敏**：导出时可选自动过滤敏感 URL 与标题

### 🔧 人性化交互

- **智能离线补录**：离席超时自动询问去向，支持快速打标签
- **右键快速分类**：活动列表直接右键修改分类，历史数据自动重算
- **零配置上手**：内置 50+ 常用应用预设规则，开箱即用

## 📁 目录蓝图

- `/apps/desktop`: **[Tauri Core]** 主进程大脑，集成 Rust 采集器 (Collector) 与 HTTP Server。
- `/apps/webui`: **[Frontend]** 渲染进程皮肤，包含 Dashboard, Settings 等 React 组件。
- `/apps/extension`: **[Browser Extension]** Chrome/Edge 浏览器扩展，采集网页活动数据。
- `/scripts`: 工具箱，含 Build 脚本、诊断工具与数据迁移工具。
- `/docs`: 精确同步的 PRD、Spec 与 API 文档。
- `/UXdesign`: **[Assets]** 设计资源与素材文件。
- `/data`: **[Config]** 用户分类配置、离线标记等本地配置文件（运行时数据在 AppData）。

## 📜 决策记录 (Decision Records)

- **[DR-001] 异步追踪架构**：底层 Monitor 改为非阻塞 Spawn 消息管道模式，彻底解决 UI 卡顿。
- **[DR-002] 事件驱动同步**：弃用传统轮询，仅在窗口焦点切换时触发打点。
- **[DR-003] 三级图标回退**：本地缓存 > 网络库 > 首字母，确保 100% 视觉覆盖。
- **[DR-004] 独立设置分层**：引入 `settings.js` 管理非业务配置，解耦数据交互。
- **[DR-005] 批量导入策略**：采用复合键 (`process_time_duration`) 进行 O(1) 查重，支持万级数据秒级导入。
