/*
[INPUT]  ：Intention, Stats, Config, DetailedActivityData
[OUTPUT] ：Structured Daily Summary (Content, Score, Keywords)
[POS]    ：AI Service Layer (Frontend)
[DECISION]：Encapsulate LLM interactions here. Supports fallback to basic stats if detailed data is missing. Uses prompt engineering to enforce specific persona.
*/
import { getDailyReviewSystemPrompt, getCategorySuggestionSystemPrompt } from '../prompts';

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
    generateSummary: async (intention, stats, config, lang = 'en', aiData = null, timeRange = 'day') => {
        if (!config?.apiKey) {
            throw new Error("API Key is missing. Please configure it in Settings.");
        }

        const { apiKey, baseURL = "https://api.openai.com/v1", model = "gpt-4o", provider } = config;

        // 1. Prepare Data Context
        const totalHours = (stats.total / 3600).toFixed(1);
        let dataContext = "";

        if (aiData && Array.isArray(aiData) && aiData.length > 0) {
            // [Task 3.1] Use Detailed AI Data
            dataContext += "Detailed Activity Log (Grouped by App):\n";

            // Limit to top 15 apps to save tokens
            const relevantApps = aiData.slice(0, 15);

            relevantApps.forEach(app => {
                const appName = app.app;
                const category = app.category;
                const durationMin = (app.duration / 60).toFixed(0);

                if (durationMin < 2) return; // Skip < 2 min noise

                // Filter noise titles
                const noisePattern = /^(New Tab|Loading|Sign in|Google Search|百度一下)$/i;
                const validDetails = (app.details || []).filter(d => !noisePattern.test(d.title || ''));

                dataContext += `- [${category}] ${appName}: ${durationMin} min\n`;

                if (validDetails.length > 0) {
                    // Add top 3 specific meaningful pages
                    const detailsText = validDetails.slice(0, 3).map(d => {
                        const dMin = (d.duration / 60).toFixed(0);
                        const typeTag = d.page_type ? `[${d.page_type.toUpperCase()}] ` : '';
                        // Truncate title
                        let title = d.title || d.url || 'Unknown';
                        if (title.length > 40) title = title.substring(0, 40) + '...';
                        return `    • ${typeTag}${title} (${dMin}m)`;
                    }).join('\n');
                    dataContext += detailsText + '\n';
                }
            });
        } else {
            // Fallback to Stats Aggregation
            const categories = Object.entries(stats.categories || {})
                .map(([cat, dur]) => `${cat}: ${(dur / 3600).toFixed(1)}h`)
                .join(', ');

            const topApps = (stats.stats || []).slice(0, 5).map(app =>
                `${app.process_name} (${(app.total_duration / 60).toFixed(0)}m)`
            ).join(', ');

            dataContext = `- Category Breakdown: ${categories}\n- Top Apps: ${topApps}`;
        }

        // 2. Construct Prompt using Helper from prompts.js
        const systemPrompt = getDailyReviewSystemPrompt(lang, timeRange);

        // [Sandwich Prompting]
        // Strategy: Context -> Data -> Critical Constraints (at the end to override tool output noise)
        const userPrompt = `
[CONTEXT | 背景]
日期: ${new Date().toLocaleDateString()}
我的意图: "${intention || '未设定具体意图，只是在过这一天。'}"

[DATA LOG | 数据记录]
总屏幕时间: ${totalHours} 小时
${dataContext}

[CRITICAL INSTRUCTION | 关键指令]
1. 消化上述数据。如果你看到不认识的 App，利用你的内部知识或搜索工具去理解它们。
2. **重要**：最终输出中**绝对不要**提及“搜索结果”、“网络”、“通过搜索发现”等字眼。
3. 引用具体的 App 名称和时长来支持你的建议。
4. **格式强制**：必须仅返回合法的 JSON 字符串。
   - 不要使用 markdown 代码块（如 \`\`\`json）。
   - 不要包含任何其他前言或后语。
   - 必须以 '{' 开头，以 '}' 结尾。
`;

        return AIService.executeRequest(systemPrompt, userPrompt, config, true);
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
        const batch = segments.slice(0, 20).map(seg => ({
            id: seg.id,
            name: seg.name,
            pageType: seg.pageType || 'N/A',
            titles: (seg.titles || []).slice(0, 3) // Provide top 3 context titles
        }));

        const systemPrompt = getCategorySuggestionSystemPrompt(availableCategories);
        const userPrompt = `Please classify the following activities:\n${JSON.stringify(batch, null, 2)}`;

        try {
            const response = await AIService.executeRequest(systemPrompt, userPrompt, config, true);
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
        const { apiKey, baseURL = "https://api.openai.com/v1", model = "gpt-4o", provider } = config;

        console.log(`[AI Service] Executing request model: ${model} (${provider})`);

        const isDoubao = provider === 'doubao';
        const endpointSuffix = isDoubao ? '/responses' : '/chat/completions';
        const targetUrl = `${baseURL.replace(/\/+$/, '')}${endpointSuffix}`;

        let payload = {
            model: model,
            temperature: 0.5, // Lower temperature for classification
            stream: false
        };

        if (isDoubao) {
            payload.input = [
                { role: "system", content: [{ type: "input_text", text: systemPrompt }] },
                { role: "user", content: [{ type: "input_text", text: userPrompt }] }
            ];
            payload.tools = [{ type: "web_search" }];
            if (jsonMode) {
                payload.text = { format: { type: "json_object" } };
            }
        } else {
            payload.messages = [
                { role: "system", content: systemPrompt },
                { role: "user", content: userPrompt }
            ];
            if (jsonMode) {
                payload.response_format = { type: "json_object" };
            }
        }

        const response = await fetch(targetUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify(payload)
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
                const messageBlock = data.output.find(block => block.type === 'message' && block.role === 'assistant');
                if (messageBlock?.content) {
                    resultContent = messageBlock.content.map(item => item.text || item.content || "").join('\n');
                }
            }
            if (!resultContent) {
                const message = data.output?.choices?.[0]?.message || data.choices?.[0]?.message;
                resultContent = message?.content || "";
            }
        } else {
            resultContent = data.choices?.[0]?.message?.content || "";
        }

        if (jsonMode && typeof resultContent === 'string') {
            // [Fail-Safe] Clean Markdown fencing and potential prefixes
            resultContent = resultContent
                .replace(/^[\s\S]*?```json\n?/, '') // Remove anything before ```json
                .replace(/\n?```[\s\S]*$/, '')      // Remove anything after ```
                .trim();

            try {
                return JSON.parse(resultContent);
            } catch (e) {
                console.error("JSON Parse Error", resultContent);
                throw new Error("Invalid JSON from AI. Raw content: " + resultContent.substring(0, 50) + "...");
            }
        }

        return resultContent;
    }
};
