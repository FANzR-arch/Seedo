/*
[INPUT]  ：@tauri-apps/api/core, Rust Backend Commands
[OUTPUT] ：Unified Frontend API for Tauri
[POS]    ：Frontend <-> Backend Bridge
[DECISION]：Encapsulate all Tauri invoke calls here to keep UI components unaware of IPC details.
*/
import { invoke } from "@tauri-apps/api/core";
import { enable, disable, isEnabled } from "@tauri-apps/plugin-autostart";

// Tauri Command Adapter
export const tauriAPI = {
  runAgentWorklogSync: async () => {
    try { return await invoke("run_agent_worklog_sync"); } catch { return null; }
  },
  getAgentWorklogSyncStatus: async () => {
    try { return await invoke("get_agent_worklog_sync_status"); } catch { return null; }
  },
  getAgentApiConfig: async () => {
    try { return await invoke("get_agent_api_config"); } catch { return null; }
  },
  clearAgentRecords: async () => {
    try { return await invoke("clear_agent_records"); } catch { return null; }
  },
  getAgentSummary: async (date) => {
    try { return await invoke("get_agent_summary", { date }); } catch { return null; }
  },
  getAgentSummaryRange: async (startDate, endDate) => {
    try { return await invoke("get_agent_summary_range", { startDate, endDate }); } catch { return null; }
  },
  setAgentApiConfig: async (patch) => {
    try { return await invoke("set_agent_api_config", { patch }); } catch { return null; }
  },
  regenerateAgentToken: async () => {
    try { return await invoke("regenerate_agent_token"); } catch { return null; }
  },
  copyAgentToken: async () => {
    try {
      await navigator.clipboard.writeText(await invoke("copy_agent_token"));
      return true;
    } catch { return false; }
  },
  getAgentApiLog: async () => {
    try { return await invoke("get_agent_api_log"); } catch { return []; }
  },
  openAgentKitDir: async () => {
    try { await invoke("open_agent_kit_dir"); return true; } catch { return false; }
  },
  // Database Commands
  listEvents: async () => {
    try {
      const result = await invoke("list_events");
      console.log("[Tauri] list_events result:", result);
      return result;
    } catch (err) {
      console.error("[Tauri] list_events error:", err);
      return [];
    }
  },

  debugInsertFakeData: async () => {
    try {
      const result = await invoke("debug_insert_fake_data");
      console.log("[Tauri] debug_insert_fake_data result:", result);
      return result;
    } catch (err) {
      console.error("[Tauri] debug_insert_fake_data error:", err);
      return null;
    }
  },

  getTodayStats: async () => {
    try {
      // [v4.4] Redirect to smart attribution logic for instant auto-classification
      // Use local date string matching Rust's expectation (NaiveDate parsed from string)
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, "0");
      const day = String(now.getDate()).padStart(2, "0");
      const dateStr = `${year}-${month}-${day}`;

      const result = await invoke("get_stats_with_attribution", {
        date: dateStr,
      });
      console.log("[Tauri] get_today_stats (redirected) result:", result);
      return result;
    } catch (err) {
      console.error("[Tauri] get_today_stats error:", err);
      return { stats: [], categories: {}, hourly: [], total: 0 };
    }
  },

  getStatsByRange: async (range, anchorDate) => {
    try {
      // [FIX #1] 传递 anchorDate 给后端，支持历史周/月/年查询
      const result = await invoke("get_stats_by_range", {
        range,
        anchorDate: anchorDate || null,
      });
      console.log("[Tauri] get_stats_by_range result:", result);
      return result;
    } catch (err) {
      console.error("[Tauri] get_stats_by_range error:", err);
      return { stats: [], categories: {}, trend: [], total: 0 };
    }
  },

  getStatsByDate: async (date) => {
    try {
      // [v4.4] Use attribution-aware stats
      const result = await invoke("get_stats_with_attribution", { date });
      console.log("[Tauri] get_stats_with_attribution result:", result);
      return result;
    } catch (err) {
      console.error("[Tauri] get_stats_by_date error:", err);
      return { stats: [], categories: {}, hourly: [], total: 0 };
    }
  },

  getCategories: async () => {
    try {
      const result = await invoke("get_categories");
      console.log("[Tauri] get_categories result:", result);
      return result;
    } catch (err) {
      console.error("[Tauri] get_categories error:", err);
      return [];
    }
  },

  // [NEW] Settings Management
  getSettings: async (key) => {
    try {
      const result = await invoke("get_settings", { key });
      return result;
    } catch (e) {
      console.error("[tauriAPI] getSettings error:", e);
      return null;
    }
  },

  saveSettings: async (key, value) => {
    try {
      // Rust returns Result<(), String>; `()` arrives as null, so report
      // success explicitly instead of passing the raw value through.
      await invoke("save_settings", {
        key,
        value: typeof value === "string" ? value : JSON.stringify(value),
      });
      return true;
    } catch (e) {
      console.error("[tauriAPI] saveSettings error:", e);
      return false;
    }
  },

  // [NEW] Collector Control
  setPaused: async (paused) => {
    try {
      const result = await invoke("set_collector_paused", { paused });
      return result;
    } catch (e) {
      console.error("[tauriAPI] setPaused error:", e);
      return null;
    }
  },

  saveCategories: async (categories) => {
    try {
      const result = await invoke("save_categories", { categories });
      console.log("[Tauri] save_categories result:", result);
      return result;
    } catch (err) {
      console.error("[Tauri] save_categories error:", err);
      return false;
    }
  },

  deleteCategory: async (id) => {
    try {
      await invoke("delete_category", { id });
      return true;
    } catch (err) {
      console.error("[Tauri] delete_category error:", err);
      return false;
    }
  },

  setCategoryRule: async (appOrDomain, categoryId) => {
    try {
      const result = await invoke("set_category_rule", {
        appOrDomain,
        categoryId,
      });
      console.log("[Tauri] set_category_rule result:", result);
      return result;
    } catch (err) {
      console.error("[Tauri] set_category_rule error:", err);
      return false;
    }
  },

  getHeatmapData: async (year) => {
    try {
      const result = await invoke("get_heatmap_data", { year });
      console.log("[Tauri] get_heatmap_data result:", result);
      return result;
    } catch (err) {
      console.error("[Tauri] get_heatmap_data error:", err);
      return {};
    }
  },

  submitOfflineActivity: async (startMs, durationSecs, label) => {
    try {
      // Tauri invokes usually auto-convert camelCase keys to snake_case args in Rust
      const result = await invoke("submit_offline_activity", {
        startTs: startMs,
        durationSecs: durationSecs,
        label: label,
      });
      console.log("[Tauri] submit_offline_activity result:", result);
      return true;
    } catch (err) {
      console.error("[Tauri] submit_offline_activity error:", err);
      return false;
    }
  },
  getAppIcon: async (path) => {
    try {
      const result = await invoke("get_app_icon", { path });
      // console.log('[Tauri] get_app_icon result length:', result ? result.length : 0);
      return result;
    } catch (err) {
      console.error("[Tauri] get_app_icon error:", err);
      return null;
    }
  },

  // v4.4 Smart Review
  saveDailyPlan: async (date, content) => {
    try {
      // Rust returns Result<(), String>: `()` arrives as null, so report
      // success explicitly — callers must be able to tell failure apart.
      await invoke("save_daily_plan", { date, content });
      return true;
    } catch (err) {
      console.error("[Tauri] save_daily_plan error:", err);
      return false;
    }
  },

  getDailyPlan: async (date) => {
    try {
      const result = await invoke("get_daily_plan", { date });
      return result;
    } catch (err) {
      console.error("[Tauri] get_daily_plan error:", err);
      return null;
    }
  },

  createRule: async (name, category, priority, matchCriteria) => {
    try {
      const result = await invoke("create_rule", {
        name,
        category,
        priority,
        matchCriteria,
      });
      return result;
    } catch (err) {
      console.error("[Tauri] create_rule error:", err);
      return null;
    }
  },

  updateRule: async (id, name, category, priority, matchCriteria) => {
    try {
      await invoke("update_rule", {
        id,
        name,
        category,
        priority,
        matchCriteria,
      });
      return true;
    } catch (err) {
      console.error("[Tauri] update_rule error:", err);
      return false;
    }
  },

  deleteRule: async (id) => {
    try {
      await invoke("delete_rule", { id });
      return true;
    } catch (err) {
      console.error("[Tauri] delete_rule error:", err);
      return false;
    }
  },

  getAttributionRules: async () => {
    try {
      const result = await invoke("get_attribution_rules");
      return result;
    } catch (err) {
      console.error("[Tauri] get_attribution_rules error:", err);
      return [];
    }
  },

  getStatsWithAttribution: async (date) => {
    try {
      const result = await invoke("get_stats_with_attribution", { date });
      return result;
    } catch (err) {
      console.error("[Tauri] get_stats_with_attribution error:", err);
      return null;
    }
  },

  // [Task 2.1] 获取指定日期的详细活动列表 (包含 url, page_type, title 等)
  getActivitiesByDate: async (date) => {
    try {
      const result = await invoke("get_activities_by_date", { date });
      console.log(
        "[Tauri] get_activities_by_date result count:",
        result?.length || 0,
      );
      return result || [];
    } catch (err) {
      console.error("[Tauri] get_activities_by_date error:", err);
      return [];
    }
  },

  getActivitiesByRange: async (startTs, endTs) => {
    try {
      const result = await invoke("get_activities_by_range", {
        startTs,
        endTs,
      });
      console.log(
        "[Tauri] get_activities_by_range result count:",
        result?.length || 0,
      );
      return result || [];
    } catch (err) {
      console.error("[Tauri] get_activities_by_range error:", err);
      return [];
    }
  },

  // [Task 3.1] AI Data Source Aggregation
  getActivitiesForAI: async (date) => {
    try {
      const result = await invoke("get_activities_for_ai", { date });
      console.log(
        "[Tauri] get_activities_for_ai result:",
        result ? result.length : 0,
        "apps",
      );
      return result || [];
    } catch (err) {
      console.error("[Tauri] get_activities_for_ai error:", err);
      return [];
    }
  },

  // AI Daily Summary
  saveDailySummary: async (date, content, score, keywords) => {
    try {
      const result = await invoke("save_daily_summary", {
        date,
        content,
        score,
        keywords,
      });
      return result;
    } catch (err) {
      console.error("[Tauri] save_daily_summary error:", err);
      throw err;
    }
  },

  // Offline Tags
  getOfflineTags: async () => {
    try {
      const result = await invoke("get_offline_tags");
      console.log("[Tauri] get_offline_tags result:", result);
      return result;
    } catch (err) {
      console.error("[Tauri] get_offline_tags error:", err);
      return [];
    }
  },

  addOfflineTag: async (label, emoji, color) => {
    try {
      await invoke("add_offline_tag", { label, emoji, color });
      return true;
    } catch (err) {
      console.error("[Tauri] add_offline_tag error:", err);
      return false;
    }
  },

  updateOfflineTag: async (id, label, emoji, color) => {
    try {
      await invoke("update_offline_tag", { id, label, emoji, color });
      return true;
    } catch (err) {
      console.error("[Tauri] update_offline_tag error:", err);
      return false;
    }
  },

  deleteOfflineTag: async (id) => {
    try {
      await invoke("delete_offline_tag", { id });
      return true;
    } catch (err) {
      console.error("[Tauri] delete_offline_tag error:", err);
      return false;
    }
  },

  updateOfflineEventTag: async (eventId, newTagId) => {
    try {
      await invoke("update_offline_event_tag", { eventId, newTagId });
      return true;
    } catch (err) {
      console.error("[Tauri] update_offline_event_tag error:", err);
      return false;
    }
  },

  getOfflineActivities: async (date) => {
    try {
      const result = await invoke("get_offline_activities", { date });
      console.log("[Tauri] get_offline_activities result:", result);
      return result;
    } catch (err) {
      console.error("[Tauri] get_offline_activities error:", err);
      return [];
    }
  },

  getDailySummary: async (date) => {
    try {
      const result = await invoke("get_daily_summary", { date });
      return result;
    } catch (err) {
      console.error("[Tauri] get_daily_summary error:", err);
      return null;
    }
  },

  // Auto Start
  enableAutostart: async () => {
    try {
      await enable();
      return true;
    } catch (err) {
      console.error("[Tauri] enableAutostart error:", err);
      return false;
    }
  },
  disableAutostart: async () => {
    try {
      await disable();
      return true;
    } catch (err) {
      console.error("[Tauri] disableAutostart error:", err);
      return false;
    }
  },
  isEnabledAutostart: async () => {
    try {
      return await isEnabled();
    } catch (err) {
      console.error("[Tauri] isEnabledAutostart error:", err);
      return false;
    }
  },

  // Window Controls
  // [FIX #8] 已删除重复的 debugInsertFakeData 定义（原在 L24 已定义）

  debugClearOfflineData: async () => {
    try {
      const result = await invoke("debug_clear_offline_data");
      return result;
    } catch (e) {
      console.error(e);
      return null;
    }
  },

  deleteOfflineActivity: async (id) => {
    try {
      await invoke("delete_offline_activity", {
        id: Number(id),
      });
      return true;
    } catch (e) {
      console.error("[Tauri] delete_offline_activity error:", e);
      return false;
    }
  },

  updateOfflineActivity: async (id, tagId, startTs, durationSecs) => {
    try {
      await invoke("update_offline_activity", {
        id: Number(id),
        tagId: String(tagId),
        startTs: Number(startTs),
        durationSecs: Number(durationSecs),
      });
      return true;
    } catch (e) {
      console.error("[Tauri] update_offline_activity error:", e);
      return false;
    }
  },

  minimize: async () => {
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().minimize();
    } catch (err) {
      console.error("[Tauri] minimize error:", err);
    }
  },

  maximize: async () => {
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().toggleMaximize();
    } catch (err) {
      console.error("[Tauri] maximize error:", err);
    }
  },

  close: async () => {
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().hide();
    } catch (err) {
      console.error("[Tauri] close error:", err);
    }
  },

  // History Review
  getDailyReviewComposite: async (date) => {
    try {
      const result = await invoke("get_daily_review_composite", { date });
      return result;
    } catch (err) {
      console.error("[Tauri] get_daily_review_composite error:", err);
      return null;
    }
  },

  getMonthlyReviewStats: async (year, month) => {
    try {
      const result = await invoke("get_monthly_review_stats", { year, month });
      return result;
    } catch (err) {
      console.error("[Tauri] get_monthly_review_stats error:", err);
      return [];
    }
  },

  openLogsDir: async () => {
    try {
      await invoke("open_logs_dir");
    } catch (err) {
      console.error("[Tauri] open_logs_dir error:", err);
    }
  },

  exportStandardPackage: async ({ startTs, endTs, rangePreset, redact }) => {
    try {
      return await invoke("export_standard_package", {
        startTs,
        endTs,
        rangePreset,
        redact,
      });
    } catch (err) {
      console.error("[Tauri] export_standard_package error:", err);
      throw new Error(
        typeof err === "string"
          ? err
          : err?.toString?.() || "Standard export failed",
      );
    }
  },

  createBackup: async () => {
    try {
      return await invoke("create_backup");
    } catch (err) {
      console.error("[Tauri] create_backup error:", err);
      throw new Error(
        typeof err === "string" ? err : err?.toString?.() || "Backup failed",
      );
    }
  },

  exportClassificationBundle: async () => {
    try {
      return await invoke("export_classification_bundle");
    } catch (err) {
      console.error("[Tauri] export_classification_bundle error:", err);
      throw new Error(
        typeof err === "string"
          ? err
          : err?.toString?.() || "Classification bundle export failed",
      );
    }
  },

  importClassificationBundle: async (jsonStr) => {
    try {
      return await invoke("import_classification_bundle", { jsonStr });
    } catch (err) {
      console.error("[Tauri] import_classification_bundle error:", err);
      throw new Error(
        typeof err === "string"
          ? err
          : err?.toString?.() || "Classification bundle import failed",
      );
    }
  },
};

// Expose to window for debugging
if (typeof window !== "undefined") {
  window.tauriAPI = tauriAPI;
}
