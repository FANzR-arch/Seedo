# Seedo 本地 Agent 工具包 / Local Agent toolkit

在 Seedo 设置 → 本地 Agent 开启读取接口，然后运行 `node install.mjs --target all`。
Claude Code 安装到 `~/.claude/skills/seedo`，Codex 安装到 `~/.agents/skills/seedo`。
重启 Agent 后问「我今天时间花在哪」。可用 `--target claude|codex` 指定目标。

Enable read access in Seedo → Settings → Local Agent, then run `node install.mjs --target all`.
Restart your Agent and ask where your time went today.

安装和卸载都支持 `--home <目录>`、`--dry-run`。卸载用 `node uninstall.mjs --target all`。
工具只管理带 `.seedo-kit` 标记的 skill，保留 Agent 原有配置。

时间数据 CLI 位于 `skills/seedo/scripts/seedo.mjs`，先运行 `status`。
Agent 工作记录由独立的 agent-worklog 提供，源目录为 `D:/00_Formula/05_Skills/agent-worklog`。
日报和周报由 worklog-report 统一处理。

## 日报与周报的时间投入

`D:/00_Formula/05_Skills/worklog-report` 已接入本工具包作为可选时间数据源。
它先检查 `status`，按日读取 `day` 与 `agent-sessions`，按周读取 `range week` 与 `agent-summary`。
接口不可用时继续原报告流程，并在数据来源与局限中说明原因。
时间投入包含用户总记录、专注、离座、应用与分类分布，以及独立的 Agent 并集时间和项目对照。

The worklog-report skill optionally adds Seedo time data to daily and weekly reports.
When Seedo is unavailable, report generation continues with the available worklog data.

## 排错 / Troubleshooting

- 找不到发现文件。先在 Seedo 中开启本地接口。
- 无法连接。启动 Seedo，再重试。
- 401。令牌已失效，重试会重新读取令牌文件。
- 403 disabled。按响应提示开启读取、写回或 Agent 工作记录。
- 同步脚本找不到 Python。在本机安装 Python 3 并确保 `py -3`、`python` 或 `python3` 可用。
- `sync_seedo.py` 退出码 0 为成功，2 为未连接或未启用，可跳过，1 为其他错误。

所有通信限制为本机 HTTP。接口默认关闭，Agent 工作时间与用户记录时间独立。
