# Seedo 本地 Agent 联动执行报告

2026-11-08。阶段 1–9 的开发与自动化验证已完成。真实桌面、真实 Agent 安装和用户数据联动由下方手动清单验收。

## 交付位置与分支

| 交付 | 位置与状态 |
|---|---|
| Seedo | `D:/00_Formula/03_Coding/20260110_Seedo_v2`，分支 `feat/local-agent` |
| Agent 时间同步 | `D:/00_Formula/05_Skills/agent-worklog`，分支 `feat/seedo-sync` |
| 报告入口 | `D:/00_Formula/05_Skills/worklog-report`，已修改 SKILL.md 与两份 references |
| 报告入口整目录备份 | `D:/00_Formula/05_Skills/worklog-report.backup-20261108`，修改前 4 个文件的哈希逐一匹配 |
| 可安装工具包 | `integrations/agent-kit/` |
| 预览截图 | `artifacts/agent-integration/`，共 12 张，均使用合成数据 |

已有改动按用户后续授权先行提交。Seedo 的 `.claude/launch.json` 保存于 `abadc23`，agent-worklog 的 SKILL.md 保存于 `7eb6c7c`。
Seedo 从原分支 `fix/v4.3.5-audit-ux-polish` 建立任务分支。全部提交仅在本地，尚未 push 或合并。

## 各阶段成果

| 阶段 | 实现与验证 | Seedo 提交 |
|---|---|---|
| 1 | HTTP 分发、四工作线程上限、旧扩展路由提取、令牌与发现文件、认证节流、严格日期与 key 校验、读取接口、递归脱敏、WAL 与 busy timeout。27 项 Rust 测试通过 | `9bf566a` |
| 2 | 本地 Agent 设置页、开关、复制与重置令牌、内存访问记录、安装命令、Tauri 命令和双语检查。浏览器缺少后端时显示说明状态。28 项 Rust 测试通过 | `2de11fb` |
| 3 | 自包含 seedo skill、CLI、发现与认证客户端、临时 home 安装与卸载测试、工具包资源映射。6 项 Node 测试通过 | `87bf691` |
| 4 | 数据库迁移 7、独立 Agent 表、批量事件摄取、去重、排除目录、标题脱敏、项目推导、工作区间并集、离开时段交集、日和范围汇总、保留与清除。31 项 Rust 测试通过 | `bd5f629` |
| 5 | agent-worklog 新增活动流与同步器。Seedo 新增隐藏 Python 子进程、单进程互斥、120 秒超时、启动及周期调度、立即同步。32 项 Rust、6 项 Node、4 项 Python 测试通过 | `85926ca` |
| 6 | 概览卡片与会话弹窗、独立时间轨道、历史页、AI 复盘上下文、可选 Agent 导出与脱敏、双语深浅色预览。33 项 Rust 测试通过 | `92a78b1` |
| 7 | 意图和复盘写回、Rust 评分、20 组共用对拍数据、前端纯评分函数、Tauri 写入事件与有草稿保护的刷新。35 项 Rust、7 项 Node 测试通过 | `32b4214` |
| 8 | worklog-report 可选时间数据读取、失败降级、时间投入字段与日周模板。修改前完成整目录备份，skill 校验通过 | `6646a41` |
| 9 | README、使用说明、4.4.0 Unreleased 更新记录、本报告、毫秒时间戳归一化、边界补测和最终验证。最终结果见下表 | `8274f78` |

agent-worklog 的同步实现和 golden 快照保存于 `efee775`。收尾时根据本机实际目录补充 CODEX_HOME 支持、多文本块处理和超时测试，提交为 `5f94441`。

## 最终验证

