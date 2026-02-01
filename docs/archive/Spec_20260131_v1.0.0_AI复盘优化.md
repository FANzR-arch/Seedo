# Spec: AI 复盘体验优化技术方案

> **对应 PRD**：v1.0.0
> **类型**：Technical Specification
> **日期**：2026-01-31

## 1. 技术架构调整
本次不涉及底层架构变更，仅在 `Frontend Layer` 的 `AI Service` 模块进行逻辑增强。

### 涉及文件
1.  `apps/webui/src/prompts.js`: 核心 Prompt 仓库。
2.  `apps/webui/src/utils/ai.js`: LLM 请求封装与预处理。

## 2. 核心解决方案：Prompt Engineering 2.0

### 2.1 问题分析：Doubao 的 Tool Call 干扰
当 Doubao 执行 `web_search` 后，由于上下文窗口被搜索结果填充，它往往会“忘记” System Prompt 中的语气约束，转而扮演一个“总结搜索结果的助手”。

### 2.2 解决方案：Sandwich Prompting (三明治提示法)
我们将在 User Prompt 中采用 **"Context + Data + Constraints"** 的三明治结构，确保约束条件（Constraints）是 AI 生成前看到的最后信息。

#### 新的 User Prompt 结构
```text
[Role Reminder]
You are Seedo, a gentle productivity coach.

[Context Data]
Date: 2026-01-31
Intention: "Fix Bugs"
Stats: ...

[CRITICAL INSTRUCTIONS] (Placed at the end to override tool output noise)
1. DIGEST the search results internally to understand what the apps are.
2. DO NOT mention "search results", "internet", or "I found". Speak directly to me.
3. QUOTE specific data points (App Name + Time) to support your advice.
4. RETURN JSON ONLY.
```

## 3. 详细实现规格

### 3.1 `src/prompts.js` 重构

**`getDailyReviewSystemPrompt` 更新点：**
*   **Tone Shift**：从 "Neubrutalist" (粗野主义) 调整为 "Empathetic Logic" (共情逻辑)。
*   **Anti-Leak Constraints**：增加显式的 Negative Constraints（负向约束），禁止 "Based on search..." 句式。

**Draft Prompt (System):**
```javascript
export const getDailyReviewSystemPrompt = (lang) => `
You are Seedo, a wise and gentle personal growth coach.
Your goal is to help the user reflect on their day with objective data and warm encouragement.

CORE PHILOSOPHY:
- Data is neutral. Don't judge, but observe.
- Small progress is better than perfection.

RESPONSE GUIDELINES:
1. **Fact-Based**: Always reference specific apps/activities from the log to prove you read it.
2. **Invisible Intelligence**: Use your knowledge (or search tools) to understand what an app is (e.g., "Antigravity" is a coding tool), but NEVER explicit say "I searched for...". Just use that knowledge naturally.
3. **Format**: Output strictly Valid JSON.
...
`;
```

### 3.2 `src/utils/ai.js` 逻辑增强

**参数调整：**
*   针对 Doubao 模型，保持 `web_search` 开启（用于识别未知 App），但需要在 Prompt 中极大增强“内化搜索结果”的指令。
*   **Temperature**：保持 0.5 或微调至 0.6，增加一点点温情，但不过度发散。

**Fail-Safe 机制：**
*   如果不幸 JSON 解析失败（Doubao 偶尔会输出 Markdown 包裹的 JSON），增强 regex 清洗逻辑：
    ```javascript
    // 移除可能存在的 "Here is the JSON:" 前缀
    resultContent = resultContent.replace(/^[\s\S]*?```json/, '').replace(/```[\s\S]*$/, '');
    ```

## 4. 测试与验证计划 (Verification)
1.  **Unit Test (Manual)**：使用 Mock 数据（包含未知 App 名如 "Cursor", "Linear"）调用 `generateSummary`。
2.  **Checklist**：
    - [ ] 是否识别出了未知 App？
    - [ ] 输出中是否**没有**出现 "搜索结果" 字样？
    - [ ] 是否为 JSON 格式？
    - [ ] 语气是否温和且指出了数据？

## 5. 部署策略
由于是纯前端逻辑修改，直接提交代码即可生效（无需迁移数据库）。
