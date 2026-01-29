/**
 * AI Service for Seedo
 * Handles communication with LLM providers (OpenAI compatible)
 */

export const AIService = {
    /**
     * Generate a daily summary based on intention and activity stats
     * @param {string} intention - User's intention for the day
     * @param {Object} stats - Activity statistics from DB
     * @param {Object} config - AI Configuration (apiKey, baseURL, model)
     * @param {string} lang - Language code ('zh' or 'en')
     * @returns {Promise<Object>} Structured summary { content, score, keywords }
     */
    generateSummary: async (intention, stats, config, lang = 'en', timeRange = 'day') => {
        if (!config?.apiKey) {
            throw new Error("API Key is missing. Please configure it in Settings.");
        }

        const { apiKey, baseURL = "https://api.openai.com/v1", model = "gpt-4o" } = config;

        // 1. Prepare Data Context
        const totalHours = (stats.total / 3600).toFixed(1);
        const categories = Object.entries(stats.categories)
            .map(([cat, dur]) => `${cat}: ${(dur / 3600).toFixed(1)}h`)
            .join(', ');

        const topApps = stats.stats.slice(0, 5).map(app =>
            `${app.process_name} (${(app.total_duration / 60).toFixed(0)}m)`
        ).join(', ');

        // 2. Construct Prompt with Language Support
        const languageInstruction = lang === 'zh'
            ? 'You MUST respond in Simplified Chinese (简体中文). All text in the JSON output must be in Chinese.'
            : 'You MUST respond in English.';

        const systemPrompt = `You are a sharp, witty, and emotionally intelligent personal productivity assistant. 
Your goal is to review the user's ${timeRange} based on their "Intention" vs "Actual Activity".
${languageInstruction}
Output MUST be valid JSON only, no markdown fencing.

Structure:
{
  "score": <0-100, integer, based on focus alignment>,
  "keywords": <comma-separated string of 3-5 tags, e.g., "Deep Work, Doom Scrolling">,
  "content": <String, 100-150 words. Be "Neubrutalist" in style: direct, raw, slightly roasting if lazy, highly encouraging if productive. Do not be generic.>
}`;

        const userPrompt = `
Date: ${new Date().toLocaleDateString()}
My Intention: "${intention || 'No specific intention set.'}"

Actual Data:
- Total Screen Time: ${totalHours} hours
- Category Breakdown: ${categories}
- Top Apps: ${topApps}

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
