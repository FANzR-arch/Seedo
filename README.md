<!--
[INPUT]  ：Project Goals, Architecture, Build Scripts
[OUTPUT] ：Project Root Document
[POS]    ：ROOT/README.md
[DECISION]：作为项目的 Single Source of Truth，包含快速上手、架构全景与核心协议
-->

# Seedo v4.3.2 - 时间种子 🌱

> **定位**：基于新野性主义 (Neubrutalism) 设计的本地优先时间追踪与 AI 深度复盘工具。
> **Slogan**: 让每一颗时间种子都开出花来。



---

## 🌟 核心特性 (Key Features)

*   🔮 **每日意图 (Pre-commit)**: 每天开始前设定目标，以此为基准进行复盘。
*   🕵️ **自动追踪 (Auto-Tracking)**: 智能记录应用使用时长、窗口标题与网站访问 (需扩展)。
*   🧠 **AI 毒舌复盘**: 基于 OpenAI/DeepSeek 的每日智能总结，一针见血指出摸鱼时刻。
*   📊 **新野性 UI**: 高对比度、粗边框、E-Ink 风格配色，支持深色模式。
*   🔒 **绝对隐私**: 所有数据存储在本地 SQLite，API Key 仅本地保存。
*   📥 **导出中心**: 支持 CSV/JSON/Excel/Markdown 全格式导出。

---

## 🏗️ 工程架构 (Monorepo)

本项目采用 Monorepo 结构管理，确保多端一致性。

| 目录 | 类型 | 说明 |
| :--- | :--- | :--- |
| `/apps/desktop` | **Rust + Tauri** | 跨平台桌面客户端核心，负责系统级采集与本地数据库管理。 |
| `/apps/webui` | **React SPA** | 此 Webview 同时服务于桌面端 UI 和 Web 预览版，包含仪表盘与设置页。 |
| `/apps/extension` | **Chrome Ext** | 浏览器伴侣扩展，负责将当前 URL 上报给桌面端 (Localhost HTTP)。 |
| `/apps/landing` | **Astro/React** | 官方营销落地页。 |
| `/docs` | **Markdown** | 包含 PRD, Spec, 架构图及复盘报告。 |
| `/scripts` | **Node/Shell** | 自动化构建、数据迁移与诊断脚本。 |

---

## 🚀 快速开始 (Quick Start)

### 前置要求
- Node.js >= 18
- Rust (最新稳定版)
- VS Code (推荐插件: Tailwind CSS, Prettier)

### 1. 开发桌面端 (Desktop)
启动 Tauri 主进程与前端热更新：
```bash
npm run dev:desktop
```
_(首次运行会自动编译 Rust 依赖，可能需要几分钟)_

### 2. 开发官网 (Landing Page)
```bash
npm run dev:landing
```

### 3. 构建发布 (Build)
生成 Windows 安装包 (.exe/.msi)：
```bash
npm run build
```

---

## 📜 核心协议 (Fractal Protocol)

本项目遵循 **Antigravity Rules** 分形管理协议：

1.  **分形文档**: 每个目录必须包含 `.folder.md` 说明其职责。
2.  **三段式交付**: 任何变更必须满足 MVP (可用)、理解 (可解释)、决策 (可选路)。
3.  **零配置启动**: 用户安装即用，无需繁琐的环境变量配置。

---

## 🤝 贡献指南

1.  请使用 `/smart-commit` 工作流提交代码，确保 Commit Message 规范。
2.  重大功能变更请先更新 `docs/features/` 下的 Spec 草稿。

---

© 2026 Seedo Studio. Designed with ❤️ by Antigravity & Phil.
