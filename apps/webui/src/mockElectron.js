const HOUR_CAPACITY_SEC = 3600;
const DAY_CAPACITY_SEC = 86400;

const formatDateKey = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;

const buildHourBucket = (baseDate, hour, values = {}) => {
  const bucketStart = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate(),
    hour,
    0,
    0,
    0,
  );
  const bucketEnd = new Date(bucketStart.getTime() + HOUR_CAPACITY_SEC * 1000);
  const total = Object.values(values).reduce((sum, value) => sum + value, 0);

  return {
    hour,
    label: `${hour}:00`,
    bucket_key: `${formatDateKey(bucketStart)}T${String(hour).padStart(2, "0")}`,
    bucket_start_ts: bucketStart.getTime(),
    bucket_end_ts: bucketEnd.getTime(),
    bucket_capacity_sec: HOUR_CAPACITY_SEC,
    total,
    ...values,
  };
};

const buildDayBucket = (date, values = {}) => {
  const bucketStart = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    0,
    0,
    0,
    0,
  );
  const bucketEnd = new Date(bucketStart.getTime() + DAY_CAPACITY_SEC * 1000);
  const total = Object.values(values).reduce((sum, value) => sum + value, 0);

  return {
    label: formatDateKey(bucketStart),
    bucket_key: formatDateKey(bucketStart),
    bucket_start_ts: bucketStart.getTime(),
    bucket_end_ts: bucketEnd.getTime(),
    bucket_capacity_sec: DAY_CAPACITY_SEC,
    total,
    ...values,
  };
};

const buildMonthBucket = (year, monthIndex, values = {}) => {
  const bucketStart = new Date(year, monthIndex, 1, 0, 0, 0, 0);
  const bucketEnd = new Date(year, monthIndex + 1, 1, 0, 0, 0, 0);
  const total = Object.values(values).reduce((sum, value) => sum + value, 0);

  return {
    label: `${monthIndex + 1}月`,
    bucket_key: `${year}-${String(monthIndex + 1).padStart(2, "0")}`,
    bucket_start_ts: bucketStart.getTime(),
    bucket_end_ts: bucketEnd.getTime(),
    bucket_capacity_sec: Math.round(
      (bucketEnd.getTime() - bucketStart.getTime()) / 1000,
    ),
    total,
    ...values,
  };
};

const buildMockHourly = () => {
  const baseDate = new Date(2026, 0, 15);
  const hourly = Array.from({ length: 24 }, (_, hour) =>
    buildHourBucket(baseDate, hour),
  );

  hourly[9] = buildHourBucket(baseDate, 9, { dev: 600 });
  hourly[10] = buildHourBucket(baseDate, 10, { dev: 1200, work: 600 });
  hourly[11] = buildHourBucket(baseDate, 11, { dev: 1800, work: 600 });
  hourly[12] = buildHourBucket(baseDate, 12, {
    work: 600,
    entertainment: 1200,
  });

  return hourly;
};

const buildWeeklyTrend = () => {
  const today = new Date();
  const mondayOffset = (today.getDay() + 6) % 7;
  const monday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate() - mondayOffset,
  );

  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(
      monday.getFullYear(),
      monday.getMonth(),
      monday.getDate() + index,
    );
    const work = (4 + (index % 3)) * 3600;
    const dev = (2 + (index % 2)) * 3600;
    const entertainment = index === 5 ? 3 * 3600 : index === 6 ? 4 * 3600 : 0;
    return buildDayBucket(date, {
      dev,
      work,
      entertainment,
    });
  });
};

const buildMonthlyTrend = () => {
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  return Array.from({ length: daysInMonth }, (_, index) => {
    const date = new Date(year, month, index + 1);
    const work = ((index % 5) + 3) * 3600;
    const dev = ((index % 4) + 1) * 1800;
    const entertainment = index % 7 === 5 ? 2 * 3600 : 0;
    return buildDayBucket(date, {
      dev,
      work,
      entertainment,
    });
  });
};

