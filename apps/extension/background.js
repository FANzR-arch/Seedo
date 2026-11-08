/*
[INPUT]  : Chrome Extension API (tabs, runtime, alarms)
[OUTPUT] : HTTP POST /activity and GET /health to localhost:16123
[POS]    : Browser Extension Background Script
[DECISION]: Use persistent connection polling via heartbeat to ensure stable tracking.
*/
const ENDPOINT = "http://127.0.0.1:16123/activity";
const HEALTH_ENDPOINT = "http://127.0.0.1:16123/health";
const REQUEST_TIMEOUT_MS = 3000;
// When nothing is posted (browser unfocused, internal page) the indicator is
// kept honest by a lightweight health check at most this often.
const HEALTH_INTERVAL_MS = 10000;
let lastContactAt = 0;

let lastStatus = "connecting";
let lastError = "";

function broadcastStatus() {
  const payload = { status: lastStatus, error: lastError };
  chrome.runtime.sendMessage(payload).catch(() => {});
}

// [NEW] Page Type Detection
function detectPageType(url, title) {
  // Video platforms
  if (
    url.includes("youtube.com/watch") ||
    url.includes("youtu.be/") ||
    url.includes("bilibili.com/video") ||
    url.includes("twitch.tv/") ||
    url.includes("vimeo.com/")
  ) {
    return "video";
  }

  // Online courses & learning
  if (
    url.includes("udemy.com/course") ||
    url.includes("coursera.org/learn") ||
    url.includes("edx.org/course") ||
    url.includes("xuetangx.com") ||
    url.includes("icourse163.org") ||
    url.includes("linkedin.com/learning")
  ) {
    return "course";
  }

  // Document/Reading
  if (
    url.includes("notion.so") ||
    url.includes("docs.google.com") ||
    url.includes("medium.com/@") ||
    url.includes("zhihu.com/question") ||
    url.includes("stackoverflow.com/questions") ||
    title.includes("文档") ||
    title.includes("Document")
  ) {
    return "document";
  }

  // Social media
  if (
    url.includes("twitter.com") ||
    url.includes("x.com") ||
    url.includes("weibo.com") ||
    url.includes("facebook.com") ||
    url.includes("instagram.com") ||
    url.includes("linkedin.com/feed")
  ) {
    return "social";
  }

  // Development & Coding
  if (
    url.includes("github.com") ||
    url.includes("gitlab.com") ||
    url.includes("leetcode.com") ||
    url.includes("codepen.io")
  ) {
    return "development";
  }

  return "other";
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function setStatus(status, error = "") {
  lastStatus = status;
  lastError = error;
  if (status === "connected") lastContactAt = Date.now();
}

// Ping the desktop app without sending any browsing data.
async function checkHealth() {
  try {
    const response = await fetchWithTimeout(HEALTH_ENDPOINT, { method: "GET" });
    if (response.ok) {
      setStatus("connected");
    } else {
      setStatus("error", `Server responded with ${response.status}`);
    }
  } catch (e) {
    setStatus("error", "Cannot reach Seedo Desktop");
  }
  broadcastStatus();
  return lastStatus === "connected";
}

// Test connection immediately on startup
checkHealth();

// Heartbeat pacing: 2s while connected, exponential back-off (max 30s) while
// Seedo Desktop is unreachable so we don't spam failing requests.
const HEARTBEAT_MS = 2000;
const MAX_BACKOFF_MS = 30000;
let heartbeatDelay = HEARTBEAT_MS;
let heartbeatTimer = null;

async function getFocusedActiveTab() {
  // Only report when this browser actually has OS focus. Otherwise a second
  // browser (or an incognito window we are not allowed to see) would keep
  // overwriting the desktop's browser state with a background tab.
  let win;
  try {
    win = await chrome.windows.getLastFocused({ populate: false });
  } catch (e) {
    return null;
  }
  if (!win || !win.focused || win.incognito) return null;
  const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
  if (!tab || tab.incognito) return null;
  return tab;
}

function isInternalUrl(url) {
  return (
    url.startsWith("chrome://") ||
    url.startsWith("edge://") ||
    url.startsWith("brave://") ||
    url.startsWith("about:") ||
    url.startsWith("chrome-extension://")
  );
}

async function sendActivity() {
  try {
    const tab = await getFocusedActiveTab();

    if (!tab || !tab.url || !tab.title || isInternalUrl(tab.url)) {
      // Nothing to report, but the indicator must still reflect whether the
      // desktop app is actually reachable right now.
      if (Date.now() - lastContactAt >= HEALTH_INTERVAL_MS || lastStatus !== "connected") {
        return await checkHealth();
      }
      return true;
    }

    // Extract favicon URL
    let faviconUrl = tab.favIconUrl || "";

    // If no favIconUrl, construct from domain
    if (!faviconUrl) {
      try {
        const url = new URL(tab.url);
        faviconUrl = `https://icons.duckduckgo.com/ip3/${url.hostname}.ico`;
      } catch (e) {
        faviconUrl = "";
      }
    }

    const pageType = detectPageType(tab.url, tab.title);

    const response = await fetchWithTimeout(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: tab.url,
        title: tab.title,
        favicon: faviconUrl,
        pageType: pageType,
        timestamp: Date.now(),
      }),
    });

    if (response.ok) {
      setStatus("connected");
    } else {
      setStatus("error", `Server ${response.status}`);
    }
  } catch (e) {
    setStatus(
      "error",
      e && e.name === "AbortError"
        ? "Seedo Desktop did not respond"
        : "Cannot reach Seedo Desktop",
    );
  }

  broadcastStatus();
  return lastStatus === "connected";
}

function scheduleHeartbeat(delay) {
  if (heartbeatTimer) clearTimeout(heartbeatTimer);
  heartbeatTimer = setTimeout(async () => {
    heartbeatTimer = null;
    const ok = await sendActivity();
    heartbeatDelay = ok
      ? HEARTBEAT_MS
      : Math.min(MAX_BACKOFF_MS, heartbeatDelay * 2);
    scheduleHeartbeat(heartbeatDelay);
  }, delay);
}

// Message Handler for Popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.cmd === "getStatus") {
    sendResponse({ status: lastStatus, error: lastError });
    // Re-check so an open popup never keeps showing a stale "connected".
    checkHealth();
  }
});

// Event Listeners
chrome.tabs.onActivated.addListener(sendActivity);
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" || changeInfo.url) {
    if (tab.active) sendActivity();
  }
});
chrome.windows.onFocusChanged.addListener((windowId) => {
  if (windowId !== chrome.windows.WINDOW_ID_NONE) {
    // Tiny delay to ensure tab is active
    setTimeout(sendActivity, 200);
  }
});

// Heartbeat (self-scheduling, with back-off when desktop is offline)
scheduleHeartbeat(HEARTBEAT_MS);

// MV3 service workers get suspended after ~30s without events, which kills
// timers. An alarm wakes the worker up and restarts the heartbeat loop.
if (chrome.alarms) {
  chrome.alarms.create("seedo-heartbeat", { periodInMinutes: 0.5 });
  chrome.alarms.create("seedo-health", { periodInMinutes: 1 });
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === "seedo-heartbeat" && !heartbeatTimer) {
      scheduleHeartbeat(0);
    }
    if (alarm.name === "seedo-health") {
      // Runs even when the browser has no focus or sits on an internal page.
      checkHealth();
    }
  });
}
