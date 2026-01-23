/*
[INPUT]  ：settings, saveSettings, t (翻译字典)
[OUTPUT] ：Behavior configuration UI
[POS]    ：Settings component sub-module
[DECISION]：使用 t 翻译字典实现中英文切换
*/
import React from 'react';

const BehaviorSettings = ({ settings, saveSettings, t }) => {
    return (
        <div className="brutalist-card" style={{ padding: '24px' }}>
            <h3 style={{ marginBottom: '16px', fontWeight: 800 }}>{t.preferenceSection}</h3>
            <div className="settings-group">
                <div>
                    <div className="settings-label">{t.sleepMonitor}</div>
                    <div className="settings-desc">
                        {t.sleepMonitorDesc}
                    </div>
                </div>
                <label className="toggle-switch">
                    <input
                        type="checkbox"
                        checked={settings.behavior.sleepMonitor}
                        onChange={(e) => saveSettings({ ...settings, behavior: { ...settings.behavior, sleepMonitor: e.target.checked } })}
                    />
                    <span className="slider"></span>
                </label>
            </div>
        </div>
    );
};

export default BehaviorSettings;