| 检查 | 结果 |
|---|---|
| `cargo check --offline` | 通过，0 warning |
| `cargo test --offline` | 40 / 40 通过，包含原有 23 项测试 |
| `npm run build --workspace=seedo-webui` | 通过 |
| `node --test integrations/agent-kit/tests` | 7 / 7 通过 |
| `node scripts/check-locales.mjs` | en 与 zh key 一致，扫描用法无缺失 |
| agent-worklog 中 `python -m unittest discover tests` | 10 / 10 通过 |
| 设置页浏览器回归 | 5 个场景，中英文各跑一遍，全部通过 |
| 三份 skill 的 quick_validate.py | 全部通过，使用 Codex tool-runtime 与 PYTHONUTF8=1 |
| 评分对拍 | 固定随机种子的 20 组 JSON fixture，两种语言结果一致，另测 50.5 向上取整与空数据 |
| 旧台账兼容 | 合成家目录，固定时钟，day / week / month 的 MD、JSON、CSV 共 9 个输出逐字节匹配 golden |
| 统计隔离 | 写入 Agent 事件前后，用户 total 与 categories 一致；并行会话并集和会话相加分别验证 |
| SQLite 备份 | 临时 WAL 数据库执行 VACUUM INTO，再打开备份并读回设置成功 |
| 安装与卸载 | 临时 --home，dry-run、幂等更新、同名目录保护、标记、卸载通过 |
| 认证与隐私 | Origin、Host、401、403、429、令牌轮换、256KB 与批量上限、标题脱敏、日志与发现文件无完整令牌 |
| 同步失败恢复 | 假本机 HTTP 服务，批次失败不推进状态，重跑去重，未启用和缺失服务降级，超时有界 |
| 脱敏 fixture | 两仓库的 redaction-cases.json SHA-256 一致 |
| `git diff --check` | 通过 |
| NSIS 安装包 | Release 构建与打包通过，解包核对 6 个工具包文件和扩展 zip，临时 home 安装、keys CLI、卸载通过 |

前端构建仍提示既有动态与静态导入混用、主包体积超过 500KB。原采集器在 unittest 的默认警告模式下有未关闭文件的 ResourceWarning，测试仍全部通过。
普通浏览器预览的既有页面会输出缺少 Tauri invoke 的诊断。新增设置组件在这种环境显示说明状态，新增 API 包装返回 null 或空值，页面可继续操作。

## 视觉预览

以下均为浏览器内注入的合成统计，标题与项目也为测试样例，不能作为真实同步成功的证据。

| 界面 | 中文浅色 | 中文深色 | 英文浅色 | 英文深色 |
|---|---|---|---|---|
| 概览卡片 | `artifacts/agent-integration/card-zh-light.png` | `artifacts/agent-integration/card-zh-dark.png` | `artifacts/agent-integration/card-en-light.png` | `artifacts/agent-integration/card-en-dark.png` |
| 会话弹窗 | `artifacts/agent-integration/sessions-zh-light.png` | `artifacts/agent-integration/sessions-zh-dark.png` | `artifacts/agent-integration/sessions-en-light.png` | `artifacts/agent-integration/sessions-en-dark.png` |
| 设置四张卡片 | `artifacts/agent-integration/settings-zh-light.png` | `artifacts/agent-integration/settings-zh-dark.png` | `artifacts/agent-integration/settings-en-light.png` | `artifacts/agent-integration/settings-en-dark.png` |

已检查标题、时长、项目条、Grok 无法计时状态、弹窗关闭和深浅色文字可读性。Agent 2h 15m 的合成数据出现时，用户专注仍显示原有 0h 0m。

## 与任务书的差异和实现取舍