const buildYearlyTrend = () => {
  const year = new Date().getFullYear();
  return Array.from({ length: 12 }, (_, monthIndex) => {
    const workPerDay =
      monthIndex === 1 || monthIndex === 2 ? 14 * 3600 : 8 * 3600;
    const monthStart = new Date(year, monthIndex, 1);
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const dev = Math.round(daysInMonth * 2.5 * 3600);
    const work = workPerDay * daysInMonth;
    const entertainment =
      monthIndex >= 5 && monthIndex <= 7 ? daysInMonth * 3600 : 0;
    return buildMonthBucket(year, monthIndex, {
      dev,
      work,
      entertainment,
    });
  });
};

const buildMockTrend = (range) => {
  if (range === "week") return buildWeeklyTrend();
  if (range === "month") return buildMonthlyTrend();
  if (range === "year") return buildYearlyTrend();
  return [];
};

// Mock Data for consistent UI testing
const MOCK_DATA = {
  stats: [
    {
      process_name: "Code.exe",
      total_duration: 3600,
      category: "dev",
      path: "C:\\VSCode\\Code.exe",
    },
    {
      process_name: "chrome.exe",
      total_duration: 1800,
      category: "work",
      path: "C:\\Chrome\\chrome.exe",
    },
    {
      process_name: "Spotify.exe",
      total_duration: 1200,
      category: "entertainment",
      path: "C:\\Spotify\\Spotify.exe",
    },
  ],
  categories: {
    dev: 3600,
    work: 1800,
    entertainment: 1200,
  },
  settings: {
    general: { language: "zh", theme: "light", autoStart: false },
    behavior: { idleThreshold: 300, minimizeToTray: true },
  },
  hourly: buildMockHourly(),
};

