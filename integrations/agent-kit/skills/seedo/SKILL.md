---
name: seedo
description: >-
  读取 Seedo 本机时间数据，回答我今天或这周时间花在哪、电脑使用时间、专注了多久、
  对比意图和实际、Agent 今天替我干了多久。适用于 time tracking、where did my time go、screen time。
  写日报、周报、工作复盘、台账请使用 worklog-report，它会调用本 skill 取时间数据。
  不用于修改 Seedo 代码。
---

# Seedo 时间数据

从本 skill 目录运行 `node "<skill目录>/scripts/seedo.mjs" status`。Windows PowerShell 使用同样的带引号路径。
命令默认输出 JSON，`--pretty` 格式化输出。连接或权限错误时转述中文原因并说明设置入口。

## 统计口径

- `total` 包含离座，专注秒数为 `total − categories.Offline`。
- 活动明细的 `effective_sec` 已消解重叠并裁剪跨天。直接求和，不用原始起止时间相减。
- Agent 工作时间独立，不能加到用户时间或复盘分数。
- 只在回答需要时读取明细。未经用户要求不大段贴出窗口标题和网址。
- `status.detail=no_titles` 时说明数据不含标题、网址和路径。

## 时间类问题

- 今天的时间分布先用 `day [YYYY-MM-DD] --summary`，需要细节再用 `digest [YYYY-MM-DD]`。
- 周、月、年用 `keys [YYYY-MM-DD]` 得到对应 key，再用 `range week|month|year [YYYY-MM-DD]` 和 `intent get KEY` 对照意图。
- 明细用 `activities YYYY-MM-DD [--limit N] [--source desktop|web|offline]`。
- 离座用 `offline [YYYY-MM-DD]`，分类用 `categories`，热力图用 `heatmap [YEAR]`。
- Agent 时间用 `agent-sessions [YYYY-MM-DD]` 或 `agent-summary START END`，END 为不含的结束日期，跨度最多 92 天。过时数据可在 Seedo 设置中点立即同步，或运行 agent-worklog 的 `scripts/sync_seedo.py`。

## 报告分工

日报、周报、复盘和台账由 worklog-report 统一处理。本 skill 被它调用时只提供时间数据。
仅在 worklog-report 不存在时，用 `intent get`、`day`、`digest`、`offline`、`agent-sessions` 产出简版，并说明可安装 worklog-report 获取完整报告。

## 写回

只有用户明确要求保存到 Seedo 或写进复盘时才写。先确认 `status.write_enabled=true`，关闭时告诉用户在设置 → 本地 Agent 打开。
写意图用 `intent set KEY --file intent.txt`。写复盘用 `review put KEY --file review.md --weights weights.json`。
写复盘前读取意图和统计，根据与意图的一致性给各分类 −1 到 1 的权重，并展示 weights。
正文采用 Markdown，沿用 Seedo 复盘的开场问候、核心产出表格、深度洞察、贴心建议和结语。
表格写清主要活动、实际投入和产出，洞察结合意图对照与精力模式，建议具体可执行。应用名用代码标记，各段空行分隔。
日、周、月、年的内容长度参考约 500、800、1500、2500 字。基于真实数据，缺失信息明确说明。
保存后说明分数由 Seedo 按统一公式计算。
