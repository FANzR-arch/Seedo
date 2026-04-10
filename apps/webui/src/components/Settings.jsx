/*
[INPUT]  ：t (翻译字典), settings (配置对象), onUpdate (回调)
[OUTPUT] ：设置管理中心 UI，分页展示所有应用设置项
[POS]    ：App.jsx 的设置页签内容
[DECISION]：重构为组件化架构，样式分离至 Settings.css，所有子组件接收 t 翻译字典
*/
import React, { useState, useEffect } from "react";
import SettingsNav from "./settings/SettingsNav";
import GeneralSettings from "./settings/GeneralSettings";
import DataSettings from "./settings/DataSettings";
import AboutSettings from "./settings/AboutSettings";
import AISettings from "./settings/AISettings";
import { tauriAPI } from "../tauriAPI";
import "./settings/Settings.css";

const Settings = ({ t }) => {
  const [activeTab, setActiveTab] = useState("general");
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      // 1. Load basic settings from backend
      const raw = await tauriAPI.getSettings("app_settings");
      let data = raw
        ? JSON.parse(raw)
        : {
            general: {
              autoStart: false,
              startPage: "dashboard",
              moreDisplayCount: 20,
            },
            behavior: { sleepMonitor: false },
            data: {},
          };

      // 2. Migration Logic: Sync AI config from localStorage to Backend if not yet present
      const aiRaw = await tauriAPI.getSettings("ai_config");
      if (!aiRaw) {
        const localAI = localStorage.getItem("seedo_ai_config");
        if (localAI) {
          console.log("[Settings] Migrating AI config to backend...");
          await tauriAPI.saveSettings("ai_config", localAI);
        }
      }

      // 3. Autostart sync: the plugin state is the effective source of truth.
      const storedAutoStart = await tauriAPI.getSettings("launch_at_startup");
      const autoStartEnabled = await tauriAPI.isEnabledAutostart();
      data.general.autoStart = autoStartEnabled;
      if (storedAutoStart !== String(autoStartEnabled)) {
        await tauriAPI.saveSettings(
          "launch_at_startup",
          String(autoStartEnabled),
        );
      }

      setSettings(data);
    } catch (e) {
      console.error("[Settings] Load failed:", e);
      setSettings({
        general: {
          autoStart: false,
          startPage: "dashboard",
          moreDisplayCount: 10,
        },
        behavior: { sleepMonitor: false },
        data: {},
      });
    }
    setLoading(false);
  };

  const saveSettings = async (newSettings) => {
    const previousSettings = settings;
    setSettings(newSettings);
    try {
      const result = await tauriAPI.saveSettings(
        "app_settings",
        JSON.stringify(newSettings),
      );
      if (result === null) {
        throw new Error(t.settingsSaveFailed || "Failed to save settings.");
      }
      return true;
    } catch (error) {
      setSettings(previousSettings);
      throw error;
    }
  };

  const handleAutoStartToggle = async () => {
    const previousValue = settings.general.autoStart;
    const newValue = !previousValue;
    const result = await tauriAPI.saveSettings(
      "launch_at_startup",
      String(newValue),
    );
    if (result === null) {
      throw new Error(t.settingsSaveFailed || "Failed to save settings.");
    }

    const updated = {
      ...settings,
      general: { ...settings.general, autoStart: newValue },
    };

    try {
      await saveSettings(updated);
      return true;
    } catch (error) {
      await tauriAPI.saveSettings("launch_at_startup", String(previousValue));
      throw error;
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

        {activeTab === "about" && <AboutSettings t={t} />}
      </div>
    </div>
  );
};

export default Settings;
