/*
[INPUT]  ：Intention, Stats, Config, DetailedActivityData
[OUTPUT] ：Structured Daily Summary (Content, Score, Keywords)
[POS]    ：AI Service Layer (Frontend)
[DECISION]：Encapsulate LLM interactions here. Supports fallback to basic stats if detailed data is missing. Uses prompt engineering to enforce specific persona.
*/
import {
  getDailyReviewSystemPrompt,
  getCategorySuggestionSystemPrompt,
  getIntentWeightsPrompt,
} from "../prompts";

export const AIService = {
  /**
   * Generate a daily summary based on intention and activity stats
   * @param {string} intention - User's intention for the day
   * @param {Object} stats - Activity statistics from DB
   * @param {Object} config - AI Configuration (apiKey, baseURL, model)
   * @param {string} lang - Language code ('zh' or 'en')
   * @param {Array} aiData - [Optional] Detailed activity data for richer context
   * @param {string} timeRange - 'day', 'week', 'month', 'year'
   * @returns {Promise<Object>} Structured summary { content, score, keywords }
   */
  generateSummary: async (
    intention,
    stats,
    config,
    lang = "en",
    aiData = null,
    timeRange = "day",
  ) => {
    if (!config?.apiKey) {
      throw new Error("API Key is missing. Please configure it in Settings.");
    }

    const {
      apiKey,
      baseURL = "https://api.openai.com/v1",
      model = "gpt-4o",
      provider,
    } = config;

    // 1. Prepare Data Context
    const totalHours = (stats.total / 3600).toFixed(1);
    let dataContext = "";

    if (aiData && Array.isArray(aiData) && aiData.length > 0) {
      // [Task 3.1] Use Detailed AI Data
      dataContext += "Detailed Activity Log (Grouped by App):\n";

      // Limit to top 15 apps to save tokens
      const relevantApps = aiData.slice(0, 15);

      relevantApps.forEach((app) => {
        const appName = app.app;
        const category = app.category;
        const durationMin = (app.duration / 60).toFixed(0);

        if (durationMin < 2) return; // Skip < 2 min noise

        // Filter noise titles
        const noisePattern =
          /^(New Tab|Loading|Sign in|Google Search|百度一下)$/i;
        const validDetails = (app.details || []).filter(
          (d) => !noisePattern.test(d.title || ""),
        );

        dataContext += `- [${category}] ${appName}: ${durationMin} min\n`;

        if (validDetails.length > 0) {
          // Add top 3 specific meaningful pages
          const detailsText = validDetails
            .slice(0, 3)
            .map((d) => {
              const dMin = (d.duration / 60).toFixed(0);
              const typeTag = d.page_type
                ? `[${d.page_type.toUpperCase()}] `
                : "";
              // Truncate title
              let title = d.title || d.url || "Unknown";
              if (title.length > 40) title = title.substring(0, 40) + "...";
              return `    • ${typeTag}${title} (${dMin}m)`;
            })
            .join("\n");
          dataContext += detailsText + "\n";
        }
      });
    } else {
      // Fallback to Stats Aggregation
      const categories = Object.entries(stats.categories || {})
        .map(([cat, dur]) => `${cat}: ${(dur / 3600).toFixed(1)}h`)
        .join(", ");

      const topApps = (stats.stats || [])
        .slice(0, 5)
        .map(
          (app) =>
            `${app.process_name} (${(app.total_duration / 60).toFixed(0)}m)`,
        )
        .join(", ");

      dataContext = `- Category Breakdown: ${categories}\n- Top Apps: ${topApps}`;
    }

    // 2. [v4.5] LOCAL SCORE & KEYWORDS CALCULATION (DUAL-BRAIN)
    // 2.1 Get Intent Weights from AI (Lightweight call)
    const availableCategories = Object.keys(stats.categories || {});
    let weights = {};
    try {
      weights = await AIService.getIntentWeights(
        intention,
        availableCategories,
        config,
      );
    } catch (e) {
      console.warn("Failed to get AI weights, using default weights", e);
      // Fallback: Default common sense weights
      const positive = ["Work", "Development", "Learning", "Research", "Coding", "Focus"];
      const negative = ["Entertainment", "Social", "Games", "Video", "Fun"];
      availableCategories.forEach((cat) => {
        if (positive.some((p) => cat.toLowerCase().includes(p.toLowerCase()))) weights[cat] = 1.0;
        else if (negative.some((n) => cat.toLowerCase().includes(n.toLowerCase()))) weights[cat] = -0.5;
        else weights[cat] = 0.0;
      });
    }

    // 2.2 Calculate Local Score
    let weightedSum = 0;
    let totalSec = 0;
    Object.entries(stats.categories || {}).forEach(([cat, sec]) => {
      const weight = weights[cat] !== undefined ? weights[cat] : 0;
      weightedSum += sec * weight;
      totalSec += sec;
    });

    // Score Normalize: Map -1~1 range to 0~100.
    // Basic formula: ((avg_weight + 1) / 2) * 100
    const avgWeight = totalSec > 0 ? weightedSum / totalSec : 0;
    const localScore = Math.round(((avgWeight + 1) / 2) * 100);

    // 2.3 Extract Local Keywords
    // Top 3 Apps + Top 1 Category
    const localKeywords = [
      ...(stats.stats || []).slice(0, 3).map((a) => a.process_name),
      availableCategories.sort((a, b) => (stats.categories[b] || 0) - (stats.categories[a] || 0))[0],
    ]
      .filter(Boolean)
      .join(", ");

    // 3. Construct Prompt with Pre-calculated values
    const systemPrompt = getDailyReviewSystemPrompt(lang, timeRange);

    // [Sandwich Prompting]
    // Strategy: Context -> Data -> Critical Constraints (at the end to override tool output noise)
    const userPrompt = `
[CONTEXT | 背景]
日期: ${new Date().toLocaleDateString()}
我的意图: "${intention || "未设定具体意图，只是在过这一天。"}"

[DATA LOG | 数据记录]
总屏幕时间: ${totalHours} 小时
${dataContext}

[CRITICAL INSTRUCTION | 关键指令]
1. 我已经根据逻辑算法计算出了今日的表现：**专注分为 ${localScore ?? 0}**，**关键词为 ${localKeywords ?? ""}**。
2. 请直接在你的复盘文案中引用这两个数据，**严禁自行重新计算分数**。
3. 你的任务是：根据 ${localScore ?? 0} 分的高低（如果是高分请鼓励，低分请温和提醒或毒舌指出摸鱼情况），结合具体的数据日志，写一段极具洞察力的复盘。
4. **重要**：最终输出中**绝对不要**提及“搜索结果”、“网络”等词。
5. **格式强制**：必须仅返回合法的 JSON。
   - 必须包含 "score": ${localScore ?? 0}, "keywords": "${localKeywords ?? ""}"
   - "content": "Markdown 格式的复盘文案"
`;

    try {
      // [Reliability] 1. Try AI Generation with Retry
      const result = await AIService.executeRequest(systemPrompt, userPrompt, config, true, 1); // 1 Retry
      return {
        ...result,
        score: localScore, // Always enforce local score
        keywords: localKeywords, // Always enforce local keywords
      };
    } catch (e) {
      console.error("[AI Service] Generation Failed, using Safe Mode Fallback", e);

      // [Reliability] 2. Safe Mode Fallback (Local Generation)
      // If AI fails, we generate a template-based summary so user tokens aren't wasted and flow isn't broken.

      const templates = [
        {
          title: "🧘‍♀️ 正念回顾 (Mindful Review)",
          intro: "虽然 AI 暂时失联，但您的每一份专注都已被记录。让我们回归数据本身，感受时间的纹理。",
          suggestion: "有些日子是用来冲刺的，有些日子是用来调整的。接纳当下的状态，就是最好的休息。"
        },
        {
          title: "🛡️ 数据守护 (Data Guardian)",
          intro: "AI 服务似乎遇到了网络波动，但别担心，您的数据安然无恙。以下是基于算法生成的客观简报。",
          suggestion: "技术偶尔会犯错，但您的努力不会白费。建议稍后手动补充一些定性感受。"
        },
        {
          title: "⚡ 极简战报 (Quick Brief)",
          intro: "由于云端服务响应超时，我们在本地为您快速生成了核心数据摘要，确保复盘流程不中断。",
          suggestion: "高效的复盘不一定需要华丽的辞藻，核心数据的回顾往往更能直击本质。"
        }
      ];

      const tpl = templates[Math.floor(Math.random() * templates.length)];
      const focusLevel = localScore >= 80 ? "🔥 高度专注" : localScore >= 60 ? "⚖️ 保持平稳" : "🍃 需要调整";

      const safeContent = `
### ${tpl.title}
> _${tpl.intro}_

#### 🌟 核心指标
- **专注评分**: **${localScore}** (${focusLevel})
- **年度关键词**: **${localKeywords}**

#### 📊 数据透视
- **总投入**: ${totalHours} 小时
- **主要阵地**: ${dataContext.split("\n").slice(0, 3).map(l => l.replace("- ", "")).join(", ")} ...
- **时间分布**: _(请参考左侧统计图表)_

💡 **小建议**: ${tpl.suggestion}

---
\`\`\`text
[System Log]
Error: ${e.message || "Unknown Network/Parse Error"}
Wait 30s and try again if you need AI analysis.
\`\`\`
`;
      return {
        score: localScore,
        keywords: localKeywords,
        content: safeContent.trim()
      };
    }
  },

  /**
   * Get dynamic weights for categories based on intention
   */
  getIntentWeights: async (intention, categories, config) => {
    const systemPrompt = getIntentWeightsPrompt(categories);
    const userPrompt = `My Intention for today: "${intention || "None"}"`;

    // Use a very low temperature for strict JSON
    const modifiedConfig = { ...config, temperature: 0.1 };
    return AIService.executeRequest(systemPrompt, userPrompt, modifiedConfig, true);
  },

  /**
   * Get AI Suggestions for Activity Categorization
   * @param {Array} segments - List of activity segments {id, name, pageType, titles}
   * @param {Array} availableCategories - List of category names
   * @param {Object} config - AI Config
   * @returns {Promise<Object>} Map of id -> Category
   */
  getCategorySuggestions: async (segments, availableCategories, config) => {
    if (!config?.apiKey) throw new Error("API Key missing");
    if (!segments || segments.length === 0) return {};

    // 1. Prepare Data
    // Limit to 20 items per batch to avoid token limits
    const batch = segments.slice(0, 20).map((seg) => ({
      id: seg.id,
      name: seg.name,
      pageType: seg.pageType || "N/A",
      titles: (seg.titles || []).slice(0, 3), // Provide top 3 context titles
    }));

    const systemPrompt = getCategorySuggestionSystemPrompt(availableCategories);
    const userPrompt = `Please classify the following activities:\n${JSON.stringify(batch, null, 2)}`;

    try {
      const response = await AIService.executeRequest(
        systemPrompt,
        userPrompt,
        config,
        true,
      );
      // If response is { category: "Coding" } structure?
      // Prompt asks for Key-Value Map.
      return response;
    } catch (e) {
      console.error("Category Suggestion Failed", e);
      throw e;
    }
  },

  /**
   * Internal Helper to Execute LLM Request (Reusable)
   */
  executeRequest: async (systemPrompt, userPrompt, config, jsonMode = true, retryCount = 0) => {
    const {
      apiKey,
      baseURL = "https://api.openai.com/v1",
      model = "gpt-4o",
      provider,
    } = config;

    console.log(`[AI Service] Executing request model: ${model} (${provider})`);

    try {
      const isDoubao = provider === "doubao";
      const isGemini = provider === "gemini";

      // [Robustness] Normalize Base URL
      // Remove trailing slashes
      let normalizedBaseURL = baseURL.replace(/\/+$/, "");
      // Ensure protocol is present
      if (!normalizedBaseURL.startsWith("http")) {
        normalizedBaseURL = `https://${normalizedBaseURL}`;
      }

      // Construct Target URL
      let targetUrl = normalizedBaseURL;

      if (isGemini) {
        // Native Gemini API: Override targetUrl to standard Google AI Studio endpoint
        // We rely on 'model' and 'apiKey' from config
        targetUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      } else {
        // Default OpenAI compatible suffix (Now used by doubao, custom, openai, deepseek)
        targetUrl += "/chat/completions";
      }

      let payload = {
        model: model,
        temperature: 0.5, // Lower temperature for classification
        stream: false,
      };

      /* Payload Construction */
      if (isGemini) {
        // Native Gemini Payload Structure
        // Docs: https://ai.google.dev/api/rest/v1beta/models/generateContent
        payload = {
          contents: [{
            role: "user",
            parts: [{ text: userPrompt }] // Gemini doesn't strictly separate system prompt in contents list like OpenAI, but supports system_instruction
          }],
          // Enable Google Search Grounding
          tools: [{ google_search_retrieval: {} }],
          system_instruction: {
            parts: [{ text: systemPrompt }]
          },
          generationConfig: {
            temperature: 0.5,
            response_mime_type: jsonMode ? "application/json" : "text/plain"
          }
        };
      } else {
        payload.messages = [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ];
        // Retain web search for Doubao if specifically needed by Volces standard compatible API
        if (isDoubao) {
          // Note: Official Volces API tools parameter needs specific format if enabled.
          // MVP: Leaving standard chat/completions to avoid breaking schema.
          // payload.tools = ...
        }

        if (jsonMode && !isDoubao) {
          // [Fix] Doubao lite/seed models often throw HTTP 400 if response_format is provided.
          // We rely on prompt engineering and our robust regex JSON extractor for Doubao.
          payload.response_format = { type: "json_object" };
        }
      }

      const fetchOptions = {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      };

      // Add Bearer Token only if NOT Gemini (Gemini uses query param ?key=...)
      if (!isGemini) {
        fetchOptions.headers["Authorization"] = `Bearer ${apiKey}`;
      }

      // [Debug]
      // console.log("Fetching:", targetUrl);

      // [v4.5.1] Bypass browser CORS / Proxy issues by using Rust backend
      let rawResponseText = "";
      try {
        console.log("[AI Proxy Debug] Payload:", { url: targetUrl, method: fetchOptions.method || "POST", headers: fetchOptions.headers });
        if (window.__TAURI__?.core?.invoke) {
          rawResponseText = await window.__TAURI__.core.invoke("ai_proxy", {
            url: targetUrl,
            method: fetchOptions.method || "POST",
            headers: fetchOptions.headers,
            body: fetchOptions.body,
          });
        } else {
          // Fallback to browser fetch for strictly web environments
          const response = await fetch(targetUrl, fetchOptions);
          rawResponseText = await response.text();
          if (!response.ok) {
            let errorMsg = `API Error: ${response.status} ${response.statusText}`;
            try {
              const errorJson = JSON.parse(rawResponseText);
              errorMsg = errorJson.error?.message || errorJson.message || errorMsg;
            } catch (e) { }
            throw new Error(`${errorMsg} (Target: ${targetUrl})`);
          }
        }
      } catch (err) {
        // Rust returns string error on failure
        let errorMsg = err.message || err.toString();

        // Parse the inner error response if it's Volcengine/OpenAI format but came as HTTP string
        if (typeof err === 'string' && err.startsWith("HTTP ")) {
          const parts = err.split(" - ");
          if (parts.length > 1) {
            try {
              const inner = JSON.parse(parts[1]);
              errorMsg = inner.error?.message || inner.message || err;
            } catch (e) { }
          }
        }

        throw new Error(`${errorMsg} (Target: ${targetUrl})`);
      }

      const data = JSON.parse(rawResponseText);
      let resultContent = "";

      if (isGemini) {
        // Native Gemini Response Parsing
        try {
          resultContent = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
        } catch (e) {
          console.error("Gemini Parse Error", data);
        }
      } else {
        // OpenAI standard format (which Doubao now uses via /chat/completions)
        resultContent = data.choices?.[0]?.message?.content || "";
      }

      if (jsonMode && typeof resultContent === "string") {
        // [Fail-Safe] Clean Markdown fencing and find strict JSON boundaries
        let cleanedContent = resultContent
          .replace(/^[\s\S]*?```json\n?/, "")
          .replace(/\n?```[\s\S]*$/, "")
          .trim();

        const firstBrace = cleanedContent.indexOf("{");
        const lastBrace = cleanedContent.lastIndexOf("}");

        if (firstBrace !== -1 && lastBrace !== -1) {
          // Only modify if reasonable bound found
          const potential = cleanedContent.substring(firstBrace, lastBrace + 1);
          if (potential.length > 2) cleanedContent = potential;
        }

        const parseOrSanitize = (text) => {
          try {
            return JSON.parse(text);
          } catch (e) {
            // [Retry] Attempt to sanitize frequent JSON errors (e.g. unescaped Windows paths)
            // Regex logic: Find a backslash that is NOT followed by valid escape chars [" \ / b f n r t u]
            // Replace \C with \\C
            try {
              const sanitized = text.replace(/\\(?!["\\/bfnrtu])/g, "\\\\");
              return JSON.parse(sanitized);
            } catch (e2) {
              throw e; // Rethrow original or new error
            }
          }
        };

        try {
          return parseOrSanitize(cleanedContent);
        } catch (e) {
          console.error("JSON Parse Error (Primary & Retry)", cleanedContent);
          throw new Error(
            "Invalid JSON from AI. Raw content: " +
            cleanedContent.substring(0, 50) +
            "..."
          );
        }
      }

      return resultContent;

    } catch (e) {
      if (retryCount > 0) {
        console.warn(`[AI Service] Error encountered, retrying... (${retryCount} left)`, e);
        return AIService.executeRequest(systemPrompt, userPrompt, config, jsonMode, retryCount - 1);
      }

      // [Enhanced Error Reporting for 'Failed to fetch']
      if (e.message && e.message.includes("Failed to fetch")) {
        // Re-throw with more user-friendly context
        throw new Error(`Network Connection Failed. Please check: 1. Internet connection. 2. Proxy settings. 3. Valid API Endpoint URL. (Target: ${config.baseURL})`);
      }

      throw e;
    }
  },
};
