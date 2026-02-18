/*
[INPUT]  ：settings, saveSettings, handleAutoStartToggle, t (翻译字典)
[OUTPUT] ：General configuration UI（含原行为设置）
[POS]    ：Settings component sub-module
[DECISION]：将行为设置合并至常规，减少导航层级
*/
import React from "react";

const GeneralSettings = ({
  settings,
  saveSettings,
  handleAutoStartToggle,
  t,
}) => {
  return (
    <>
      {/* Auto Start */}
      <div className="brutalist-card" style={{ padding: "24px" }}>
        <h3 style={{ marginBottom: "16px", fontWeight: 800 }}>
          {t.basicSection}
        </h3>
        <div className="settings-group">
          <div>
            <div className="settings-label">{t.autoStart}</div>
            <div className="settings-desc">{t.autoStartDesc}</div>
          </div>
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={settings.general.autoStart}
              onChange={handleAutoStartToggle}
            />
            <span className="slider"></span>
          </label>
        </div>

        {/* Start Page */}
        <div style={{ marginBottom: "16px" }}>
          <label className="settings-label">{t.startPage}</label>
          <select
            value={settings.general.startPage}
            onChange={(e) =>
              saveSettings({
                ...settings,
                general: { ...settings.general, startPage: e.target.value },
              })
            }
            className="settings-input"
          >
            <option value="dashboard">{t.dashboard}</option>
            <option value="stats">{t.statistics}</option>
          </select>
        </div>

        {/* Activity List Display Count */}
        <div>
          <label className="settings-label">{t.moreDisplayCount}</label>
          <input
            type="number"
            min="5"
            max="50"
            value={settings.general.moreDisplayCount}
            onChange={(e) =>
              saveSettings({
                ...settings,
                general: {
                  ...settings.general,
                  moreDisplayCount: parseInt(e.target.value),
                },
              })
            }
            className="settings-input"
          />
        </div>
      </div>

      {/* 睡眠监测（原行为选项卡内容，合并至常规） */}
      <div className="brutalist-card" style={{ padding: "24px" }}>
        <h3 style={{ marginBottom: "16px", fontWeight: 800 }}>
          {t.preferenceSection}
        </h3>
        <div className="settings-group">
          <div>
            <div className="settings-label">{t.sleepMonitor}</div>
            <div className="settings-desc">{t.sleepMonitorDesc}</div>
          </div>
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={settings.behavior?.sleepMonitor ?? false}
              onChange={(e) =>
                saveSettings({
                  ...settings,
                  behavior: {
                    ...settings.behavior,
                    sleepMonitor: e.target.checked,
                  },
                })
              }
            />
            <span className="slider"></span>
          </label>
        </div>
      </div>
    </>
  );
};

export default GeneralSettings;

