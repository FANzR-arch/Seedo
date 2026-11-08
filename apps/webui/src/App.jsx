/*
[INPUT]  ：React, Components, IPC, locales.js
[OUTPUT] ：Seedo Web 渲染容器，全局状态中心
[POS]    ：渲染进程主入口 (Renderer Process Root)
[DECISION]：状态上抬至 App 层以维持 Dashboard 与侧边栏的联动同步；采用传统的 Tab 切换架构确保低配机器上的渲染流畅度。
*/
import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Activity,
  Settings as SettingsIcon,
  BarChart3,
  Moon,
  Sun,
  Languages,
  Leaf,
  Minus,
  Square,
  X,
  LayoutGrid,
  PieChart,
  PauseCircle,
  History,
  MessageCircleHeart,
} from "lucide-react";
import { translations } from "./locales";
import Dashboard from "./components/Dashboard";
import Statistics from "./components/Statistics";
import HistoryPage from "./components/HistoryPage";
import CategoryManager from "./components/CategoryManager";
import Settings from "./components/Settings";
import OfflineTagManager from "./components/OfflineTagManager";
import OfflineActivityTab from "./components/OfflineActivityTab";
import ReturnPopup from "./components/ReturnPopup";
import CommunityModal from "./components/CommunityModal";
import AIToast from "./components/ui/AIToast";
import ConfirmHost from "./components/ui/ConfirmHost";
import { toast } from "./utils/toast";

import DatePicker from "./components/ui/DatePicker";
import { AnimatePresence, MotionConfig } from "framer-motion";
import AnimateLayout from "./components/AnimateLayout";
import { tauriAPI } from "./tauriAPI";
import { agentDateRange } from "./utils/agentWork";

const rangeMap = {
  week: "week",
  month: "month",
  year: "year",
};

// Local YYYY-MM-DD (avoids UTC shift for UTC+8 users around midnight)
const toLocalDateStr = (d) => {
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().split("T")[0];
};

const VALID_START_TABS = [
  "dashboard",
  "statistics",
  "categories",
  "history",
  "offline",
  "settings",
];

// Tabs that consume App-level stats
const isStatsTab = (tab) => tab === "dashboard" || tab === "statistics";
// Dashboard and other non-statistics tabs share the same anchor date
const queryScopeOf = (tab) => (tab === "statistics" ? "statistics" : "main");

// Check for Popup Mode (Standalone Window)
const isPopupMode =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("mode") === "popup";

