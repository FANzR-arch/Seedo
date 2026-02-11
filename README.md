# Seedo v4.3.2 - 让每一颗时间种子都开出花来

> **定位**：基于新野性主义 (Neubrutalism) 设计的极简时间记录与 AI 深度复盘工具。

---

## 🏗️ 工程架构 (Monorepo)

本项目采用 Monorepo 结构管理，确保桌面端、网页端与官网的视觉风格高度统一。

- `/apps/desktop`: Tauri + React 构建的跨平台桌面客户端
- `/apps/webui`: 核心业务 UI 内容 (Shared)
- `/apps/landing-page`: Vite + React 构建的官方展示官网 (Neubrutalism Style)
- `/docs`: 产品路线图、市场策略与文案存档

---

## 🚀 快速开始

### 官网开发
```bash
npm run dev:landing
```
打开 [http://localhost:5201](http://localhost:5201) 预览官网。

---

## 📜 核心约束 (Fractal Protocol)

1. **分形文档**：每个文件夹必须包含 `.folder.md` 说明。
2. **视觉统一**：所有 UI 遵循新野性主义审美（粗边框、高饱和度对比、硬边投影）。
3. **隐私优先**：本地 SQLite 存储，AI 复盘可选大模型（豆包/DeepSeek）。

---

© 2026 Seedo Studio. Designed with Love.
