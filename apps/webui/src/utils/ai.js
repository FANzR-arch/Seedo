/*
[INPUT]  锛欼ntention, Stats, Config, DetailedActivityData
[OUTPUT] 锛歋tructured Daily Summary (Content, Score, Keywords)
[POS]    锛欰I Service Layer (Frontend)
[DECISION]锛欵ncapsulate LLM interactions here. Supports fallback to basic stats if detailed data is missing. Uses prompt engineering to enforce specific persona.
*/
import {
  getDailyReviewSystemPrompt,
  getCategorySuggestionSystemPrompt,
  getIntentWeightsPrompt,
} from "../prompts";

const toLocalDate = (input) => {
  if (input instanceof Date && !Number.isNaN(input.getTime())) {
    return new Date(input.getFullYear(), input.getMonth(), input.getDate());
  }
  if (typeof input === "string") {
    const match = input.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) {
      return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    }
    const parsed = new Date(input);
    if (!Number.isNaN(parsed.getTime())) {
      return new Date(
        parsed.getFullYear(),
        parsed.getMonth(),
        parsed.getDate(),
      );
    }
  }
  return null;
};

const formatDateYMD = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const redactSensitiveUrl = (url) =>
  String(url || "").replace(
    /([?&](?:key|api_key|apikey)=)[^&]+/gi,
    "$1***REDACTED***",
  );

const getReviewPeriodLabel = (timeRange, anchorDate) => {
  const anchor = toLocalDate(anchorDate) || toLocalDate(new Date());
  if (!anchor) return formatDateYMD(new Date());

  if (timeRange === "week") {
    const weekday = (anchor.getDay() + 6) % 7; // Monday = 0
    const start = new Date(anchor);
    start.setDate(start.getDate() - weekday);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return `${formatDateYMD(start)} ~ ${formatDateYMD(end)}`;
  }

  if (timeRange === "month") {
    const start = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const end = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
    return `${formatDateYMD(start)} ~ ${formatDateYMD(end)}`;
  }

  if (timeRange === "year") {
    const start = new Date(anchor.getFullYear(), 0, 1);
    const end = new Date(anchor.getFullYear(), 11, 31);
    return `${formatDateYMD(start)} ~ ${formatDateYMD(end)}`;
  }

  return formatDateYMD(anchor);
};

const DEFAULT_PROVIDER_CONFIG = {
  doubao: {
    baseURL: "https://ark.cn-beijing.volces.com/api/v3",
    model: "doubao-seed-1-6-251015",
  },
  openai: {
    baseURL: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
  },
  gemini: {
    baseURL: "https://generativelanguage.googleapis.com",
    model: "gemini-2.0-flash",
  },
  deepseek: {
    baseURL: "https://api.deepseek.com",
    model: "deepseek-chat",
  },
  custom: {
    baseURL: "",
    model: "",
  },
};

const inferProvider = (provider, baseURL) => {
  if (provider) return provider;
  const lowered = String(baseURL || "").toLowerCase();
  if (lowered.includes("generativelanguage.googleapis.com")) return "gemini";
  if (
    lowered.includes("volces") ||
    lowered.includes("volcengine") ||
    lowered.includes("ark.")
  )
    return "doubao";
  if (lowered.includes("deepseek")) return "deepseek";
  if (lowered.includes("openai")) return "openai";
  return "custom";
};

