/*
[INPUT]  ：settings, saveSettings, handleAutoStartToggle, t (翻译字典)
[OUTPUT] ：General configuration UI
[POS]    ：Settings component sub-module
[DECISION]：使用 t 翻译字典实现中英文切换
*/
import React from 'react';

const GeneralSettings = ({ settings, saveSettings, handleAutoStartToggle, t }) => {
    return (
        <>
            {/* Auto Start */}
            <div className="brutalist-card" style={{ padding: '24px' }}>
                <h3 style={{ marginBottom: '16px', fontWeight: 800 }}>{t.basicSection}</h3>
                <div className="settings-group">
                    <div>
                        <div className="settings-label">{t.autoStart}</div>
                        <div className="settings-desc">
                            {t.autoStartDesc}
                        </div>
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
                <div style={{ marginBottom: '16px' }}>
                    <label className="settings-label">{t.startPage}</label>
                    <select
                        value={settings.general.startPage}
                        onChange={(e) => saveSettings({ ...settings, general: { ...settings.general, startPage: e.target.value } })}
                        className="settings-input"
                    >
                        <option value="dashboard">{t.dashboard}</option>
                        <option value="stats">{t.statistics}</option>
                    </select>
                </div>
            </div>

            {/* Overview Settings */}
            <div className="brutalist-card" style={{ padding: '24px' }}>
                <h3 style={{ marginBottom: '16px', fontWeight: 800 }}>{t.overviewPage}</h3>
                <div style={{ marginBottom: '16px' }}>
                    <label className="settings-label">{t.topDisplayCount}</label>
                    <input
                        type="number"
                        min="1"
                        max="5"
                        value={settings.general.topDisplayCount}
                        onChange={(e) => saveSettings({ ...settings, general: { ...settings.general, topDisplayCount: parseInt(e.target.value) } })}
                        className="settings-input"
                    />
                </div>
                <div>
                    <label className="settings-label">{t.moreDisplayCount}</label>
                    <input
                        type="number"
                        min="5"
                        max="20"
                        value={settings.general.moreDisplayCount}
                        onChange={(e) => saveSettings({ ...settings, general: { ...settings.general, moreDisplayCount: parseInt(e.target.value) } })}
                        className="settings-input"
                    />
                </div>
            </div>
        </>
    );
};

export default GeneralSettings;