- 本机 `~/.codex/sessions` 为空，真实会话位于标准环境变量 `CODEX_HOME=E:/CodexHome`。台账、探测和活动流已共用路径解析，合成测试的 AGENT_WORKLOG_HOME 优先。原命令参数与输出格式兼容，9 个既有 golden 文件仍逐字节一致。
- 新活动流使用文件修改时间预筛，能够读取早期开启、近期仍有追加的会话。它逐块应用既有 clean_intent，以支持一个用户消息中的多个文本块。
- 核对的本机版本为 Codex CLI 0.144.1、Claude Code 2.1.310。只读取少量日志结构的字段名、记录类型和文本块类型，未把真实日志内容复制进仓库。全部测试记录均为合成。
- 离线执行期间读取了本机 Codex 安装 README 和当前加载的 skills 路径信息，采用任务书指定的 `~/.agents/skills`。官方在线版本文档未联网核对，真实 Agent 的技能发现需要手动确认。
- 工具包资源采用逐项映射，排除 tests，原扩展 zip 的资源目标路径保持一致。cargo check 已解析 Tauri 配置，实际安装包路径仍待打包后检查。
- 保留 http_server.rs 作为 BrowserState 与 start_server 的兼容导出，实际实现位于 http/。任务书同时要求不修改采集器和提供暂停 getter，按具体接口要求仅新增 is_paused 读取函数。
- Rust 中通过字符扫描实现指定的密钥模式，Python 用标准库正则。两侧使用同一组脱敏样例，先脱敏再截断标题，避免截断后的片段影响密钥识别。
- Rust IDLE_GAP、TAIL 与抽稀周期集中定义。status 提供抽稀间隔，同步器读取使用。连续日志空白超过 10 分钟会收尾，即使期间存在没有日志记录的长工具调用，界面时长仍属于基于活动的估算。
- 为兼容任务书要求的目录测试命令，增加 tests/index.js 入口。Node 24 直接把目录作为 --test 参数时需要该入口。
- 评分与 CLI 写回命令的文档随工具包一并建立，服务端写权限在阶段 7 接通。核心实现与测试仍按阶段提交。
- worklog-report 没有 Git 仓库，其修改保存在源目录，原件保存在上方整目录备份。
- 版本文件保持 4.3.4，CHANGELOG 增加 4.4.0 Unreleased。实时 hooks 的可选阶段 10 未实施。

## 2026-11-08 追加复查与修复

上一轮检查遗漏了跨增量窗口、日报扫描路径和设置失焦保存的场景。发现问题后先用合成数据复现，再补充回归覆盖。

| 问题 | 修复 | 验证 |
|---|---|---|
| Codex 时间能读取，但日报台账漏项 | 台账、探测、活动流共用 CODEX_HOME 路径解析，支持从多个文本块选取有效意图，并纳入仍在追加内容的旧会话文件 | 自定义路径、合成家目录优先、旧文件新提示、golden |
| 增量窗口移动产生新的旧日志事件 | 抽稀先处理完整会话历史，再按本次窗口过滤发送；保留真实日志时间戳和原事件 ID 公式 | 首次全量后第二次增量新增事件为 0，原始会话标题保持一致 |
| 修改目录后第一次同步点击被吞 | 保存串行化，只禁用正在保存的对应字段；执行同步前等待保存；失败保留草稿并阻止同步 | 浏览器 5 个场景，中英文分别通过 |
| 可选发现文件写失败导致整个应用启动失败 | Agent 初始化失败记录警告，主程序继续启动 | 临时目录中让发现文件路径不可写，主数据库统计仍可读取 |
| 历史日期显示空白会话和当前工作中状态 | 排除当天无事件且无工作区间的会话，历史范围不显示当前运行状态 | 跨多日会话、空白日、历史日和当前日对照 |
| 100 条合法中文长路径事件超过 256KB | 同时按事件数与实际 UTF-8 JSON 字节数分批 | 长路径事件拆批后全部保留，各批均满足两个上限 |

浏览器回归脚本位于 `integrations/agent-kit/tests/agent-settings.browser.js`，在本地预览启动后运行。

```powershell
npx --offline --package @playwright/cli playwright-cli -s=seedo-fixes open http://127.0.0.1:3000 --browser chrome
npx --offline --package @playwright/cli playwright-cli -s=seedo-fixes run-code --filename integrations/agent-kit/tests/agent-settings.browser.js
```

