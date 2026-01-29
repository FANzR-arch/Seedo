/*
[INPUT]  : Chrome Extension API (tabs, runtime)
[OUTPUT] : HTTP POST to localhost:16123
[POS]    : Browser Extension Background Script
[DECISION]: Use persistent connection polling via heartbeat to ensure stable tracking.
*/
const ENDPOINT = 'http://127.0.0.1:16123/activity';

let lastStatus = 'connecting';
let lastError = '';

function broadcastStatus() {
    const payload = { status: lastStatus, error: lastError };
    chrome.runtime.sendMessage(payload).catch(() => { });
}

// [NEW] Page Type Detection
function detectPageType(url, title) {
    // Video platforms
    if (url.includes('youtube.com/watch') ||
        url.includes('youtu.be/') ||
        url.includes('bilibili.com/video') ||
        url.includes('twitch.tv/') ||
        url.includes('vimeo.com/')) {
        return 'video';
    }

    // Online courses & learning
    if (url.includes('udemy.com/course') ||
        url.includes('coursera.org/learn') ||
        url.includes('edx.org/course') ||
        url.includes('xuetangx.com') ||
        url.includes('icourse163.org') ||
        url.includes('linkedin.com/learning')) {
        return 'course';
    }

    // Document/Reading
    if (url.includes('notion.so') ||
        url.includes('docs.google.com') ||
        url.includes('medium.com/@') ||
        url.includes('zhihu.com/question') ||
        url.includes('stackoverflow.com/questions') ||
        title.includes('文档') ||
        title.includes('Document')) {
        return 'document';
    }

    // Social media
    if (url.includes('twitter.com') ||
        url.includes('x.com') ||
        url.includes('weibo.com') ||
        url.includes('facebook.com') ||
        url.includes('instagram.com') ||
        url.includes('linkedin.com/feed')) {
        return 'social';
    }

    // Development & Coding
    if (url.includes('github.com') ||
        url.includes('gitlab.com') ||
        url.includes('leetcode.com') ||
        url.includes('codepen.io')) {
        return 'development';
    }

    return 'other';
}

// Test connection immediately on startup
(async function testConnection() {
    try {
        const response = await fetch(ENDPOINT, {
            method: 'OPTIONS'
        });
        if (response.ok) {
            lastStatus = 'connected';
        } else {
            lastStatus = 'error';
            lastError = `Server responded with ${response.status}`;
        }
    } catch (e) {
        lastStatus = 'error';
        lastError = 'Cannot reach Seedo Desktop';
    }
    broadcastStatus();
})();

async function sendActivity() {
    try {
        // Use 'currentWindow' instead of 'lastFocusedWindow' to be more specific to where the user is
        let [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

        // Fallback for popup context
        if (!tab) {
            [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
        }

        if (tab && tab.url && tab.title) {
            // Filter internal pages
            if (tab.url.startsWith('chrome://') ||
                tab.url.startsWith('edge://') ||
                tab.url.startsWith('about:') ||
                tab.url.startsWith('chrome-extension://')) {
                return;
            }

            // Extract favicon URL
            let faviconUrl = tab.favIconUrl || '';

            // If no favIconUrl, construct from domain
            if (!faviconUrl) {
                try {
                    const url = new URL(tab.url);
                    faviconUrl = `https://icons.duckduckgo.com/ip3/${url.hostname}.ico`;
                } catch (e) {
                    faviconUrl = '';
                }
            }

            // [NEW] Detect page type
            const pageType = detectPageType(tab.url, tab.title);

            const response = await fetch(ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    url: tab.url,
                    title: tab.title,
                    favicon: faviconUrl,
                    pageType: pageType,
                    timestamp: Date.now()
                })
            });

            if (response.ok) {
                lastStatus = 'connected';
                lastError = '';
            } else {
                lastStatus = 'error';
                lastError = `Server ${response.status}`;
            }
        }
    } catch (e) {
        lastStatus = 'error';
        lastError = e.message || 'Fetch failed';
    }

    // Broadcast status
    broadcastStatus();
}

// Message Handler for Popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.cmd === 'getStatus') {
        sendResponse({ status: lastStatus, error: lastError });
    }
});

// Event Listeners
chrome.tabs.onActivated.addListener(sendActivity);
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
    if (changeInfo.status === 'complete' || changeInfo.url) {
        if (tab.active) sendActivity();
    }
});
chrome.windows.onFocusChanged.addListener((windowId) => {
    if (windowId !== chrome.windows.WINDOW_ID_NONE) {
        // Tiny delay to ensure tab is active
        setTimeout(sendActivity, 200);
    }
});

// Heartbeat
setInterval(sendActivity, 2000);
