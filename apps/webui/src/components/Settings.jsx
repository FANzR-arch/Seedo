/*
[INPUT]  ：t (翻译字典), settings (配置对象), onUpdate (回调)
[OUTPUT] ：设置管理中心 UI，分页展示所有应用设置项
[POS]    ：App.jsx 的设置页签内容
[DECISION]：重构为组件化架构，样式分离至 Settings.css，所有子组件接收 t 翻译字典
*/
import React, { useState, useEffect } from "react";
import SettingsNav from "./settings/SettingsNav";
import GeneralSettings from "./settings/GeneralSettings";
import BehaviorSettings from "./settings/BehaviorSettings";
import DataSettings from "./settings/DataSettings";
import AboutSettings from "./settings/AboutSettings";
import AISettings from "./settings/AISettings";
import { tauriAPI } from "../tauriAPI";
import "./settings/Settings.css";

const Settings = ({ t, onExport, onImport, onBackup }) => {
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
      let data = raw ? JSON.parse(raw) : {
        general: { autoStart: false, startPage: "dashboard", moreDisplayCount: 10 },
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

      // 3. Autostart sync
      const autoStartEnabled = await tauriAPI.isEnabledAutostart();
      data.general.autoStart = autoStartEnabled;

      setSettings(data);
    } catch (e) {
      console.error("[Settings] Load failed:", e);
      setSettings({
        general: { autoStart: false, startPage: "dashboard", moreDisplayCount: 10 },
        behavior: { sleepMonitor: false },
        data: {},
      });
    }
    setLoading(false);
  };

  const saveSettings = async (newSettings) => {
    setSettings(newSettings);
    await tauriAPI.saveSettings("app_settings", JSON.stringify(newSettings));
  };

  const handleAutoStartToggle = async () => {
    const newValue = !settings.general.autoStart;
    if (newValue) {
      await tauriAPI.enableAutostart();
    } else {
      await tauriAPI.disableAutostart();
    }

    const updated = {
      ...settings,
      general: { ...settings.general, autoStart: newValue },
    };
    saveSettings(updated);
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
      <div
        style={{
          display: "grid",
          gridTemplateColumns:
            activeTab === "general"
              ? "repeat(auto-fit, minmax(400px, 1fr))"
              : "1fr",
          gap: "24px",
          alignContent: "start",
        }}
      >
        {activeTab === "general" && (
          <GeneralSettings
            settings={settings}
            saveSettings={saveSettings}
            handleAutoStartToggle={handleAutoStartToggle}
            t={t}
          />
        )}

        {activeTab === "behavior" && (
          <BehaviorSettings
            settings={settings}
            saveSettings={saveSettings}
            t={t}
          />
        )}

        {activeTab === "data" && (
          <DataSettings
            onExport={onExport}
            onImport={onImport}
            onBackup={onBackup}
            t={t}
          />
        )}

        {activeTab === "ai" && <AISettings t={t} tauriAPI={tauriAPI} />}

        {activeTab === "about" && <AboutSettings t={t} />}
      </div>
    </div>
  );
};

export default Settings;
