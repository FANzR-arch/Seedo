# Seedo_v2 自动化时间追踪与 AI 行为干预工作流综合调研报告

**前言与定位**
本项目聚焦于个人数字生活中的“时间花费透明化”与“低效勤奋干预”阶段。核心逻辑不在于追求大而全的任务管理，而是在于通过“绝对本地化（Local-First）”的隐私安全护城河，换取对用户全天候无感行为的深度采集权限，并利用 AI 毒舌复盘（AI Roast）打破用户“伪勤奋”的心理闭环。Seedo_v2 占据介于通用工具（RescueTime/Toggl）与私人 AI 教练之间的闭环集成生态位。

**报告版本**：v0.4.0
**报告出具日期**：2026-02-24
**数据声明**：本报告已包含基于第三方 Deep Research 的真实国内市场调研数据。部分涉及产品实际情况的真实运营数据、转化指标及技术参数细节标注为【模拟数据/待补充】，相关项将在后续研发验证阶段实装。

---

## 目录

- [0. 概述与行业洞察 (Overview & Industry Insights)](#0-概述与行业洞察-overview--industry-insights)
- [1. 执行摘要 (Executive Summary)](#1-执行摘要-executive-summary)
- [2. 场景锚定与问题定义 (Context & Problem)](#2-场景锚定与问题定义-context--problem)
- [3. 用户与任务 (Persona + JTBD)](#3-用户与任务-persona--jtbd)
- [4. 现状工作流拆解与痛点 (Baseline Workflow)](#4-现状工作流拆解与痛点-baseline-workflow)
- [5. 竞品格局：五类范式深度对标 (Competitive Landscape)](#5-竞品格局-五类范式深度对标-competitive-landscape)
- [6. 定位与裁剪 (Kano / MVP / 技术债务)](#6-定位与裁剪-kano--mvp--技术债务)
- [7. 解决方案：任务驱动闭环 (To-Be)](#7-解决方案-任务驱动闭环-to-be)
- [8. 系统架构：RAG / Routing / 数据契约 / 计费兜底](#8-系统架构-rag--routing--数据契约--计费兜底)
- [9. 成本模型：Token 预算闸门与公式](#9-成本模型-token-预算闸门与公式)
- [10. 验证与度量：Rubric / 问卷 / 埋点 / 看板](#10-验证与度量-rubric--问卷--埋点--看板)
- [11. 商业化与单位经济 (Unit Economics)](#11-商业化与单位经济-unit-economics)
- [12. 风险与熔断 (Risk Register & Kill Criteria)](#12-风险与熔断-risk-register--kill-criteria)
- [13. 复盘与自省](#13-复盘与自省)

---

## 0. 概述与行业洞察 (Overview & Industry Insights)

### 0.1 行业现状与 AI 渗透
当前，个人生产力工具正处于从“记录时代”转向“干预时代”的拐点。通用 AI（如 ChatGPT）降低了总结成本，但并未解决**输入侧的摩擦力**。用户在承受 2024 年国家统计局披露的 49.0 小时周均工时压力下，已无力进行手动的时间规划。

### 0.2 市面产品格局与断层
1. **云端全自动派（RescueTime）**：强于记录，但在隐私环境日益收紧（尤其是国内技术圈）的当下，由于其数据上云特性面临巨大的信任断层。
2. **手动任务流（Toggl/滴答清单）**：不仅记录反人性，且反馈滞后，无法形成即时的行为反射弧。
3. **开源极客工具（ActivityWatch）**：数据安全，但门槛极高，且缺乏“将数据转化为行动”的闭环机制。

### 0.3 本产品的切入点与能力边界
Seedo_v2 切入的是**“绝对私密的自动化复盘”**生态位：
- **能力特点**：Tauri 底层强本地限制 + AI 毒舌（Roast）反馈闭环。
- **能力边界**：舍弃云端同步与多端协作，不做复杂的任务看板，只做最硬核的行为镜像与最扎心的行为唤醒。

---

## 1. 执行摘要 (Executive Summary)

### 1.1 一句话定义
Seedo_v2 是一款基于本地存储（Local-First）架构，通过静默嗅探与 AI 毒舌复盘，强制用户直面“时间黑洞”的行为管理工具。

### 1.2 核心价值主张 (Value Props)
- **可用 (Low Friction)**：开机即采集，移除“记录”这一动作本身。
- **可控 (Local-First)**：代码级保证数据不离端。
- **情绪反馈 (AI Roast)**：用“被冒犯感”作为反馈媒介，建立防伪勤奋闭环。

### 1.3 北极星指标
*   **意图达成率 (Intent Fulfillment Rate)**：由于 Seedo_v2 关注的是行为改变，其北极星指标被定为“用户当日实际行为与早晨输入意图的匹配度 > 80% 的天数占比”，以此证明产品真正帮助用户“知行合一”。

---

## 2. 场景锚定与问题定义 (Context & Problem)

### 2.1 场景（聚焦）
- 程序员/独立开发者：高频上下文切换与隐形加班重灾区。
- 习惯性“伪勤奋”学习者：在娱乐网站与学习文档间无意识反复横跳的群体。

### 2.2 核心矛盾
- **“生产力色情”陷阱**：现有工具要么是“折磨人的手动计时器”，要么是“堆砌图表的被动仪表盘”。它们让用户沉迷于“记录”本身的快感（Productivity Porn），但只记录，不改变。
- **“意图”与“事实”的鸿沟**：真正的问题不在于我们不知道时间花在哪了，而在于我们的大脑会自我欺骗。我们需要打破这种虚假的勤奋感。
- **自动化采集 vs 隐私焦虑**：采集越深，用户越怕，必须通过 Local-First 解消。

### 2.3 成功定义 (DoD)
**MVP DoD**：
1. 本地 SQLite 持续稳定记录 > 168 小时（一周）。
2. 在断网状态下（若使用本地模型）或安全加密传输下（在线模型）完成一次有效复盘。
3. 用户在被 AI 戳穿某项摸鱼行为后，产生可观测的行为序列偏移。

---

## 3. 用户与任务 (Persona + JTBD)

### 3.1 目标用户（示例）
- **P0：隐私敏感型极客**（V2EX/少数派核心受众）：拒绝一切上云，需要工具证明自己的实际工时损耗以对抗公司内卷。
- **P1：自控力薄弱的知识工作者**（B站/豆瓣生产力组受众）：需要一个“赛博闹钟”在深夜狠狠骂醒自己。

### 3.2 JTBD (Job To Be Done)
“当我感到自己在电脑前坐了一整天却两手空空时，我希望有一个绝对可靠的‘行为证据链 (The Truth Mirror)’，对比我今天的‘意图’与‘实际行为’，在深夜把这一整天我对自己撒的谎全部拆穿，让我带着清醒的痛感去睡，并在明天做出哪怕一点点改变。”

---

## 4. 现状工作流拆解与痛点 (Baseline Workflow)

### 4.1 结构性摩擦矩阵
| 环节 | 痛点（表象） | 根因（可被系统解决） |
| :--- | :--- | :--- |
| **开始/结束** | 经常忘记开关计时器 | 任务驱动力不足，改为**静默采集** |
| **数据检视** | 报表精美但无感 | 缺乏**情绪价值**，需引入 AI 性格机制 |
| **隐私保护** | 怕数据被老板/服务商看到 | 架构性缺陷，改为 **Local-First** |
| **行为复盘** | 只是看看，没有动作建议 | 复盘不结构化，需引入 **AI 干预引擎** |

> 🎨 **[AI 文生图 Prompt: 痛点结构与破局 (用于演示或宣发封面)]**
> **工具**: Midjourney v6 / DALL-E 3
> **Prompt**: A minimalist mind map diagram with a white grid paper background (Neubrutalism style), showing a confused worker trapped between "Painful Manual Timers" and "Cold Automated Dashboards", with a bold red arrow breaking out pointing towards "The Truth Mirror". Clean lines, black stroke borders, bold typography, flat design, high quality, vector art style --ar 16:9

---

## 5. 竞品格局分析 (Competitive Landscape)

### 5.1 自由度 vs 约束 (定位辩证)
```mermaid
quadrantChart
    title Seedo_v2 竞争范式标注
    x-axis "隐私高风险 (云端同步型)" --> "绝对安全 (本地原生型)"
    y-axis "图表展示型 (无交互)" --> "AI 干预型 (强负反馈)"
    quadrant-1 "Seedo_v2: 闭环集成系统"
    quadrant-2 "垂直插件: 监控与拦截"
    quadrant-4 "开源工具: 纯粹记录"
    quadrant-3 "通用模型: 需手动输入"
    "Seedo_v2": [0.85, 0.8]
    "ActivityWatch": [0.95, 0.2]
    "RescueTime": [0.2, 0.5]
    "滴答清单": [0.4, 0.7]
```

### 5.2 深度防守对标 (Competitive Analysis)
为进一步厘清 Seedo 的演进生态位，我们对主流竞品进行了代际与哲学层面的深度解析：

| 维度 | Toggl Track (第1代) | RescueTime (第1.5代) | Super Productivity (第3代) | Dayflow (第3.5代) | **Seedo_v2 (AI Native)** |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **核心哲学** | 信任文化，纯计费导向 | 效率评分，给一天打分 | 减少上下文切换，集成开发 | 屏幕即真相，视觉回溯 | **意图对质，打破伪勤奋** |
| **核心特性** | 一键计时、极稳同步 | 生产力脉搏、目标设定 | Jira/GitHub集成、键盘优先 | 1帧/秒录屏、AI生成时间轴 | **静默嗅探、AI毒舌复盘** |
| **数据/隐私**| 云端 (SaaS) | 云端 | 本地优先 (JSON/SQLite) | 本地优先 (视频存本地) | **本地优先 (Local-First)** |
| **最大痛点** | 忘记点击导致数据失效 | 基于死板规则，UI陈旧 | 界面偏硬核，非开发者难上手 | 仅限 Mac，录屏占存储空间 | **初期 AI 分类需辅助调优** |

---

## 6. 定位与裁剪 (Kano / MVP / 技术债务)

### 6.1 Kano 模型：为什么“不全做”
在产品的 MVP 阶段，我们利用 Kano 模型严格限制了功能蔓延，避免陷入传统效率工具“大而全”的陷阱：

| 需求项 | Kano 类别 | 定义与决策理由 | MVP 结论 |
|---|---|---|---|
| **物理隔绝存储** | Must-be (必备属性) | 信任基础。若需上传云端分析，在当下隐私环境下属于不可用状态。 | 必做 (P0) |
| **零配置即用** | One-dimensional (期望属性) | 降低冷启动阻力。拒绝繁琐配置，做到“安装即开跑”。 | 核心做 (P1) |
| **AI 毒舌复盘** | Attractive (魅力属性) | 提供情绪价值。这是触发用户“被痛骂后产生分享欲”的核心 Aha Moment。 | 核心做 (P0) |
| **多端协作/登录** | Indifferent (无差异属性)| 个人工具伪需求。C端用户不需要复杂的权限审批流和多端账户打通。 | 剔除 |

---

## 7. 解决方案：任务驱动闭环 (To-Be)

### 7.1 四阶段闭环流程

```mermaid
graph TD
    A[Silent Collection<br>Tauri + MV3 隐形探针] -->|Raw Activity Data| B(Context Compression<br>上下文归类与压缩)
    B -->|Human-in-the-Loop 辅助标记| C{AI Roast Interaction<br>JITAI 毒舌预警与复盘}
    C -->|情绪刺痛 / 建议生成| D[Behavioral Shift<br>用户认知与行为偏移]
    D -.->|第二天产生的新行为| A
    C -->|用户核验| E[(Local Audit<br>本地脱敏与编辑)]
    
    style A fill:#e1f5fe,stroke:#0288d1,stroke-width:2px
    style C fill:#ffebee,stroke:#d32f2f,stroke-width:2px
    style D fill:#e8f5e9,stroke:#388e3c,stroke-width:2px
```

1. **Silent Collection**：Tauri 底层嗅探 + Chrome MV3 配合捕捉明细，构建不可篡改的“行为证据链”。
2. **Context Compression**：将海量原始 Activity 压缩为有意义的“情节摘要”。对于国内无法抓取具体会话的“微信/飞书超级应用”，提供 **"Human-in-the-Loop" 人工快标**右键机制，AI 会学习用户标注模式。
3. **AI Roast Interaction**：JITAI 触发器判断复盘时机，对比用户“当日意图”与“实际事实”，生成带有情绪倾向的反馈。
4. **Local Audit**：用户审计并选择性抹除最隐私路径。

---

## 8. 系统架构：RAG / Routing / 数据契约 / 计费兜底

### 8.1 数据契约：Timeline JSON (唯一事实源)
```json
{
  "meta_info": { "run_id": "seedo_20260224", "privacy_level": "strict" },
  "activity_segments": [
    { "id": "seg_001", "app": "VS Code", "title": "project_reporter.rs", "duration_sec": 3600 },
    { "id": "seg_002", "app": "Bilibili", "title": "【深度学习】...", "duration_sec": 1800 }
  ],
  "anomaly_tags": ["context_switch_high", "long_leisure_period"]
}
```

---

## 9. 成本模型：Token 预算闸门与公式

### 9.1 单次复盘成本公式
$$ C_{call} = \eta_{sys} \cdot (p^{in} \cdot t^{in} + p^{out} \cdot t^{out}) $$
- 其中 $\eta_{sys}$ 为由于长上下文压缩导致的系统膨胀系数。
- **模拟假定值**：单次深度复盘成本上限锁定在 **￥0.10**，确保商业模型可持续。

---

## 10. 验证与度量：Rubric / 问卷 / 埋点 / 看板

### 10.1 指标体系与业务度量
- **北极星指标：意图达成率 (Intent Fulfillment Rate)**：用户当日行为与早晨输入意图相匹配的天数占比。
- **W1 留存率 (Week 1 Retention)**：安装后第 7 天仍为“打开应用”或“后台记录”行为的比例，验证“零配置启动”有效性。
- **病毒系数 (K-Factor)**：包含“AI 毒舌复盘”图片的分享率，以此推动 PLG(Product-Led Growth) 传播。
- **SLA 硬约束**：物理链路隐私外泄请求数锁定为 **0**。

### 10.2 埋点规范字典 (部分)
| 事件 | 参数 |
| :--- | :--- |
| `roast_trigger` | `trigger_type`: [Manual, JITAI], `activity_hrs`: float |
| `privacy_strike` | `action`: [Redacted, Deleted], `field`: string |

---

## 11. 商业化与单位经济 (Unit Economics)

### 11.1 商业护城河 (Why We Win)
1. **隐私闭环壁垒**：Tauri 本地化的信任成本建立远比云端订阅快。
2. **低边际成本**：无服务器持有成本，只需对冲 AI Token 消耗。

### 11.2 获客漏斗与 GTM 策略 (Go-to-Market)
Seedo 聚焦于“社交货币”的自然传播，主打低成本 PLG (Product-Led Growth)：

```mermaid
flowchart LR
    A[小红书/V2EX 晒被骂截图] --> B[引发猎奇与共鸣]
    B --> C[私域引流获得内测包]
    C --> D[零配置冷启动体验]
    D --> E[获得首次极具情绪的 AI 评价]
    E -->|化为社交货币| A
    
    style A fill:#fff3e0,stroke:#e65100,stroke-width:2px
    style E fill:#fff3e0,stroke:#e65100,stroke-width:2px
```

- **视觉包装 (Visual Hook)**：拒绝冷硬科技风，采用 Neubrutalism (新野性主义) 坐标纸 UI 质感，迎合小红书受众的审美偏好。
  > 🎨 **[AI 文生图 Prompt: 小红书爆炸传播爆款首图设计]**
  > **工具**: Midjourney v6 / DALL-E 3
  > **Prompt**: A photo of a sleek Macbook pro on a cozy wooden desk, displaying a stylized retro UI software with a sarcastic AI chat bubble saying "8 hours formatting an excel sheet? Seriously?". The background has soft warm lighting, a cup of coffee, and small potted plants. Clean, aesthetic indie workspace, high-end product photography, cinematic lighting --ar 3:4 --style raw --v 6.0
- **预埋钩子 (Growth Hacking)**：通过“晒出被 AI 痛骂的复盘截图”引爆私域。不在公域直接发包，而是用“私信领内测”漏斗沉淀核心微信社群用户储备。

### 11.3 TAM/SAM/SOM (Mock)
- **TAM**：国内知识工作者/考研党/独立开发者约 8,500 万。
- **SAM**：对个人效率与隐私有极客要求、苦于“伪勤奋”的群体约 4,200 万。
- **SOM**：初期通过小红书与 V2EX/GitHub 辐射，目标实现高转化的低获客成本活跃席位。

---

## 12. 风险与熔断 (Risk Register & Kill Criteria)

### 12.1 Kill Criteria (总监级“硬门槛”)
- **K1**：一旦被社区证实存在未经声明的主动外传用户明细行为，项目熔断。
- **K2**：AI 生成内容的合规性风险，月度合规警告次数 > 3 次，功能紧急降级。

---

## 13. 复盘与自省 (Builder's Journey)

### 13.1 独立骇客的 AI 杠杆 (AI-Ops)

```mermaid
graph LR
    A[Idea & Product Specs<br>项目白皮书] -->|Prompt/Context| B((AI Code Agent<br>Cline / Cursor))
    B -->|Generate| C_Tauri[Rust Tauri Backend]
    B -->|Generate| C_React[React Frontend]
    B -->|Generate| C_Ext[Chrome MV3 Extension]
    C_Tauri & C_React & C_Ext --> D{Error/Bug?}
    D -->|Yes| E[Human Diagnosis & Reprompt]
    E --> B
    D -->|No| F[Build & Release]
    
    style B fill:#f3e5f5,stroke:#8e24aa,stroke-width:2px
    style E fill:#fff8e1,stroke:#ffa000,stroke-width:2px
```

- **非技术背景的全栈实现**：作为缺少底层原生开发经验的 Builder，本项目的核心里程碑在于通过 "Human-In-The-Loop" 的 AI 协作模式（配合 Cline / Cursor / SkillPack），几乎以 0 现金成本完成了包含 Tauri 原生层、Rust 高性能采集器、React 前端及 Chrome 探针的全栈开发。
- **研发范式转移**：产品经理的职责从“画原型”向“系统架构师与 Prompt 工程师”重叠，极大地拓展了 Micro-SaaS 的个人能力边界。

### 13.2 排期策略（项目管理）
- **Q1 (Focus)**：跑通底层 Rust 采集引擎的稳定性与 SQLite 安全加固，修复 Chrome Native Messaging 通信死角。
- **Q2 (Growth)**：优化 AI 性格模型，全面兼容国内大模型（DeepSeek等），推演基于极低 API 成本的订阅制衍生。
