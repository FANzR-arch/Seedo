/*
[INPUT]  ：settings, saveSettings
[OUTPUT] ：Behavior configuration UI
[POS]    ：Settings component sub-module
*/
import React from 'react';

const BehaviorSettings = ({ settings, saveSettings }) => {
    return (
        <div className="brutalist-card" style={{ padding: '24px' }}>
            <h3 style={{ marginBottom: '16px', fontWeight: 800 }}>偏好</h3>
            <div className="settings-group">
                <div>
                    <div className="settings-label">睡眠监测</div>
                    <div className="settings-desc">
                        离开电脑时自动停止统计，重启后软件生效。（一般情况不建议关闭）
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
