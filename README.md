# Seedo · 时间种子

> **点滴记录，皆为成长的养分。**  
> Seedo 是一款极简的电脑使用时长追踪工具，旨在帮助独立开发者和终身学习者复盘时间，找回专注。


---

## 🚀 当前阶段 (Current Stage)
- **版本 (Version)**: v3.1 (Phase 6 Completed)
- **聚焦 (Focus)**: UI 2.0 (Neubrutalism) & 数据可视化
- **状态 (Status)**: 新拟态野兽派 UI 已实装，具备完整仪表盘与自定义分类功能。

---


## 🌟 核心信条
1. **隐私至上**：数据 100% 留在本地（`data/*.json`），永不上传。
2. **极低干扰**：Ghost Mode 设计，除托盘图标外无感运行。
3. **极简复盘**：晚上花 1 分钟，看清一天的时间流向。

## 🛠️ 技术架构
- **系统层**：Electron (v33+)
- **追踪引擎**：PowerShell Native Script (零依赖，纯原生) (Async Spawn)
- **存储中心**：JSON (Low-Code Friendly, 直接读写文本)
- **用户界面**：React + Recharts (Neubrutalism Style)

## 🎨 特性概览 (Features)
- **新拟态野兽派 UI**：黑白高对比、硬阴影、大圆角，兼顾复古与现代感。
- **全能仪表盘**：
  - **热力图/趋势图**：直观展示 24H 时间分布。
  - **精力雷达**：开发/工作/娱乐 多维精力值分析。
- **高度自定义**：
  - **分类管理**：自由创建分类 (e.g. "Reading", "Social") 并指定颜色。
  - **离线标签**：管理离座回归时的状态标签 (e.g. "Fitness", "Nap")。
- **多维度分析**：支持 今日/本周/本月/今年 视角的切换。

## 📁 目录蓝图
- `/electron`: 主进程大脑，负责监控、窗口与持久化 (含 `db.js` 扩展逻辑)。
- `/src`: 渲染进程皮肤，提供仪表盘与设置界面 (Dashboard, CategoryManager)。
- `/data`: **[核心数据]** 存放所有的本地 JSON 记录文件 (`db.json`, `categories.json`, `offline_tags.json`)。
- `/docs`: 开发过程中的 PRD、Spec 与变更记录。
- `/UXdesign`: **[用户资产]** 用户自定义的设计稿与素材。
- `/public/icons`: **[自定义图标]** 放应用图标 (如 `Code.exe.png`)，重启生效。

## 🚀 开发者上手
1. **环境准备**：确保安装了 Node.js。
2. **安装依赖**：
   ```bash
   npm install
   ```
3. **启动开发模式**：
   ```bash
   npm run dev
   ```

## 📜 决策记录 (Decision Records)
- 采用 **活跃窗口判定法**：多屏状态下仅记录最前方活跃的单一窗口。
- 引入 **异步追踪架构**：底层 Monitor 改为非阻塞 Spawn 模式，消除 UI 冻结。
- 设计 **Soft Brutalism 风格**：放弃传统极简，采用更有张力的视觉语言增强主要功能的辨识度。
- 引入 **Mock Data Generator**：保留用于生成开发测试数据 (`electron/mock_data_generator.js`)。
