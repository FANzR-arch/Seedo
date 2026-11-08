/*
[INPUT]  ：t (翻译字典), settings (配置对象), onUpdate (回调)
[OUTPUT] ：设置管理中心 UI，分页展示所有应用设置项
[POS]    ：App.jsx 的设置页签内容
[DECISION]：重构为组件化架构，样式分离至 Settings.css，所有子组件接收 t 翻译字典
*/
import React, { useState, useEffect, useRef } from "react";
import SettingsNav from "./settings/SettingsNav";
import GeneralSettings from "./settings/GeneralSettings";
import DataSettings from "./settings/DataSettings";
import AboutSettings from "./settings/AboutSettings";
import AISettings from "./settings/AISettings";
import AgentSettings from "./settings/AgentSettings";
import { tauriAPI } from "../tauriAPI";
import "./settings/Settings.css";

const DEFAULT_SETTINGS = {
  general: {
    autoStart: false,
    startPage: "dashboard",
    moreDisplayCount: 20,
  },
  behavior: { sleepMonitor: false },
  data: {},
};

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v);

// Deep-merge stored settings over defaults so missing sections never crash
// the page or get overwritten with defaults on the next save.
const mergeWithDefaults = (defaults, stored) => {
  if (!isPlainObject(stored)) return structuredClone(defaults);
  const out = { ...stored };
  Object.entries(defaults).forEach(([key, value]) => {
    if (isPlainObject(value)) {
      out[key] = mergeWithDefaults(value, stored[key]);
    } else if (out[key] === undefined) {
      out[key] = value;
    }
  });
  return out;
};

const Settings = ({ t }) => {
  const [activeTab, setActiveTab] = useState(() => window.location.hash === "#agent" ? "agent" : "general");
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const settingsRef = useRef(null);
  const autoStartBusyRef = useRef(false);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    let data;
    try {
      // 1. Load basic settings from backend
      const raw = await tauriAPI.getSettings("app_settings");
      let parsed = null;
      if (raw) {
        try {
          parsed = JSON.parse(raw);
        } catch (parseError) {
          console.error("[Settings] app_settings is not valid JSON:", parseError);
        }
      }
      data = mergeWithDefaults(DEFAULT_SETTINGS, parsed);
      // Legacy value from older builds
      if (data.general.startPage === "stats") {
        data.general.startPage = "statistics";
      }
    } catch (e) {
      console.error("[Settings] Load failed:", e);
      data = mergeWithDefaults(DEFAULT_SETTINGS, null);
    }

    try {
      // 2. Migration: move legacy localStorage AI config into backend storage
      const localAI = localStorage.getItem("seedo_ai_config");
      if (localAI) {
        const aiRaw = await tauriAPI.getSettings("ai_config");
        let migrated = Boolean(aiRaw);
        if (!aiRaw) {
          console.log("[Settings] Migrating AI config to backend...");
          migrated = await tauriAPI.saveSettings("ai_config", localAI);
        }
        // Only drop the plain-text copy once the backend definitely has it
        if (migrated) localStorage.removeItem("seedo_ai_config");
      }
    } catch (e) {
      console.error("[Settings] AI config migration failed:", e);
    }

    try {
      // 3. Autostart sync: the plugin state is the effective source of truth.
      const storedAutoStart = await tauriAPI.getSettings("launch_at_startup");
      const autoStartEnabled = await tauriAPI.isEnabledAutostart();
      data.general.autoStart = Boolean(autoStartEnabled);
      if (storedAutoStart !== String(Boolean(autoStartEnabled))) {
        await tauriAPI.saveSettings(
          "launch_at_startup",
          String(Boolean(autoStartEnabled)),
        );
      }
    } catch (e) {
      console.error("[Settings] Autostart sync failed:", e);
    }

    setSettings(data);
    setLoading(false);
  };

  const saveSettings = async (newSettings) => {
    const previousSettings = settingsRef.current;
    setSettings(newSettings);
    try {
      const result = await tauriAPI.saveSettings(
        "app_settings",
        JSON.stringify(newSettings),
      );
      if (result === false) {
        throw new Error(t.settingsSaveFailed || "Failed to save settings.");
      }
      return true;
    } catch (error) {
      setSettings(previousSettings);
      throw error;
    }
  };

  const handleAutoStartToggle = async () => {
    // Ignore rapid repeated clicks while the OS autostart call is in flight
    if (autoStartBusyRef.current) return false;
    autoStartBusyRef.current = true;
    try {
      const current = settingsRef.current;
      const previousValue = Boolean(current.general.autoStart);
      const newValue = !previousValue;
      const result = await tauriAPI.saveSettings(
        "launch_at_startup",
        String(newValue),
      );
      if (result === false) {
        throw new Error(t.settingsSaveFailed || "Failed to save settings.");
      }

      const updated = {
        ...current,
        general: { ...current.general, autoStart: newValue },
      };

      try {
        await saveSettings(updated);
        return true;
      } catch (error) {
        await tauriAPI.saveSettings("launch_at_startup", String(previousValue));
        throw error;
      }
    } finally {
      autoStartBusyRef.current = false;
    }
  };

  if (loading || !settings) {
    return (
      <div style={{ padding: "40px", textAlign: "center" }}>
        {t.loading || "Loading..."}
      </div>
    );
  }

  return (
    <div className="settings-container">
      {/* Tab Navigation */}
      <SettingsNav activeTab={activeTab} setActiveTab={setActiveTab} t={t} />

      {/* Tab Content */}
      <div className="settings-content">
        {activeTab === "general" && (
          <GeneralSettings
            settings={settings}
            saveSettings={saveSettings}
            handleAutoStartToggle={handleAutoStartToggle}
            t={t}
          />
        )}

        {activeTab === "data" && <DataSettings t={t} />}

        {activeTab === "ai" && <AISettings t={t} tauriAPI={tauriAPI} />}
        {activeTab === "agent" && <AgentSettings t={t} />}

        {activeTab === "about" && <AboutSettings t={t} />}
      </div>
    </div>
  );
};

export default Settings;
