/*
[INPUT]  ：Intention, Stats, Config, DetailedActivityData
[OUTPUT] ：Structured Daily Summary (Content, Score, Keywords)
[POS]    ：AI Service Layer (Frontend)
[DECISION]：Encapsulate LLM interactions here. Supports fallback to basic stats if detailed data is missing. Uses prompt engineering to enforce specific persona.
*/
import { getDailyReviewSystemPrompt } from '../prompts';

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

        const { apiKey, baseURL = "https://api.openai.com/v1", model = "gpt-4o" } = config;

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
                } else if (app.details && app.details.length > 0) {
                    // Fallback if all were filtered, just take the first one
                    let d = app.details[0];
                    let title = d.title || d.url || 'Unknown';
                    if (title.length > 30) title = title.substring(0, 30) + '...';
                    dataContext += `    • ${title} (${(d.duration / 60).toFixed(0)}m)\n`;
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
        const systemPrompt = getDailyReviewSystemPrompt(lang);

        const userPrompt = `
Date: ${new Date().toLocaleDateString()}
My Intention: "${intention || 'No specific intention set.'}"

Actual Data:
- Total Screen Time: ${totalHours} hours
${dataContext}

Analyze my ${timeRange}. Did I walk the talk? Give me the JSON summary.
`;

        try {
            console.log(`[AI Service] Generating summary with model: ${model} at ${baseURL}...`);
            const targetUrl = `${baseURL.replace(/\/+$/, '')}/chat/completions`; // Ensure no trailing slash issues

            const response = await fetch(targetUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${apiKey}`
                },
                body: JSON.stringify({
                    model: model,
                    messages: [
                        { role: "system", content: systemPrompt },
                        { role: "user", content: userPrompt }
                    ],
                    temperature: 0.7,
                    response_format: { type: "json_object" }
                })
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                console.error("[AI Service] API Error Details:", errorData);
                throw new Error(errorData.error?.message || `API Error: ${response.status} ${response.statusText}`);
            }

            const data = await response.json();
            const resultContent = data.choices[0].message.content;

            // Parse JSON response
            try {
                const parsed = JSON.parse(resultContent);
                return {
                    content: parsed.content,
                    score: parsed.score,
                    keywords: parsed.keywords
                };
            } catch (e) {
                console.error("Failed to parse AI response as JSON", resultContent);
                throw new Error("AI returned invalid format.");
            }

        } catch (error) {
            console.error("AI Generation Failed:", error);

            // Helpful hints for common errors
            if (error.message.includes('Failed to fetch')) {
                throw new Error(`Network Error: Ensure the API URL is reachable from this app. If using a custom local model, check CORS settings.`);
            }

            throw error;
        }
    }
};
