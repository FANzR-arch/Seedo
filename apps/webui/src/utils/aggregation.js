/*
[INPUT]  ：Raw Activities Array (from DB)
[OUTPUT] ：Aggregated Activity Segments (for UI & AI)
[POS]    ：Frontend Utility (Data Processing Layer)
[DECISION]：Perform aggregation on frontend to allow real-time toggling and avoid complex backend migrations for now.
            Aggregation Logic:
            - Web: Domain + PageType (e.g., "bilibili.com::video")
            - App: Process Name (e.g., "Code.exe")
*/

/**
 * Extract domain from URL or Title
 * @param {string} url
 * @returns {string} domain (e.g., "bilibili.com") or original string
 */
const extractDomain = (url) => {
    if (!url) return 'Unknown';
    try {
        // Handle cases where url might be just a domain string already
        if (!url.startsWith('http') && !url.includes('://')) {
            // Check if it looks like a domain
            if (url.includes('.') && !url.includes(' ')) return url;
            return url;
        }
        const hostname = new URL(url).hostname;
        return hostname.replace(/^www\./, '');
    } catch (e) {
        return url; // Fallback to raw string
    }
};

/**
 * Generate a unique key for aggregation
 * @param {Object} item - Activity item
 * @returns {string} Aggregation ID
 */
export const getAggregationKey = (item) => {
    // Check for Browser Activity
    // Logic: Defined as 'Browser' app name OR web-like process name (e.g. chrome.exe is handled by backend usually, but data might vary)
    // Actually, backend usually normalizes browser data.
    // If we have URL or PageType, treat as Web.
    const isWeb = !!(item.url || (item.page_type && item.page_type !== 'unknown'));

    if (isWeb) {
        const domain = extractDomain(item.url || item.process_name);
        // Normalize page_type: null/undefined -> 'unknown'
        const pageType = item.page_type || 'unknown';
        return `WEB::${domain}::${pageType}`;
    } else {
        return `APP::${item.process_name}`;
    }
};

/**
 * Aggregate raw activity logs into meaningful segments
 * @param {Array} activities - List of raw activity objects
 * @returns {Array} List of aggregated segments
 */
export const aggregateActivities = (activities) => {
    if (!Array.isArray(activities) || activities.length === 0) return [];

    const map = new Map();

    activities.forEach(item => {
        const key = getAggregationKey(item);

        if (!map.has(key)) {
            // Initialize Segment
            const isWeb = key.startsWith('WEB::');
            const domain = isWeb ? key.split('::')[1] : null;
            const processName = isWeb ? domain : item.process_name;

            map.set(key, {
                id: key,
                // Display Info
                name: processName,
                displayName: processName, // Can be refined later
                iconValue: processName,   // For icon lookup
                isWeb: isWeb,
                pageType: isWeb ? key.split('::')[2] : null,
                category: item.category || 'Unclassified',

                // Stats
                totalDuration: 0,
                count: 0,

                // Context Data (for AI/Details)
                titles: new Set(), // Verify uniqueness
                paths: new Set(),

                // Original Items (Optional, if memory allows)
                // items: [] 
            });
        }

        const segment = map.get(key);

        // Accumulate
        // Assuming item.duration is in seconds. If it's start/end, need calculation.
        // Standard Seedo v2 stats usually have 'total_duration' or just 'duration'
        const duration = Number(item.duration || item.total_duration || 0);
        segment.totalDuration += duration;
        segment.count += 1;

        // Collect Context
        if (item.title) segment.titles.add(item.title);
        if (item.path) segment.paths.add(item.path);

        // Category consistency check: If one item in segment is categorized, the whole segment likely belongs there.
        // Priority: Defined Category > Unclassified
        if (segment.category === 'Unclassified' && item.category && item.category !== 'Unclassified') {
            segment.category = item.category;
        }
    });

    // Convert Map to Array and Post-process
    return Array.from(map.values())
        .map(seg => ({
            ...seg,
            titles: Array.from(seg.titles).slice(0, 10), // Limit samples
            paths: Array.from(seg.paths)[0] // Take first path
        }))
        .sort((a, b) => b.totalDuration - a.totalDuration); // Sort by duration DESC
};