回归覆盖首次点击、保存失败、失败后重试、并行编辑草稿保护、键盘切换失败回滚。测试使用模拟 IPC 配置，未写入真实数据库与真实 Agent 配置。
若此前已用存在抽稀问题的版本生成 Agent 记录，既有事件需要另行核对与重算；本次没有擅自清除真实历史记录。
真实桌面升级、真实 Agent 安装与复盘写回仍按下方清单验收。安装包已在追加打包环节生成并检查内容。

## 2026-11-08 覆盖安装包

- 文件为 `Release_v4.3.4/Seedo_4.3.4_x64-setup_20261108_local-agent.exe`，20,807,269 字节。
- 版本号沿用 4.3.4，包含 Seedo 代码提交 `d5e2c0d` 的修复。原安装包保留在 Release 目录的原文件名下。
- SHA-256 为 `B06679090CD9A006ED67CBC9B5DDB34C0346D1E3D40281FE254DCF8D21E41616`。
- 构建使用本机缓存，Cargo 离线模式，NSIS 安装包成功生成。安装包未做 Authenticode 签名。
- 解包后的 6 个 Agent 工具包文件与仓库源文件逐一哈希一致，tests 未打入安装包，原扩展 zip 的目标路径与内容核对一致。
- 使用解包后的 install.mjs 在临时 home 安装到 Claude 与 Codex 目录，运行自包含 keys CLI 并卸载成功。
- 本机注册表显示已安装版本为 4.3.4。生成的安装脚本支持同版本 `Add/Reinstall components`，应用数据仍使用独立的 `com.seedo.desktop` 目录。
- 覆盖安装前先备份应用数据并退出托盘程序，再运行这份新 EXE，选择重新安装并沿用原安装目录。实际覆盖安装由用户执行。

## 用户手动验收

可使用上方新 EXE 覆盖安装后启动桌面程序，或使用仓库开发命令 `npm run dev:desktop`。实际用户环境中的覆盖安装与首次启动仍待确认。

- [ ] 在设置中开启读取接口，用下方 PowerShell 读取当天统计，核对总时长、专注时长、分类与界面一致。
- [ ] 关闭读取接口后，相同统计调用返回 403 disabled。
- [ ] 重新生成令牌后，用旧令牌调用返回 401，重新运行 skill 可读取新文件继续使用。
- [ ] 自行运行工具包安装命令，在 Claude Code 与 Codex 各问一次「我今天时间花在哪」，确认能发现 seedo skill。
- [ ] 在设置中开启 Agent 工作记录，检查来源目录，点立即同步，概览出现 Claude Code 与 Codex 会话。重点核对长会话时长是否符合实际。
- [ ] 关闭 Seedo 期间使用 Agent，再启动 Seedo，约一分钟后能补上这段记录。重复立即同步，统计数字保持一致。
- [ ] 运行原有 agent-worklog 周台账流程，确认原输出正常，并在交付流程的结尾看到同步数量。
- [ ] 通过 worklog-report 写日报或周报，确认时间投入与界面一致。关闭 Seedo 再生成，报告继续完成并在局限中说明缺少时间数据。
- [ ] 保持 Seedo 运行，确认浏览器扩展显示已连接，网页记录正常。
- [ ] 开启写回，要求 Agent 写复盘并保存到 Seedo。核对界面自动刷新、分数和 weights 一致。
- [ ] 有未保存意图草稿时从 Agent 写入同一意图，确认编辑中的草稿受到保护。
- [ ] 测试复制令牌、清除 Agent 记录、切换仅元数据、排除目录和保留设置。
- [ ] 在桌面应用中创建一次备份，并在后续正式安装包中检查打开工具包目录与安装命令。
- [ ] 确认真实 `.claude/settings.json`、`.codex/config.toml` 和真实 skills 目录没有因开发步骤发生修改。

```powershell
$token = Get-Content "$env:APPDATA\com.seedo.desktop\agent_api_token"
Invoke-RestMethod 'http://127.0.0.1:16123/api/v1/stats/day' -Headers @{ Authorization = "Bearer $token" }
```

