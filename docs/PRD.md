<!--
[INPUT]  ：Feature Implementation (Export, AI, Extension)
[OUTPUT] ：Product Requirements Document (v4.3.2)
[POS]    ：docs/PRD.md
[DECISION]：明确区分 Core Features (Stable) 与 Future Plans (Draft)
-->

# Seedo v4.3.2 产品需求文档 (PRD)

> **版本**：v4.3.2 (Released)
> **日期**：2026-02-11
> **类型**：Product Requirements Document (Stable)

## 1. 产品核心价值 (Core Value)

**Seedo (时间种子)** 是一款本地优先、零配置启动的时间追踪与管理工具。它通过多模态感知（应用、窗口、URL）构建“行为证据链”，对比“每日意图”与“实际行为”，帮助用户通过 AI 复盘实现自我成长。

**核心功能**：
1.  **自动追踪 (Auto-Tracking)**: 读取窗口标题、进程名与 URL（需扩展）。
2.  **每日意图 (Pre-commit)**: 每日开始前输入今日目标。
3.  **智能分类 (Smart Categorization)**: 基于规则与 AI 推断（如“VScode”->“开发”）。
4.  **AI 每日复盘 (AI Review)**: 本地化 AI 分析，生成“毒舌”或“鼓励”式评价。
5.  **离线补录 (Offline Activity)**: 自动检测离开状态并支持回归后的行为标记。
6.  **导出中心 (Export Center)**: 支持 CSV/JSON/Excel 格式导出，满足高级数据分析需求。

## 2. 核心模块与特性清单

### 2.1 仪表盘与可视化 (Dashboard)
- **Status**: ✅ Implemented
- **Summary**: 使用 ECharts 渲染动态时间分布，支持按日/周/月/年切换。采用新野性主义 (Neubrutalism) 设计风格，支持深色模式。
- **Key Features**:
  - **StatsCards**: 核心数据卡片（总时长、专注度、摸鱼时长、偏移度）。
  - **ActivityTable**: 详细的时间段流水记录，支持右键修改分类。
  - **AFK Popup**: 离座回归弹窗，快速补录离线行为。

### 2.2 浏览器扩展 (Browser Extension)
- **Status**: ✅ Implemented (v1.0.0)
- **Summary**: 解决 Windows 应用无法直接读取浏览器 URL 的问题。此扩展作为 Sidecar，通 HTTP 本地服务器向主程序汇报当前 URL。
- **Privacy**: 仅在 Localhost 通信，不上传云端。

### 2.3 AI 每日复盘 (AI Daily Review)
- **Status**: ✅ Implemented (v2.0)
- **Summary**: 
  - **Prompt Engineering**: 内置“毒舌教练”与“温柔助理”两种人设。
  - **BYOK (Bring Your Own Key)**: 支持 OpenAI / DeepSeek API。
  - **Output**: 生成每日评分、关键词云及行动建议。

### 2.4 导出中心 (Export Center)
- **Status**: ✅ Implemented (v1.0)
- **Summary**: 满足量化自我 (Quantified Self) 用户的需求。
- **Formats**: 
  - **Excel**: 适合手动分析。
  - **JSON**: 适合导入其他系统。
  - **CSV**: 通用格式。
  - **Markdown**: 适合导入 Obsidian/Notion。

### 2.5 系统与设置
- **Status**: ✅ Implemented
- **Features**:
  - **开机自启**: Windows 注册表集成。
  - **托盘常驻**: 最小化至托盘，静默运行。
  - **自动更新**: (Planned: v4.4)

## 3. 技术约束与性能 (Constraints)

1.  **本地优先 (Local-First)**: 所有数据存储在 `%APPDATA%/com.seedo.desktop/seedo.db` (SQLite)。
2.  **资源占用**: 
    - 内存: < 150MB (Webview2 shared).
    - CPU: < 1% (Idle).
3.  **系统兼容**: Windows 10/11 x64。

## 4. 后续规划 (Roadmap)

- **v4.4 (Next)**: 自动更新 (Auto-Updater) 与代码签名。
- **v4.5**: 历史复盘日历 (History Calendar) - *See `features/PRD_History_Calendar_draft.md`*