const normalizeAIConfig = (config = {}) => {
  const provider = inferProvider(config.provider, config.baseURL);
  const defaults =
    DEFAULT_PROVIDER_CONFIG[provider] || DEFAULT_PROVIDER_CONFIG.custom;
  return {
    ...config,
    provider,
    apiKey: String(config.apiKey || "").trim(),
    baseURL: String(config.baseURL || defaults.baseURL || "").trim(),
    model: String(config.model || defaults.model || "").trim(),
  };
};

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
    reviewAnchorDate = null,
  ) => {
    const normalizedConfig = normalizeAIConfig(config);
    if (!normalizedConfig.apiKey) {
      throw new Error("API Key is missing. Please configure it in Settings.");
    }
    const intentionText = String(intention || "").trim();

    const {
      apiKey,
      baseURL = "https://api.openai.com/v1",
      model = "gpt-4o",
      provider,
    } = normalizedConfig;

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
        const noisePattern = /^(New Tab|Loading|Sign in|Google Search)$/i;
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
              return `    鈥?${typeTag}${title} (${dMin}m)`;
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
        normalizedConfig,
      );
    } catch (e) {
      console.warn("Failed to get AI weights, using default weights", e);
      // Fallback: Default common sense weights
      const positive = [
        "Work",
        "Development",
        "Learning",
        "Research",
        "Coding",
        "Focus",
      ];
      const negative = ["Entertainment", "Social", "Games", "Video", "Fun"];
      availableCategories.forEach((cat) => {
        if (positive.some((p) => cat.toLowerCase().includes(p.toLowerCase())))
          weights[cat] = 1.0;
        else if (
          negative.some((n) => cat.toLowerCase().includes(n.toLowerCase()))
        )
          weights[cat] = -0.5;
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
      availableCategories.sort(
        (a, b) => (stats.categories[b] || 0) - (stats.categories[a] || 0),
      )[0],
    ]
      .filter(Boolean)
      .join(", ");

    // 3. Construct Prompt with Pre-calculated values
    const systemPrompt = getDailyReviewSystemPrompt(lang, timeRange);
    const reviewPeriodLabel = getReviewPeriodLabel(timeRange, reviewAnchorDate);

    // [Sandwich Prompting]
    // Strategy: Context -> Data -> Critical Constraints (at the end to override tool output noise)
    const userPrompt = `
[REVIEW CONTEXT]
Period: ${reviewPeriodLabel}
Intention: "${intentionText || "No explicit intention provided."}"

[DATA SUMMARY]
Total screen time: ${totalHours} hours
${dataContext}

[NON-NEGOTIABLE INSTRUCTIONS]
1. Fixed metrics (do not recalculate):
   - "score": ${localScore ?? 0}
   - "keywords": "${localKeywords ?? ""}"
2. Writing style and tone:
   - Start by praising concrete positives from the data.
   - If there are gaps, provide gentle and supportive guidance only.
   - Do NOT criticize, blame, mock, or use harsh language.
   - Keep the tone warm, enthusiastic, friendly, and human.
3. Never mention web search / search results / network tools in final content.
4. Final output must be valid JSON only.
5. "content" must be rich Markdown with clear sections and double line breaks.
6. Intention alignment is mandatory:
   - Parse intention into two parts: (a) on-screen/digital intentions, (b) offline/life intentions (e.g., eating out, cleaning, commuting, exercise, gaming/leisure).
   - For each key intention, explain evidence source: software log evidence, offline-event evidence, or currently not directly observable.
   - If an intention is not directly observable in software logs, do NOT treat it as failure. Use gentle wording like "not directly visible in software records".
   - Final suggestions must combine BOTH intention input and observed software data, not software data alone.
7. Include a short "Intent Alignment" subsection in content:
   - what matched well,
   - what is partially supported / uncertain,
   - one practical next step that respects both digital and offline intentions.
`;
    const isDoubaoModel =
      provider === "doubao" || (baseURL || "").includes("volces");

    try {
      let result;

      if (isDoubaoModel) {
        // Doubao branch: keep instructions simple and style-focused.
        const doubaoSystemPrompt =
          lang === "zh"
            ? `你是一位热情友好的时间管理教练和复盘搭档。请基于“用户意图输入 + 软件统计数据 + 离线活动线索”进行联合复盘：先肯定亮点并真诚夸奖，再给出温和、可执行的建议。禁止批评、指责、讽刺、打击式表达。`
            : `You are a warm, enthusiastic, and friendly productivity coach. Build a joint review from intention input + software stats + offline clues: praise concrete positives first, then provide gentle and actionable guidance. Never use blame, harsh criticism, or sarcasm.`;

        const doubaoUserPrompt = [
          `复盘区间：${reviewPeriodLabel}`,
          `我的意图：${intentionText || "未设定意图"}`,
          `屏幕使用总时长：${totalHours} 小时`,
          `活动记录：`,
          dataContext.substring(0, 2000),
          ``,
          `写作要求（必须遵守）：`,
          `- 先夸奖：至少指出 1-2 条具体做得好的行为，并真诚鼓励。`,
          `- 再建议：对于不足只做温和提醒和建设性建议，不要批评或否定。`,
          `- 语气热情友好，像可靠的朋友在支持我。`,
          `- 必须识别“线上意图”和“线下意图”（如吃饭、收拾卫生、出门、运动、娱乐等）。`,
          `- 对关键意图给出证据来源：软件记录可见 / 离线记录可见 / 当前不可直接观测。`,
          `- 若某意图在软件记录中不可见，不要判定失败；请用“当前数据不可直接观测”这类温和表达。`,
          `- 建议必须同时结合“意图输入”和“软件统计”，不能只盯屏幕时长。`,
          `- 给出 1 条最小可执行的下一步行动建议。`,
          ``,
          `请按以下 Markdown 结构输出：`,
          `1. 开场问候`,
          `2. 做得好的地方（具体证据）`,
          `3. 意图匹配度（线上 + 线下 + 证据来源）`,
          `4. 可优化点（温和建议）`,
          `5. 明天的一个小行动`,
          `6. 结尾鼓励`,
          ``,
          `提到应用名请使用反引号包裹（如 \`VS Code\`）。只输出 Markdown，不要输出其它格式。`,
        ].join("\n");
        const markdownContent = await AIService.executeRequest(
          doubaoSystemPrompt,
          doubaoUserPrompt,
          normalizedConfig,
          false,
          1,
        );
        // markdownContent should be a plain string
        const textContent =
          typeof markdownContent === "object"
            ? markdownContent.content || JSON.stringify(markdownContent)
            : String(markdownContent || "");
        result = {
          score: localScore,
          keywords: localKeywords,
          content: textContent,
        };
      } else {
        // 鏍囧噯 JSON 妯″紡锛圙PT-4, Gemini 绛夛級
        result = await AIService.executeRequest(
          systemPrompt,
          userPrompt,
          normalizedConfig,
          true,
          1,
        );
      }

      return {
        ...result,
        score: localScore, // Always enforce local score
        keywords: localKeywords, // Always enforce local keywords
      };
    } catch (e) {
      console.error(
        "[AI Service] Generation Failed, using Safe Mode Fallback",
        e,
      );

      // [Reliability] 2. Safe Mode Fallback (Local Generation)
      // If AI fails, we generate a template-based summary so user tokens aren't wasted and flow isn't broken.

      const templates = [
        {
          title: "Warm Check-in",
          intro:
            "AI is temporarily unavailable, but your effort and focus were still captured.",
          suggestion:
            "Pick one tiny improvement for tomorrow and keep momentum steady.",
        },
        {
          title: "Reliable Snapshot",
          intro:
            "The cloud response failed for now, so here is a local summary to keep your review flow unblocked.",
          suggestion:
            "You are doing better than you think. Keep one concrete next action simple and realistic.",
        },
        {
          title: "Quick Reflection",
          intro:
            "No AI response this time, but your data is safe and useful for reflection right now.",
          suggestion:
            "Review your top activity, keep what worked, and gently refine one thing tomorrow.",
        },
      ];

      const tpl = templates[Math.floor(Math.random() * templates.length)];
      const focusLevel =
        localScore >= 80
          ? "Excellent Focus"
          : localScore >= 60
            ? "Steady Progress"
            : "Needs Gentle Reset";

      const safeContent = `
### ${tpl.title}
> _${tpl.intro}_

#### Core Metrics
- **Focus Score**: **${localScore}** (${focusLevel})
- **Keywords**: **${localKeywords || "N/A"}**

#### What Went Well
- You still showed up and kept tracking.
- Main activity areas: ${dataContext
        .split("\n")
        .slice(0, 3)
        .map((l) => l.replace("- ", ""))
        .join(", ")} ...

#### Gentle Next Step
${tpl.suggestion}

> _This fallback summary was generated locally while AI service was unavailable._
`;
      return {
        score: localScore,
        keywords: localKeywords,
        content: safeContent.trim(),
      };
    }
  },

  /**
   * Get dynamic weights for categories based on intention
   */
  getIntentWeights: async (intention, categories, config) => {
    const systemPrompt = getIntentWeightsPrompt(categories);
    const userPrompt = `My Intention for today: "${intention || "None"}"`;
    const normalizedConfig = normalizeAIConfig(config);

    // Use a very low temperature for strict JSON
    const modifiedConfig = { ...normalizedConfig, temperature: 0.1 };
    return AIService.executeRequest(
      systemPrompt,
      userPrompt,
      modifiedConfig,
      true,
    );
  },

  /**
   * Get AI Suggestions for Activity Categorization
   * @param {Array} segments - List of activity segments {id, name, pageType, titles}
   * @param {Array} availableCategories - List of category names
   * @param {Object} config - AI Config
   * @returns {Promise<Object>} Map of id -> Category
   */
  getCategorySuggestions: async (segments, availableCategories, config) => {
    const normalizedConfig = normalizeAIConfig(config);
    if (!normalizedConfig.apiKey) throw new Error("API Key missing");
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
        normalizedConfig,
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
  executeRequest: async (
    systemPrompt,
    userPrompt,
    config,
    jsonMode = true,
    retryCount = 0,
  ) => {
    const normalizedConfig = normalizeAIConfig(config);
    const {
      apiKey,
      baseURL = "https://api.openai.com/v1",
      model = "gpt-4o",
      provider,
      temperature,
    } = normalizedConfig;

    if (!apiKey) {
      throw new Error("API Key is missing. Please configure it in Settings.");
    }
    if (provider === "custom" && !baseURL) {
      throw new Error("Custom provider requires API Endpoint (Base URL).");
    }
    if (!model) {
      throw new Error(
        "Model is missing. Please configure Model ID in Settings.",
      );
    }

    const resolvedTemperature =
      typeof temperature === "number" ? temperature : 0.5;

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
        temperature: resolvedTemperature,
        stream: false,
      };

      /* Payload Construction */
      if (isGemini) {
        // Native Gemini Payload Structure
        // Docs: https://ai.google.dev/api/rest/v1beta/models/generateContent
        payload = {
          contents: [
            {
              role: "user",
              parts: [{ text: userPrompt }], // Gemini doesn't strictly separate system prompt in contents list like OpenAI, but supports system_instruction
            },
          ],
          // Enable Google Search Grounding
          tools: [{ google_search_retrieval: {} }],
          system_instruction: {
            parts: [{ text: systemPrompt }],
          },
          generationConfig: {
            temperature: resolvedTemperature,
            response_mime_type: jsonMode ? "application/json" : "text/plain",
          },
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
          // Add explicit JSON instruction to system prompt to satisfy OpenAI/DeepSeek API requirement
          // when `response_format` is `json_object`.
          payload.messages[0].content += "\n\nYou must output valid JSON.";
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
        const redactedTargetUrl = redactSensitiveUrl(targetUrl);
        const debugHeaders = { ...fetchOptions.headers };
        if (debugHeaders.Authorization) {
          debugHeaders.Authorization = "Bearer ***REDACTED***";
        }
        console.log("[AI Proxy Debug] Payload:", {
          url: redactedTargetUrl,
          method: fetchOptions.method || "POST",
          headers: debugHeaders,
        });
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
              errorMsg =
                errorJson.error?.message || errorJson.message || errorMsg;
            } catch (e) {}
            throw new Error(`${errorMsg} (Target: ${redactedTargetUrl})`);
          }
        }
      } catch (err) {
        // Rust returns string error on failure
        let errorMsg = err?.message || String(err);

        // Parse the inner error response if it's Volcengine/OpenAI format but came as HTTP string
        const httpErrorMatch = String(errorMsg).match(
          /^HTTP\s+\d+\s*:\s*([\s\S]+)$/,
        );
        if (httpErrorMatch) {
          const bodyText = httpErrorMatch[1].trim();
          try {
            const inner = JSON.parse(bodyText);
            errorMsg = inner.error?.message || inner.message || errorMsg;
          } catch (e) {
            if (bodyText) {
              errorMsg = bodyText;
            }
          }
        }

        throw new Error(
          `${errorMsg} (Target: ${redactSensitiveUrl(targetUrl)})`,
        );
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
          console.warn(
            "[AI Service] JSON Parse Error - attempting rescue reformat",
            cleanedContent.substring(0, 100),
          );

          // [Rescue Pass] If AI returned plain text (e.g. from web search), ask it once more
          // to reformat the content into the required JSON structure.
          if (retryCount > 0 && cleanedContent.length > 20) {
            const rescueSystemPrompt = `You are a JSON formatter. Convert the user text into strict JSON only with this shape:
{"score": <number>, "keywords": "<string>", "content": "<markdown string>"}
If score is missing, use 50. If keywords are missing, use an empty string.`;
            const rescueUserPrompt = `Convert the following text into strict JSON:\n\n${cleanedContent.substring(0, 2000)}`;
            try {
              const rescued = await AIService.executeRequest(
                rescueSystemPrompt,
                rescueUserPrompt,
                normalizedConfig,
                true,
                0,
              );
              console.log("[AI Service] Rescue reformat succeeded.");
              return rescued;
            } catch (rescueErr) {
              console.warn(
                "[AI Service] Rescue reformat also failed:",
                rescueErr.message,
              );
            }
          }

          throw new Error(
            "Invalid JSON from AI. Raw content: " +
              cleanedContent.substring(0, 80) +
              "...",
          );
        }
      }

      return resultContent;
    } catch (e) {
      if (retryCount > 0) {
        console.warn(
          `[AI Service] Error encountered, retrying... (${retryCount} left)`,
          e,
        );
        return AIService.executeRequest(
          systemPrompt,
          userPrompt,
          normalizedConfig,
          jsonMode,
          retryCount - 1,
        );
      }

      // [Enhanced Error Reporting for 'Failed to fetch']
      if (e.message && e.message.includes("Failed to fetch")) {
        // Re-throw with more user-friendly context
        throw new Error(
          `Network Connection Failed. Please check: 1. Internet connection. 2. Proxy settings. 3. Valid API Endpoint URL. (Target: ${normalizedConfig.baseURL})`,
        );
      }

      throw e;
    }
  },
};
