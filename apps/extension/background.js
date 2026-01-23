/*
[INPUT]  : Chrome Extension API (tabs, runtime)
[OUTPUT] : HTTP POST to localhost:16123
[POS]    : Browser Extension Background Script
[DECISION]: Use persistent connection polling via heartbeat to ensure stable tracking.
*/
const ENDPOINT = 'http://127.0.0.1:16123/activity';

let lastStatus = 'disconnected';
let lastError = '';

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

            const response = await fetch(ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    url: tab.url,
                    title: tab.title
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

function broadcastStatus() {
    const payload = { status: lastStatus, error: lastError };
    chrome.runtime.sendMessage(payload).catch(() => { });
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