export const setupMockElectron = async () => {
  // Preview builds can still import @tauri-apps/api, so detect the runtime bridge instead.
  const isTauri = Boolean(window.__TAURI__?.core?.invoke);
  if (isTauri) {
    console.log("[Seedo] Running in Tauri environment");
  } else {
    console.log("[Seedo] Not in Tauri, checking for Electron...");
  }

  if (isTauri) {
    // Import tauriAPI dynamically
    const { tauriAPI } = await import("./tauriAPI.js");

    // Create electronAPI adapter that maps to Tauri commands
    window.electronAPI = {
      // Stats
      getTodayStats: async () => tauriAPI.getTodayStats(),
      getStatsByRange: async (range) => tauriAPI.getStatsByRange(range),
      getStatsByDate: async (date) => tauriAPI.getStatsByDate(date),
      getHeatmapData: async (year) => tauriAPI.getHeatmapData(year),

      // Categories & Settings
      getCategories: async () => tauriAPI.getCategories(),
      saveCategories: async (cats) => tauriAPI.saveCategories(cats),
      setCategory: async (appOrDomain, categoryId) =>
        tauriAPI.setCategoryRule(appOrDomain, categoryId),
      getOfflineTags: async () => tauriAPI.getOfflineTags(),
      addOfflineTag: async (l, e, c) => tauriAPI.addOfflineTag(l, e, c),
      deleteOfflineTag: async (id) => tauriAPI.deleteOfflineTag(id),
      updateOfflineEventTag: async (eid, tid) =>
        tauriAPI.updateOfflineEventTag(eid, tid),
      getOfflineActivities: async (date) => tauriAPI.getOfflineActivities(date),
      saveOfflineTags: async () => true,

      getSettings: async () => ({
        general: {
          topDisplayCount: 10,
          moreDisplayCount: 20,
          autoStart: await tauriAPI.isEnabledAutostart(),
        },
        behavior: { idleThreshold: 300, minimizeToTray: true },
      }),
      saveSettings: async () => true,
      setAutoStart: async (enable) => {
        if (enable) return { success: await tauriAPI.enableAutostart() };
        else return { success: await tauriAPI.disableAutostart() };
      },

      // Window Controls
      minimize: () => tauriAPI.minimize(),
      minimizeWindow: async () => {
        try {
          const { getCurrentWindow } = await import("@tauri-apps/api/window");
          const appWindow = getCurrentWindow();
          await appWindow.minimize();
        } catch (e) {
          console.warn("[Tauri] minimizeWindow failed, falling back:", e);
        }
      },

      closeWindow: async () => {
        try {
          // For Seedo, "Close" means Hide to Tray
          const { getCurrentWindow } = await import("@tauri-apps/api/window");
          const appWindow = getCurrentWindow();
          await appWindow.hide();
        } catch (e) {
          console.warn("[Tauri] hideWindow failed:", e);
        }
      },

      // Events
      onDataUpdate: (cb) => {
        // Poll every 5s for updates
        const interval = setInterval(async () => {
          const data = await tauriAPI.getTodayStats();
          cb(data);
        }, 5000);
        return () => clearInterval(interval);
      },
      getAppIcon: async (path) => tauriAPI.getAppIcon(path),
    };

    return;
  }

  // Check if Electron API exists
  if (window.electronAPI) {
    console.log("[Seedo] Running in Electron, using real backend");
    return;
  }

  console.warn("[Seedo] No backend detected, using Mock Electron API");

  window.electronAPI = {
    // Stats
    getTodayStats: async () => ({
      stats: MOCK_DATA.stats,
      categories: MOCK_DATA.categories,
      hourly: MOCK_DATA.hourly,
      total: 6600,
    }),
    getStatsByRange: async (range) => ({
      stats: MOCK_DATA.stats,
      categories: MOCK_DATA.categories,
      trend: buildMockTrend(range),
      total: 6600,
    }),
    getStatsByDate: async (date) => ({
      stats: MOCK_DATA.stats,
      categories: MOCK_DATA.categories,
      hourly: MOCK_DATA.hourly,
      total: 6600,
    }),
    getHeatmapData: async () => ({ "2025-01-01": 5000 }),

    // Categories & Settings
    getCategories: async () => {
      const stored = localStorage.getItem("seedo-mock-categories");
      if (stored) return JSON.parse(stored);
      return [
        {
          id: "dev",
          name: "Dev",
          color: "#a7f3d0",
          icon: "code",
          iconType: "emoji",
          iconValue: "💻",
        },
        {
          id: "work",
          name: "Work",
          color: "#fde68a",
          icon: "briefcase",
          iconType: "emoji",
          iconValue: "💼",
        },
        {
          id: "entertainment",
          name: "Entertainment",
          color: "#fbcfe8",
          icon: "tv",
          iconType: "emoji",
          iconValue: "🎮",
        },
      ];
    },
    saveCategories: async (cats) => {
      localStorage.setItem("seedo-mock-categories", JSON.stringify(cats));
      return true;
    },
    setCategory: async (appOrDomain, categoryId) => {
      // Silently update category in mock mode
      return true;
    },
    getOfflineTags: async () => [
      { id: "rest", label: "休息", emoji: "🛌", color: "#a7f3d0" },
    ],
    addOfflineTag: async () => true,
    deleteOfflineTag: async () => true,
    updateOfflineEventTag: async () => true,
    getOfflineActivities: async () => [],
    saveOfflineTags: async () => true,

    getSettings: async () => MOCK_DATA.settings,
    saveSettings: async () => true,
    setAutoStart: async () => true,

    // Window Controls
    minimize: () => {},
    maximize: () => {},
    close: () => {},

    // Events
    onDataUpdate: (cb) => {
      // Simulate live update every 5s
      setInterval(() => {
        cb({ ...MOCK_DATA, total: MOCK_DATA.total + 60 });
      }, 5000);
      return () => {};
    },
    getAppIcon: async () => null, // Return null to trigger fallback
  };
};