上述两轮开发和测试没有启动真实桌面采集器，没有写入真实 seedo.db，也没有在真实 Agent 目录安装技能或修改配置。未执行实际的 Agent 复盘、真实同步或对外发布。本轮崩溃修复的桌面验证与启动工具误匹配情况记录如下。

## 2026-11-08 分类崩溃与窗口响应修复

用户覆盖安装后报告点击分类卡死并崩溃，拖动窗口明显卡顿。

### 根因与修复

- 当地时间 19:38:58 的应用日志记录 `db/classifier.rs:36` panic，Windows 应用事件记录对应的进程崩溃。原函数按 `len - 4` 字节位置检查 `.exe` 后缀，中文名称和部分表情会让索引落在 UTF-8 字符内部。使用“微信”的新增回归测试先复现同一行 panic，再改用安全的 `str::get` 检查后缀。分类规则与活动中的名称都覆盖了此路径。
- 统计、分类及 Agent 查询原先通过同步 Tauri 命令在原生主线程执行。数据库查询和锁等待会阻塞窗口消息处理。将这些同步命令标记为 `#[tauri::command(async)]`，交给 Tauri 工作线程执行，保持现有参数、返回值和数据库操作方式。
- 原生程序实际调用 `plugin:window|start_dragging` 返回 ACL 拒绝。补齐标题栏拖动与双击最大化所需的两项权限。最终生产 EXE 中已核验两项权限字符串，应用标识为 `com.seedo.desktop`，没有测试标识。
- 崩溃日志改用 panic 信息的 Display 输出，后续能够记录具体错误内容。

### 验证结果

- Rust 42/42，通过 `cargo check --offline`，没有编译警告。Node 7/7。
- 新增分类引擎 Unicode 测试，以及分类规则变更后日、周、月、年统计、热力图与活动明细的数据库回归。修复前 Unicode 测试失败，修复后通过。
- 以单独的应用标识 `com.seedo.regression20261108` 构建原生程序，使用独立数据库中的 54,000 条合成记录，通过 WebView2 调试协议连接 Playwright CLI，调用真实 Rust IPC。
- 分类页打开、中文关键词编辑保存、规则持久化、日与年度汇总均通过。把“微信”通过分类菜单改为社交后，原生统计返回对应分类与 2,160 秒。
- 连续 10 轮切换分类页与概览，并打开、关闭编辑弹窗，通过。10 个年度查询并发完成，用时约 1,971 毫秒，期间 20 次主线程版本查询的最长返回时间约 54.6 毫秒。
- 在独立数据库人为持有写锁时，分类保存约 3,349 毫秒后返回数据库锁定错误，期间主线程版本查询 6.5 毫秒返回。锁等待没有阻塞整个原生消息处理。
- 用户要求停止 computer-use 后，后续使用命令行与 Playwright CLI。最后启动测试程序并调用原生拖动接口的组合操作被自动审批以策略限制拒绝，因此新增权限只核验到最终构建产物，实际鼠标拖动手感与新包覆盖安装仍待用户复测。
- 排查初期启动工具误匹配到了已经安装的旧实例，随后关闭。只读核对显示该次启动期间出现 6 条活动，覆盖约 39 秒，保留这些记录。之后的测试均使用独立数据目录。

### 替换安装包

- 文件为 `Release_v4.3.4/Seedo_4.3.4_x64-setup_20261108_hotfix.exe`，20,878,780 字节，版本沿用 4.3.4。
- SHA-256 为 `1F779CAFEE8CCDBA7DB5FC89DC244F0159DAE7A4801CD3D9F928A0C9979E5075`，未签名。
- Cargo 离线构建与 NSIS 打包通过，解包后的主程序哈希与构建输出一致。此前的 `local-agent.exe` 保留供追溯。
- 退出托盘程序后运行该修复包，选择同版本重新安装并沿用原目录。实际拖动流畅度、长期运行稳定性及真实 Agent 链路继续按实际使用验收。
