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

    const result = await AIService.executeRequest(systemPrompt, userPrompt, config, true);
    // Ensure we return the authoritative local score/keywords
    return {
      ...result,
      score: localScore,
      keywords: localKeywords,
    };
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
  executeRequest: async (systemPrompt, userPrompt, config, jsonMode = true) => {
    const {
      apiKey,
      baseURL = "https://api.openai.com/v1",
      model = "gpt-4o",
      provider,
    } = config;

    console.log(`[AI Service] Executing request model: ${model} (${provider})`);

    const isDoubao = provider === "doubao";
    const endpointSuffix = isDoubao ? "/responses" : "/chat/completions";
    const targetUrl = `${baseURL.replace(/\/+$/, "")}${endpointSuffix}`;

    let payload = {
      model: model,
      temperature: 0.5, // Lower temperature for classification
      stream: false,
    };

    if (isDoubao) {
      payload.input = [
        {
          role: "system",
          content: [{ type: "input_text", text: systemPrompt }],
        },
        { role: "user", content: [{ type: "input_text", text: userPrompt }] },
      ];
      payload.tools = [{ type: "web_search" }];
      if (jsonMode) {
        payload.text = { format: { type: "json_object" } };
      }
    } else {
      payload.messages = [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ];
      if (jsonMode) {
        payload.response_format = { type: "json_object" };
      }
    }

    const response = await fetch(targetUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
    });

    const rawResponseText = await response.text();
    if (!response.ok) {
      let errorMsg = `API Error: ${response.status} ${response.statusText}`;
      try {
        const errorJson = JSON.parse(rawResponseText);
        errorMsg = errorJson.error?.message || errorJson.message || errorMsg;
      } catch (e) { }
      throw new Error(errorMsg);
    }

    const data = JSON.parse(rawResponseText);
    let resultContent = "";

    if (isDoubao) {
      if (Array.isArray(data.output)) {
        const messageBlock = data.output.find(
          (block) => block.type === "message" && block.role === "assistant",
        );
        if (messageBlock?.content) {
          resultContent = messageBlock.content
            .map((item) => item.text || item.content || "")
            .join("\n");
        }
      }
      if (!resultContent) {
        const message =
          data.output?.choices?.[0]?.message || data.choices?.[0]?.message;
        resultContent = message?.content || "";
      }
    } else {
      resultContent = data.choices?.[0]?.message?.content || "";
    }

    if (jsonMode && typeof resultContent === "string") {
      // [Fail-Safe] Clean Markdown fencing and potential prefixes
      resultContent = resultContent
        .replace(/^[\s\S]*?```json\n?/, "") // Remove anything before ```json
        .replace(/\n?```[\s\S]*$/, "") // Remove anything after ```
        .trim();

      try {
        return JSON.parse(resultContent);
      } catch (e) {
        console.error("JSON Parse Error", resultContent);
        throw new Error(
          "Invalid JSON from AI. Raw content: " +
          resultContent.substring(0, 50) +
          "...",
        );
      }
    }

    return resultContent;
  },
};
