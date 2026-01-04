/*
[INPUT]  ：settings, saveSettings
[OUTPUT] ：General configuration UI
[POS]    ：Settings component sub-module
*/
import React from 'react';

const GeneralSettings = ({ settings, saveSettings, handleAutoStartToggle }) => {
    return (
        <>
            {/* Auto Start */}
            <div className="brutalist-card" style={{ padding: '24px' }}>
                <h3 style={{ marginBottom: '16px', fontWeight: 800 }}>基础</h3>
                <div className="settings-group">
                    <div>
                        <div className="settings-label">开机自启动</div>
                        <div className="settings-desc">
                            在电脑启动时自动运行 Seedo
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
                    <label className="settings-label">启动页</label>
                    <select
                        value={settings.general.startPage}
                        onChange={(e) => saveSettings({ ...settings, general: { ...settings.general, startPage: e.target.value } })}
                        className="settings-input"
                    >
                        <option value="dashboard">概览</option>
                        <option value="stats">统计</option>
                    </select>
                </div>
            </div>

            {/* Overview Settings */}
            <div className="brutalist-card" style={{ padding: '24px' }}>
                <h3 style={{ marginBottom: '16px', fontWeight: 800 }}>概览页</h3>
                <div style={{ marginBottom: '16px' }}>
                    <label className="settings-label">最长专注显示条数</label>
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
                    <label className="settings-label">活动清单显示条数</label>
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
