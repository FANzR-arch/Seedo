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
  Database,
  Download,
  Upload,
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

import DatePicker from "./components/ui/DatePicker";
import Modal from "./components/ui/Modal";
import { AnimatePresence } from "framer-motion";
import AnimateLayout from "./components/AnimateLayout";
import { tauriAPI } from "./tauriAPI";

const rangeMap = {
  week: "week",
  month: "month",
  year: "year",
};

function App() {
  const [activeTab, setActiveTab] = useState("dashboard");

  // Check for Popup Mode (Standalone Window)
  const isPopupMode =
    new URLSearchParams(window.location.search).get("mode") === "popup";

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
  const [customCategories, setCustomCategories] = useState([]);
  const [contextMenu, setContextMenu] = useState(null);
  const [offlineTags, setOfflineTags] = useState([]);

  // Persistent Settings
  const [theme, setTheme] = useState(
    localStorage.getItem("seedo-theme") || "light",
  );
  const [lang, setLang] = useState(localStorage.getItem("seedo-lang") || "zh");
  const t = translations[lang];

  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);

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

  // --- Effects ---
  useEffect(() => {
    activeTabRef.current = activeTab;
    timeRangeRef.current = timeRange;
    selectedDateRef.current = selectedDate;
    statsDateRef.current = statsDate;
  }, [activeTab, timeRange, selectedDate, statsDate]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("seedo-theme", theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("seedo-lang", lang);
  }, [lang]);

  // Listen for AFK return event from Tauri
  useEffect(() => {
    let unlisten = null;
    const setupListener = async () => {
      // If in popup mode, we might receive data via URL params OR event
      // To support both, we still listen.
      try {
        console.log("[App] Attempting to setup Tauri event listener...");
        const { listen } = await import("@tauri-apps/api/event");
        console.log("[App] Tauri event API imported successfully");
        unlisten = await listen("return-from-idle", (event) => {
          console.log("[App] Received return-from-idle event:", event.payload);
          setIdleData(event.payload);
          setShowReturnPopup(true);
        });
        console.log(
          "[App] Event listener registered successfully for return-from-idle",
        );
      } catch (err) {
        // Not in Tauri environment or event API unavailable
        console.error("[App] Tauri event listener setup failed:", err);
      }
    };
    setupListener();
    return () => {
      if (unlisten) {
        console.log("[App] Cleaning up event listener");
        unlisten();
      }
    };
  }, []);

  useEffect(() => {
    fetchCategories();
    fetchOfflineTags();
  }, [activeTab]); // Reload when switching tabs

  const fetchCategories = async () => {
    const cats = await tauriAPI.getCategories();
    setCustomCategories(cats || []);
  };

  const fetchOfflineTags = async () => {
    const tags = await tauriAPI.getOfflineTags();
    setOfflineTags(tags || []);
  };

  const fetchData = useCallback(async () => {
    const requestId = ++latestFetchIdRef.current;
    const queryTab = activeTabRef.current;
    const queryRange = timeRangeRef.current;
    try {
      let data;
      // Determine which date to use as anchor
      const anchorDateObj =
        queryTab === "statistics"
          ? statsDateRef.current
          : selectedDateRef.current;
      // Fix: Use local date string instead of UTC to avoid timezone issues
      const toLocalDateStr = (d) => {
        const offset = d.getTimezoneOffset() * 60000;
        return new Date(d.getTime() - offset).toISOString().split("T")[0];
      };
      const anchorDateStr = toLocalDateStr(anchorDateObj);
      const queryAnchorDateStr = anchorDateStr;
      const queryKey = `${queryTab}|${queryRange}|${queryAnchorDateStr}`;
      if (queryKey !== lastAppliedQueryKeyRef.current) {
        setIsStatsLoading(true);
      }

      if (queryRange === "day") {
        // For day view, use the specific date
        data = await tauriAPI.getStatsByDate(anchorDateStr);
        // Defensive check primarily to prevent white screen if backend returns nothing
        if (!data) {
          console.warn("getStatsByDate returned null/undefined");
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

      // Drop responses that do not match current query state anymore.
      const currentTab = activeTabRef.current;
      const currentRange = timeRangeRef.current;
      const currentAnchorDateObj =
        currentTab === "statistics"
          ? statsDateRef.current
          : selectedDateRef.current;
      const currentAnchorDateStr = toLocalDateStr(currentAnchorDateObj);
      const isSameQuery =
        currentTab === queryTab &&
        currentRange === queryRange &&
        currentAnchorDateStr === queryAnchorDateStr;
      if (!isSameQuery) return;

      // Drop stale responses, only apply latest request result.
      if (requestId !== latestFetchIdRef.current) return;
      setStats(data);
      lastAppliedQueryKeyRef.current = queryKey;
      setIsStatsLoading(false);
    } catch (err) {
      console.error("Data fetch error:", err);
      if (requestId === latestFetchIdRef.current) {
        setIsStatsLoading(false);
      }
    }
  }, []);

  const initialLoadDone = useRef(false);

  useEffect(() => {
    const loadInitialData = async () => {
      if (!initialLoadDone.current) {
        await fetchCategories();
        await fetchData();
        // Retry once after 500ms to ensure backend readiness (fixes blank start)
        setTimeout(async () => {
          await fetchCategories();
          await fetchData();
        }, 500);
        initialLoadDone.current = true;
      }
    };
    loadInitialData();

    // High frequency polling only when visible and "today" selected
    const startPolling = () => {
      if (document.hidden) return null;

      // [FIX #2] 使用本地时间比较，避免 UTC+8 时区下凌晨 0~8 点误判
      const toLocalDateStr = (d) => {
        const offset = d.getTimezoneOffset() * 60000;
        return new Date(d.getTime() - offset).toISOString().split("T")[0];
      };
      const isToday =
        toLocalDateStr(selectedDate) === toLocalDateStr(new Date());
      if (isToday && timeRange === "day") {
        return setInterval(fetchData, 10000); // 每10秒更新一次
      }
      return null;
    };

    let timer = startPolling();

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (timer) clearInterval(timer);
      } else {
        fetchData(); // Immediate update on wake
        if (timer) clearInterval(timer);
        timer = startPolling();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (timer) clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [timeRange, selectedDate]); // Removed fetchData from dependencies

  // Separate effect to trigger data fetch when parameters change
  useEffect(() => {
    if (initialLoadDone.current) {
      fetchData();
    }
  }, [timeRange, selectedDate, statsDate, activeTab, fetchData]);

  // --- Handlers ---
  const handleSetCategory = async (processName, categoryId) => {
    if (window.tauriAPI) {
      try {
        await window.tauriAPI.setCategoryRule(processName, categoryId);
        setContextMenu(null);
        // 立即刷新
        fetchCategories();
        fetchData();
      } catch (error) {
        console.error(`[Frontend] Failed to set category:`, error);
        alert(`设置分类失败: ${error.message || error}`);
      }
    }
  };

  const handleExport = async (format = "xlsx") => {
    setExporting(true);
    try {
      // Future: implement export in tauriAPI
      const result = await tauriAPI.exportData(format);
      if (result) alert(`${t.exportSuccess}!`);
    } catch (e) {
      alert(e.message);
    } finally {
      setExporting(false);
    }
  };

  const [showImportConfirm, setShowImportConfirm] = useState(false);

  const handleImportClick = () => {
    setShowImportConfirm(true);
  };

  const confirmImport = async () => {
    setShowImportConfirm(false);
    setImporting(true);
    try {
      // This path is mocked for now in backend, but call the API correctly
      const result = await tauriAPI.importData();
      if (result !== null) {
        alert(`${t.importSuccess}!`);
        fetchData();
      }
    } catch (e) {
      alert(e.message);
    } finally {
      setImporting(false);
    }
  };

  const handleBackup = async () => {
    const result = await tauriAPI.createBackup();
    if (result) {
      alert(`${t.backupSuccess}: ${result}`);
    } else {
      alert(t.backupFailed);
    }
  };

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
          >
            <BarChart3 size={24} />
          </button>
          <button
            className={activeTab === "statistics" ? "active" : ""}
            onClick={() => setActiveTab("statistics")}
          >
            <PieChart size={24} />
          </button>
          <button
            className={activeTab === "categories" ? "active" : ""}
            onClick={() => setActiveTab("categories")}
          >
            <LayoutGrid size={24} />
          </button>
          <button
            className={activeTab === "history" ? "active" : ""}
            onClick={() => setActiveTab("history")}
          >
            <History size={24} />
          </button>
          <button
            className={activeTab === "offline" ? "active" : ""}
            onClick={() => setActiveTab("offline")}
          >
            <PauseCircle size={24} />
          </button>
          <button
            className={activeTab === "settings" ? "active" : ""}
            onClick={() => setActiveTab("settings")}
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
        >
          <MessageCircleHeart size={20} />
        </button>
        <button onClick={() => setTheme(theme === "light" ? "dark" : "light")}>
          {theme === "light" ? <Moon size={20} /> : <Sun size={20} />}
        </button>
        <button onClick={() => setLang(lang === "zh" ? "en" : "zh")}>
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
      <ReturnPopup
        isOpen={true}
        onClose={() => {
          import("@tauri-apps/api/window").then(({ getCurrentWindow }) => {
            getCurrentWindow().close();
          });
        }}
        idleData={data}
        t={t}
        tags={offlineTags} // Might be empty initially, fetch offlineTags effect still runs
        isStandalone={true}
        onTagSelect={async (tag, data) => {
          if (window.tauriAPI && data) {
            try {
              // [BUG FIX] 必须传 duration_secs（秒数），而非 end_ts（毫秒时间戳）
              // end_ts 约等于 1.7万亿（ms），传入后会被当成秒数，导致显示几亿小时
              await window.tauriAPI.submitOfflineActivity(
                Number(data.start_ts),
                Number(data.duration_secs),
                tag.id,
              );
            } catch (e) {
              console.error(e);
            }
          }
        }}
      />
    );
  }

  return (
    <>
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
        >
          <Minus size={16} strokeWidth={3} />
        </button>
        <button
          onClick={() => tauriAPI.maximize()}
          className="win-btn"
          data-tauri-drag-region="false"
        >
          <Square size={12} strokeWidth={3} />
        </button>
        <button
          onClick={() => tauriAPI.close()}
          className="win-btn close"
          data-tauri-drag-region="false"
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
          <AnimatePresence mode="wait" initial={false}>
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
                <Settings
                  t={t}
                  onExport={handleExport}
                  onImport={handleImportClick}
                  onBackup={handleBackup}
                />
              )}
            </AnimateLayout>
          </AnimatePresence>

          {/* Import Confirmation Modal */}
          <Modal
            isOpen={showImportConfirm}
            onClose={() => setShowImportConfirm(false)}
            showCloseIcon={false}
            style={{ width: "360px", textAlign: "center" }}
          >
            <Upload
              size={48}
              style={{ color: "#3b82f6", marginBottom: "16px" }}
            />
            <h3
              style={{
                marginBottom: "12px",
                fontWeight: 800,
                fontSize: "1.2rem",
              }}
            >
              {t.importConfirmTitle || "Import Data"}
            </h3>
            <p
              style={{
                marginBottom: "24px",
                fontWeight: 600,
                opacity: 0.7,
                fontSize: "0.9rem",
              }}
            >
              {t.importConfirm ||
                "This will merge external data into your current database. Continue?"}
            </p>
            <div
              style={{ display: "flex", gap: "12px", justifyContent: "center" }}
            >
              <button
                className="brutalist-btn"
                style={{ background: "#fff", flex: 1 }}
                onClick={() => setShowImportConfirm(false)}
              >
                {t.cancel || "Cancel"}
              </button>
              <button
                className="brutalist-btn"
                style={{ background: "#3b82f6", color: "#fff", flex: 1 }}
                onClick={confirmImport}
              >
                {t.confirmImport || "Import"}
              </button>
            </div>
          </Modal>
        </main>
      </div>

      {/* AFK Return Popup */}
      <ReturnPopup
        isOpen={showReturnPopup}
        onClose={() => setShowReturnPopup(false)}
        idleData={idleData}
        t={t}
        tags={offlineTags}
        onTagSelect={async (tag, data) => {
          console.log(
            "[App] User selected tag:",
            tag,
            "for idle period:",
            data,
          );
          if (window.tauriAPI && data) {
            try {
              // Ensure numeric values
              const startTs = Number(data.start_ts);
              const durationSecs = Number(data.duration_secs);
              console.log("[App] Submitting offline activity:", {
                startTs,
                durationSecs,
                label: tag.label,
              });

              await window.tauriAPI.submitOfflineActivity(
                startTs,
                durationSecs,
                tag.id,
              );
            } catch (err) {
              console.error("[App] Failed to submit offline activity:", err);
            }
          }
          setShowReturnPopup(false);
        }}
      />

      {/* Community Modal */}
      <CommunityModal
        isOpen={showCommunityModal}
        onClose={() => setShowCommunityModal(false)}
        t={t}
      />

      {/* Global AI Status Toast */}
      <AIToast />
    </>
  );
}

export default App;
