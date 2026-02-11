# Seedo v4.3.1 重构计划 — 代码拆分与文档对齐

> **日期**：2026-02-11
> **触发原因**：全量审计发现 8+ 文件超过规模红线，PRD/Spec 文档滞后
> **回滚基线**：Git commit `9a80e0f`（工作区干净）

---

## 总体原则

1. **每阶段独立可验证** — 每阶段完成后单独 commit，确保随时可回滚
2. **拆分不改逻辑** — 纯粹的结构性重组，不修改任何业务逻辑
3. **编译即验证** — Rust 拆分后用 `cargo build` 验证；前端拆分后用 `npm run dev:web` 验证
4. **文档先行** — 先对齐文档，再改代码

---

## 阶段一：文档对齐（低风险 · 预计 5 分钟）

### 目标
修正文档中过时的版本号，补充缺失的 `.folder.md`，更新成员清单。

### 变更清单

| # | 文件 | 操作 | 具体内容 |
|:--|:-----|:-----|:---------|
| 1.1 | `.folder.md`（根目录） | 更新 | README 版本 v4.3 → v4.3.1 |
| 1.2 | `RELEASE_CHECKLIST.md` | 更新 | 标题 v4.3 → v4.3.1；构建版本 v4.3.0 → v4.3.1 |
| 1.3 | `scripts/.folder.md` | 更新 | 补充缺失成员：audit_content.js, audit_i18n.js, convert_icon.ps1, show_data_location.js |
| 1.4 | `docs/.folder.md` | 更新 | 补充 QuickStart_v4.3.1.md, Marketing_Strategy.md |
| 1.5 | `docs/archive/.folder.md` | 新建 | 归档目录的文件夹说明 |
| 1.6 | `docs/src_excalidraw/.folder.md` | 新建 | Excalidraw 源文件目录说明 |
| 1.7 | `docs/src_mermaid/.folder.md` | 新建 | Mermaid 源文件目录说明 |

### 验证点
- [ ] 所有 `.folder.md` 内容准确
- [ ] 版本号全部统一为 v4.3.1

### 完成后
- `git add -A && git commit -m "docs: 文档对齐 v4.3.1 + 补充缺失 .folder.md"`

---

## 阶段二：Rust 后端 `db.rs` 拆分（中风险 · 预计 20 分钟）

### 目标
将 1,780 行的 `db.rs` 拆分为 8 个模块文件，每个 ≤ 300 行。

### 拆分方案

```
apps/desktop/src-tauri/src/
├── db/                    ← 新建目录
│   ├── mod.rs            ← 公共结构体 (Event, Segment, DailyPlan...) + re-export
│   ├── core.rs           ← DbManager::new, connect, init, seed_default_rules, seed_offline_tags
│   ├── events.rs         ← insert_events_batch, list_events, get_activities_by_date, get_activities_for_ai
│   ├── stats.rs          ← get_today_stats, get_stats_by_date, get_stats_by_range, get_heatmap_data
│   ├── aggregation.rs    ← aggregate_segments, match_rule, load_task_rules, save_segments
│   ├── review.rs         ← save_daily_plan, get_daily_plan, save_daily_summary, get_daily_summary, get_monthly_review_stats, get_daily_review_composite
│   ├── offline.rs        ← get_offline_tags, add/delete_offline_tag, offline_activities CRUD
│   └── categories.rs     ← get/save_categories, delete_category, category_rules, attribution_rules, get_stats_with_attribution
├── db.rs                  ← 删除（被 db/ 目录替代）
├── main.rs               ← 更新 import 路径
└── ...其他不变
```

### 每个模块的预估行数

| 模块 | 来源行范围 | 预估行数 | 职责 |
|:-----|:-----------|:---------|:-----|
| `mod.rs` | L1-59 + re-export | ~80 | 结构体定义 + pub use |
| `core.rs` | L60-253 | ~200 | 初始化与种子数据 |
| `events.rs` | L434-627 | ~200 | 事件读写 |
| `stats.rs` | L632-1155 | ~530→需再拆 | 统计聚合（最大模块） |
| `aggregation.rs` | L1173-1343 | ~170 | 聚合引擎 |
| `review.rs` | L1380-1523 | ~150 | 复盘与日历 |
| `offline.rs` | L255-341 + L1756-1778 | ~110 | 离线管理 |
| `categories.rs` | L344-431 + L1548-1730 | ~280 | 分类与归因 |
| `settings.rs` | L402-421 | ~30 | 通用设置（可合并到core） |

> ⚠️ `stats.rs` 预估 530 行仍超标，可考虑进一步拆为 `stats_today.rs` + `stats_range.rs`，但第一轮先保持可编译。

### 关键技术点
1. 所有拆出的模块文件都 `use super::*` 引用 `mod.rs` 中的公共类型
2. `mod.rs` 中用 `pub use` 重新导出所有需要被 `main.rs` 引用的类型
3. `main.rs` 中的 `use crate::db::*` 保持不变
4. `DbManager` 的 `impl` 块被拆分到各子模块，Rust 允许跨文件 `impl`

### 执行步骤
1. 创建 `src/db/` 目录
2. 创建 `mod.rs`（结构体 + re-export）
3. 逐个创建子模块文件（从简单的 offline.rs 开始）
4. 每创建一个就 `cargo check` 验证一次
5. 全部迁移完成后删除旧 `db.rs`
6. `cargo build --release` 完整验证

### 验证点
- [ ] `cargo check` 通过（零错误）
- [ ] `cargo build` 通过
- [ ] 所有子模块 ≤ 300 行
- [ ] `main.rs` 无需修改 import 路径（因为 `db/mod.rs` 等效于 `db.rs`）

### 完成后
- 更新 `src/.folder.md`
- `git add -A && git commit -m "refactor(db): 拆分 db.rs 为 8 个子模块 (1780→≤300行/模块)"`

---

## 阶段三：前端大文件拆分（中风险 · 暂不在本次执行）

> ⏸️ **本次先完成阶段一和阶段二。阶段三在确认后端稳定后再进行。**

### 候选拆分目标

| 文件 | 当前行数 | 拆分思路 |
|:-----|:---------|:---------|
| `Dashboard.jsx` (1,240) | 最严重 | 拆出 StatCards、TimeDistChart、ActivityList |
| `Statistics.jsx` (905) | 热力图逻辑庞大 | 拆出 DayHeatmap/WeekHeatmap/MonthHeatmap/YearHeatmap |
| `App.jsx` (730) | 状态中心 | 拆出 AppStateProvider (Context) + Sidebar |
| `AISummaryModal.jsx` (708) | AI 交互复杂 | 拆出 AIPromptBuilder + AIResultRenderer |

---

## 风险矩阵

| 风险 | 阶段 | 可能性 | 影响 | 缓解策略 |
|:-----|:-----|:-------|:-----|:---------|
| 版本号写错 | 一 | 低 | 低 | grep 全量验证 |
| Rust 模块可见性错误 | 二 | 高 | 低 | cargo check 逐步验证 |
| impl 块跨文件引用错误 | 二 | 中 | 中 | 每个文件单独编译验证 |
| 前端组件 props 传递断裂 | 三 | 中 | 高 | npm run dev + 浏览器验证 |

## 回滚方案

**任何阶段出现无法解决的问题：**
```bash
git checkout .     # 恢复所有文件（安全，因为每阶段前都已 commit）
```

**精细回滚到某个阶段：**
```bash
git log --oneline -5  # 找到目标 commit
git reset --soft <commit-hash>  # 回退但保留变更
```