function App() {
  const [activeTab, setActiveTab] = useState("dashboard");

  const [timeRange, setTimeRange] = useState("day");
  // Removed redundant heatmapMode state - unified to timeRange
  const [statsDate, setStatsDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [stats, setStats] = useState({
    stats: [],
    total: 0,
    hourly: [],
    trend: [],
    categories: {},
  });
  const [isStatsLoading, setIsStatsLoading] = useState(false);
  const [agentData, setAgentData] = useState(null);
  const [customCategories, setCustomCategories] = useState([]);
  const [contextMenu, setContextMenu] = useState(null);
  const [offlineTags, setOfflineTags] = useState([]);

  // Persistent Settings
  const [theme, setTheme] = useState(
    localStorage.getItem("seedo-theme") || "light",
  );
  const [lang, setLang] = useState(localStorage.getItem("seedo-lang") || "zh");
  const t = translations[lang] || translations.zh;

  // AFK Return Popup State
  const [showReturnPopup, setShowReturnPopup] = useState(false);
  const [idleData, setIdleData] = useState(null);

  // Community Modal State
  const [showCommunityModal, setShowCommunityModal] = useState(false);

  // Keep latest query parameters to avoid stale closure updates
  const activeTabRef = useRef(activeTab);
  const timeRangeRef = useRef(timeRange);
  const selectedDateRef = useRef(selectedDate);
  const statsDateRef = useRef(statsDate);
  const latestFetchIdRef = useRef(0);
  const lastAppliedQueryKeyRef = useRef("");
  const todayStrRef = useRef(toLocalDateStr(new Date()));

  // Update refs during render so callbacks fired right after a state change
  // (effects, timers) always see the latest query parameters.
  activeTabRef.current = activeTab;
  timeRangeRef.current = timeRange;
  selectedDateRef.current = selectedDate;
  statsDateRef.current = statsDate;

  // --- Effects ---
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("seedo-theme", theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("seedo-lang", lang);
    document.documentElement.setAttribute(
      "lang",
      lang === "zh" ? "zh-CN" : "en",
    );
  }, [lang]);

  // Keep theme / language in sync with other windows (e.g. the AFK popup)
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === "seedo-theme" && e.newValue) setTheme(e.newValue);
      if (e.key === "seedo-lang" && e.newValue) setLang(e.newValue);
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // Honour the "start page" preference on launch
  useEffect(() => {
    if (isPopupMode) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const raw = await tauriAPI.getSettings("app_settings");
        if (!raw || cancelled) return;
        const parsed = JSON.parse(raw);
        let startPage = parsed?.general?.startPage;
        if (startPage === "stats") startPage = "statistics";
        if (VALID_START_TABS.includes(startPage)) setActiveTab(startPage);
      } catch (err) {
        console.warn("[App] Failed to read start page:", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Listen for AFK return event from Tauri
  useEffect(() => {
    let unlisten = null;
    let cancelled = false;
    (async () => {
      try {
        const { listen } = await import("@tauri-apps/api/event");
        const off = await listen("return-from-idle", (event) => {
          setIdleData(event.payload);
          setShowReturnPopup(true);
        });
        // Effect may have been cleaned up while we were awaiting
        if (cancelled) off();
        else unlisten = off;
      } catch (err) {
        // Not in Tauri environment or event API unavailable
        console.warn("[App] Tauri event listener setup failed:", err);
      }
    })();
    return () => {
      cancelled = true;
      if (unlisten) unlisten();
    };
  }, []);

  const fetchCategories = useCallback(async () => {
    const cats = await tauriAPI.getCategories();
    setCustomCategories(cats || []);
  }, []);

  const fetchOfflineTags = useCallback(async () => {
    const tags = await tauriAPI.getOfflineTags();
    setOfflineTags(tags || []);
  }, []);

  useEffect(() => {
    fetchOfflineTags();
    if (!isPopupMode) fetchCategories();
  }, [activeTab, fetchCategories, fetchOfflineTags]); // Reload when switching tabs

  const fetchData = useCallback(async () => {
    const requestId = ++latestFetchIdRef.current;
    const queryScope = queryScopeOf(activeTabRef.current);
    const queryRange = timeRangeRef.current;
    try {
      let data;
      const anchorDateObj =
        queryScope === "statistics"
          ? statsDateRef.current
          : selectedDateRef.current;
      const anchorDateStr = toLocalDateStr(anchorDateObj);
      const queryKey = `${queryScope}|${queryRange}|${anchorDateStr}`;
      if (queryKey !== lastAppliedQueryKeyRef.current) {
        setIsStatsLoading(true);
      }

      if (queryRange === "day") {
        data = await tauriAPI.getStatsByDate(anchorDateStr);
        // Defensive check primarily to prevent white screen if backend returns nothing
        if (!data) {
          data = { stats: [], total: 0, hourly: [], categories: {} };
        }
        data.trend = (data.hourly || []).map((h, index) => {
          const hour = Number.isInteger(h?.hour) ? h.hour : index;
          return {
            ...h,
            hour,
            label:
              typeof h?.label === "string" && h.label.length > 0
                ? h.label
                : `${hour}:00`,
          };
        });
      } else {
        // For ranges (week/month/year), pass anchor date
        data = await tauriAPI.getStatsByRange(
          rangeMap[queryRange] || queryRange,
          anchorDateStr,
        );
      }

      const agentRange = agentDateRange(anchorDateObj, queryRange);
      const [agentSummary, agentConfig, agentSync] = await Promise.all([
        queryRange === "day" ? tauriAPI.getAgentSummary(anchorDateStr) : tauriAPI.getAgentSummaryRange(agentRange.startDate, agentRange.endDate),
        tauriAPI.getAgentApiConfig(), tauriAPI.getAgentWorklogSyncStatus(),
      ]);
      // Drop stale responses, only apply latest request result.
      if (requestId !== latestFetchIdRef.current) return;

      // Drop responses that do not match current query state anymore.
      const currentScope = queryScopeOf(activeTabRef.current);
      const currentAnchor =
        currentScope === "statistics"
          ? statsDateRef.current
          : selectedDateRef.current;
      const isSameQuery =
        currentScope === queryScope &&
        timeRangeRef.current === queryRange &&
        toLocalDateStr(currentAnchor) === anchorDateStr;
      if (!isSameQuery) return;

      setStats(data);
      setAgentData({ summary: agentSummary, enabled: agentConfig?.agentlog_enabled || false, sync: agentSync, ...agentRange });
      lastAppliedQueryKeyRef.current = queryKey;
      setIsStatsLoading(false);
    } catch (err) {
      console.error("Data fetch error:", err);
      if (requestId === latestFetchIdRef.current) {
        setIsStatsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const refresh = () => { if (isStatsTab(activeTabRef.current)) fetchData(); };
    window.addEventListener("agent_config_changed", refresh);
    return () => window.removeEventListener("agent_config_changed", refresh);
  }, [fetchData]);

  // Fetch when query parameters change (only on tabs that show these stats)
  useEffect(() => {
    if (!window.__TAURI_INTERNALS__ || isPopupMode) return undefined;
    let cancelled = false;
    let unlisten;
    import("@tauri-apps/api/event").then(async ({ listen }) => {
      const off = await listen("agent_data_written", ({ payload }) => {
        window.dispatchEvent(new CustomEvent("agent_data_written", { detail: payload }));
        if (payload.kind === "review") window.dispatchEvent(new CustomEvent("ai_generation_complete", { detail: { key: payload.key } }));
      });
      if (cancelled) off(); else unlisten = off;
    }).catch(() => {});
    return () => { cancelled = true; unlisten?.(); };
  }, []);

  // Fetch when query parameters change (only on tabs that show these stats)
  useEffect(() => {
    if (isPopupMode) return;
    if (!isStatsTab(activeTab)) return;
    fetchData();
  }, [timeRange, selectedDate, statsDate, activeTab, fetchData]);

  // Retry once shortly after launch to cover backend warm-up (fixes blank start)
  useEffect(() => {
    if (isPopupMode) return undefined;
    const retry = setTimeout(() => {
      fetchCategories();
      if (isStatsTab(activeTabRef.current)) fetchData();
    }, 500);
    return () => clearTimeout(retry);
  }, [fetchCategories, fetchData]);

  // Live polling while visible and the shown range contains today:
  // day view every 10s; week/month/year (heavier queries) every 60s.
  useEffect(() => {
    if (isPopupMode) return undefined;

    const rangeContainsToday = () => {
      const tab = activeTabRef.current;
      if (!isStatsTab(tab)) return false;
      const anchor = new Date(
        tab === "statistics" ? statsDateRef.current : selectedDateRef.current,
      );
      const now = new Date();
      switch (timeRangeRef.current) {
        case "week": {
          const monday = (d) => {
            const x = new Date(d);
            x.setHours(0, 0, 0, 0);
            x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
            return x.getTime();
          };
          return monday(anchor) === monday(now);
        }
        case "month":
          return (
            anchor.getFullYear() === now.getFullYear() &&
            anchor.getMonth() === now.getMonth()
          );
        case "year":
          return anchor.getFullYear() === now.getFullYear();
        default:
          return toLocalDateStr(anchor) === toLocalDateStr(now);
      }
    };

    // Midnight rollover: if the user was following "today", move to the new day
    const checkRollover = () => {
      const nowStr = toLocalDateStr(new Date());
      const prevStr = todayStrRef.current;
      if (nowStr === prevStr) return false;
      todayStrRef.current = nowStr;
      let changed = false;
      if (toLocalDateStr(selectedDateRef.current) === prevStr) {
        setSelectedDate(new Date());
        changed = true;
      }
      if (toLocalDateStr(statsDateRef.current) === prevStr) {
        setStatsDate(new Date());
        changed = true;
      }
      return changed;
    };

    let tickCount = 0;
    const tick = (force = false) => {
      if (document.hidden) return;
      if (checkRollover()) return; // date change triggers its own fetch
      tickCount += 1;
      if (!rangeContainsToday()) return;
      const isDay = !timeRangeRef.current || timeRangeRef.current === "day";
      if (force || isDay || tickCount % 6 === 0) fetchData();
    };

    const timer = setInterval(() => tick(false), 10000);
    const handleWake = () => {
      if (!document.hidden) tick(true);
    };
    document.addEventListener("visibilitychange", handleWake);
    window.addEventListener("focus", handleWake);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleWake);
      window.removeEventListener("focus", handleWake);
    };
  }, [fetchData]);

  // --- Handlers ---
  const handleSetCategory = async (processName, categoryId) => {
    setContextMenu(null);
    const ok = await tauriAPI.setCategoryRule(processName, categoryId);
    if (ok === false) {
      toast.error(t.setCategoryFailed);
      return;
    }
    fetchCategories();
    fetchData();
  };

  // Submit an AFK period; returns true on success so the popup can decide
  // whether to close or show an error.
  const submitIdleTag = async (tag, data) => {
    if (!data || !tag) return false;
    const startTs = Number(data.start_ts);
    // 必须传 duration_secs（秒数），而非 end_ts（毫秒时间戳）
    const durationSecs = Number(data.duration_secs);
    if (!Number.isFinite(startTs) || !Number.isFinite(durationSecs)) {
      return false;
    }
    const ok = await tauriAPI.submitOfflineActivity(
      startTs,
      durationSecs,
      tag.id,
    );
    if (ok && !isPopupMode && isStatsTab(activeTabRef.current)) fetchData();
    return Boolean(ok);
  };

  const closePopupWindow = useCallback(() => {
    import("@tauri-apps/api/window")
      .then(({ getCurrentWindow }) => getCurrentWindow().close())
      .catch((err) => console.warn("[App] Failed to close popup:", err));
  }, []);

  const closeReturnPopup = useCallback(() => setShowReturnPopup(false), []);

  // --- Render Helpers ---
  const renderSidebar = () => (
    <aside className="sidebar">
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "24px",
        }}
      >
        <div
          className="logo-container"
          style={{ border: "3px solid var(--border-color)", padding: "4px" }}
        >
          <svg
            width="32"
            height="32"
            viewBox="0 0 48 48"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect
              width="48"
              height="48"
              fill="var(--bg-secondary)"
              fillOpacity="0.01"
            />
            <path
              d="M24 42V26"
              stroke="var(--text-main)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M41.9417 10.0068C41.1662 23.0313 32.8114 27.2431 25.9958 27.9029C24.8963 28.0093 24 27.1041 24 25.9995V17.6276C24 17.3953 24.0408 17.1604 24.1245 16.9438C27.1175 9.19883 34.283 8.15499 40.0013 8.01953C41.1056 7.99337 42.0073 8.90411 41.9417 10.0068Z"
              fill="none"
              stroke="var(--text-main)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M7.99844 6.07206C17.3266 6.75658 22.1952 12.1631 23.834 15.6298C23.9486 15.8722 24.0001 16.1382 24.0001 16.4063V23.9101C24.0001 25.0491 23.0393 25.9645 21.9059 25.8504C7.33707 24.3838 6.11103 14.7864 6.00913 7.9987C5.99255 6.89426 6.89684 5.99122 7.99844 6.07206Z"
              fill="none"
              stroke="var(--text-main)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <nav>
          <button
            className={activeTab === "dashboard" ? "active" : ""}
            onClick={() => setActiveTab("dashboard")}
            title={t.dashboard}
            aria-label={t.dashboard}
            aria-current={activeTab === "dashboard" ? "page" : undefined}
          >
            <BarChart3 size={24} />
          </button>
          <button
            className={activeTab === "statistics" ? "active" : ""}
            onClick={() => setActiveTab("statistics")}
            title={t.statistics}
            aria-label={t.statistics}
            aria-current={activeTab === "statistics" ? "page" : undefined}
          >
            <PieChart size={24} />
          </button>
          <button
            className={activeTab === "categories" ? "active" : ""}
            onClick={() => setActiveTab("categories")}
            title={t.categories}
            aria-label={t.categories}
            aria-current={activeTab === "categories" ? "page" : undefined}
          >
            <LayoutGrid size={24} />
          </button>
          <button
            className={activeTab === "history" ? "active" : ""}
            onClick={() => setActiveTab("history")}
            title={t.history}
            aria-label={t.history}
            aria-current={activeTab === "history" ? "page" : undefined}
          >
            <History size={24} />
          </button>
          <button
            className={activeTab === "offline" ? "active" : ""}
            onClick={() => setActiveTab("offline")}
            title={t.offlineActivities}
            aria-label={t.offlineActivities}
            aria-current={activeTab === "offline" ? "page" : undefined}
          >
            <PauseCircle size={24} />
          </button>
          <button
            className={activeTab === "settings" ? "active" : ""}
            onClick={() => setActiveTab("settings")}
            title={t.settings}
            aria-label={t.settings}
            aria-current={activeTab === "settings" ? "page" : undefined}
          >
            <SettingsIcon size={24} />
          </button>
        </nav>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "16px",
          alignItems: "center",
        }}
      >
        <button
          onClick={() => setShowCommunityModal(true)}
          style={{ color: "#FF2442" }}
          title={t.communityTitle}
          aria-label={t.communityTitle}
        >
          <MessageCircleHeart size={20} />
        </button>
        <button
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          title={theme === "light" ? t.switchToDark : t.switchToLight}
          aria-label={theme === "light" ? t.switchToDark : t.switchToLight}
        >
          {theme === "light" ? <Moon size={20} /> : <Sun size={20} />}
        </button>
        <button
          onClick={() => setLang(lang === "zh" ? "en" : "zh")}
          title={t.switchLanguage}
          aria-label={t.switchLanguage}
        >
          <Languages size={20} />
        </button>
      </div>
    </aside>
  );

  if (isPopupMode) {
    // Extract data from URL if available, fallback to state
    const params = new URLSearchParams(window.location.search);
    const urlIdleData = {
      start_ts: Number(params.get("start")),
      end_ts: Number(params.get("end")),
      duration_secs: Number(params.get("duration")),
    };
    // Use state idleData if event triggered, else use URL data
    const data = idleData || urlIdleData;

    return (
      <MotionConfig reducedMotion="user">
        <ReturnPopup
          isOpen={true}
          onClose={closePopupWindow}
          idleData={data}
          t={t}
          tags={offlineTags}
          isStandalone={true}
          onTagSelect={submitIdleTag}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      {/* Window Controls - Outside drag region */}
      <div
        className="window-controls"
        style={{
          position: "fixed",
          top: "12px",
          right: "25px",
          zIndex: 10000,
          display: "flex",
          gap: "8px",
          height: "auto", // CRITICAL: Prevent full height blocking
          pointerEvents: "auto",
        }}
      >
        <button
          onClick={() => tauriAPI.minimize()}
          className="win-btn"
          data-tauri-drag-region="false"
          title={t.minimizeWindow}
          aria-label={t.minimizeWindow}
        >
          <Minus size={16} strokeWidth={3} />
        </button>
        <button
          onClick={() => tauriAPI.maximize()}
          className="win-btn"
          data-tauri-drag-region="false"
          title={t.maximizeWindow}
          aria-label={t.maximizeWindow}
        >
          <Square size={12} strokeWidth={3} />
        </button>
        <button
          onClick={() => tauriAPI.close()}
          className="win-btn close"
          data-tauri-drag-region="false"
          title={t.closeToTray}
          aria-label={t.closeToTray}
        >
          <X size={16} strokeWidth={3} />
        </button>
      </div>

      {/* Title Bar - Leave space for buttons */}
      <div
        className="title-bar"
        data-tauri-drag-region
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: "128px", // Leave space for window buttons (3 buttons * 40px + gaps)
          height: "40px",
          zIndex: 9998,
          borderBottom: "none",
        }}
      >
        {/* Drag Region */}
      </div>

      {/* Main Layout */}
      <div className="app-container" onClick={() => setContextMenu(null)}>
        {renderSidebar()}

        <main
          className="content"
          style={{ position: "relative", overflow: "hidden", padding: 0 }}
        >
          <AnimatePresence initial={false}>
            <AnimateLayout key={activeTab} className="page-content">
              {/* Dashboard is full height, others have header */}
              {activeTab !== "dashboard" && (
                <header
                  className="view-header"
                  style={{
                    position: "relative",
                    marginBottom: "24px",
                    alignItems: "flex-start",
                    justifyContent: "space-between",
                    width: "100%",
                  }}
                >
                  <div
                    className="view-title-group"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "12px",
                    }}
                  >
                    {activeTab === "statistics" && (
                      <PieChart size={28} strokeWidth={2.5} />
                    )}
                    {activeTab === "categories" && (
                      <LayoutGrid size={28} strokeWidth={2.5} />
                    )}
                    {activeTab === "history" && (
                      <History size={28} strokeWidth={2.5} />
                    )}
                    {activeTab === "offline" && (
                      <PauseCircle size={28} strokeWidth={2.5} />
                    )}
                    {activeTab === "settings" && (
                      <SettingsIcon size={28} strokeWidth={2.5} />
                    )}
                    <h1
                      style={{
                        margin: 0,
                        fontSize: "1.8rem",
                        fontWeight: 700,
                        lineHeight: 1,
                        fontFamily: "var(--font-title)",
                      }}
                    >
                      {activeTab === "statistics" && t.statistics}
                      {activeTab === "categories" && t.categories}
                      {activeTab === "history" && (t.history || "History")}
                      {activeTab === "offline" &&
                        (t.offlineActivities || "Offline Activities")}
                      {activeTab === "settings" && t.settings}
                    </h1>
                  </div>

                  {/* Statistics Controls */}
                  {activeTab === "statistics" && (
                    <div
                      style={{
                        display: "flex",
                        gap: "16px",
                        height: "42px",
                        alignItems: "center",
                      }}
                    >
                      {/* Date/Year Switcher (Left of tabs) */}
                      <DatePicker
                        mode={timeRange}
                        value={statsDate}
                        onChange={setStatsDate}
                        t={t}
                        style={{
                          height: "100%",
                          width: "180px",
                          pointerEvents: "auto",
                          zIndex: 11,
                        }}
                      />

                      <div
                        className="time-tabs-container"
                        style={{
                          width: "280px",
                          height: "100%",
                          pointerEvents: "auto",
                          zIndex: 10,
                          position: "relative",
                        }}
                      >
                        <div
                          className="time-tabs"
                          style={{
                            display: "flex",
                            width: "100%",
                            height: "100%",
                            borderRadius: 0,
                          }}
                        >
                          {["day", "week", "month", "year"].map((range) => (
                            <button
                              key={range}
                              style={{
                                flex: 1,
                                padding: 0,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                pointerEvents: "auto",
                                fontSize: "0.8rem",
                              }}
                              className={timeRange === range ? "active" : ""}
                              onClick={() => setTimeRange(range)}
                            >
                              {t[range] ||
                                range.charAt(0).toUpperCase() + range.slice(1)}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </header>
              )}

              {activeTab === "dashboard" && (
                <Dashboard
                  agentData={agentData}
                  onAgentConnect={() => { window.location.hash = "agent"; setActiveTab("settings"); }}
                  stats={stats}
                  isStatsLoading={isStatsLoading}
                  timeRange={timeRange}
                  setTimeRange={setTimeRange}
                  selectedDate={selectedDate}
                  setSelectedDate={setSelectedDate}
                  t={t}
                  lang={lang}
                  categories={customCategories}
                  onSetCategory={handleSetCategory}
                  contextMenu={contextMenu}
                  setContextMenu={setContextMenu}
                  onRefresh={fetchData}
                />
              )}

              {activeTab === "statistics" && (
                <Statistics
                  stats={stats}
                  categories={customCategories}
                  t={t}
                  lang={lang}
                  heatmapMode={timeRange}
                  setHeatmapMode={setTimeRange}
                  statsDate={statsDate}
                />
              )}

              {activeTab === "history" && (
                <HistoryPage t={t} lang={lang} categories={customCategories} />
              )}

              {activeTab === "categories" && (
                <CategoryManager t={t} onUpdate={fetchCategories} />
              )}

              {activeTab === "offline" && (
                <OfflineActivityTab
                  t={t}
                  selectedDate={selectedDate}
                  lang={lang}
                />
              )}

              {activeTab === "settings" && (
                <Settings t={t} />
              )}
            </AnimateLayout>
          </AnimatePresence>
        </main>
      </div>

      {/* AFK Return Popup */}
      <ReturnPopup
        isOpen={showReturnPopup}
        onClose={closeReturnPopup}
        idleData={idleData}
        t={t}
        tags={offlineTags}
        onTagSelect={submitIdleTag}
      />

      {/* Community Modal */}
      <CommunityModal
        isOpen={showCommunityModal}
        onClose={() => setShowCommunityModal(false)}
        t={t}
      />

      {/* Global toasts (AI status + app feedback) and confirm dialog */}
      <AIToast t={t} />
      <ConfirmHost t={t} />
    </MotionConfig>
  );
}

export default App;
