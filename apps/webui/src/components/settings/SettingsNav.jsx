/*
[INPUT]  ：activeTab, setActiveTab, t (翻译字典)
[OUTPUT] ：Settings Tab Navigation UI
[POS]    ：Settings component sub-module
[DECISION]：使用 t 翻译字典实现中英文切换
*/
import React from 'react';
import { Settings as SettingsIcon, Activity, Database, Info, Sparkles } from 'lucide-react';

const SettingsNav = ({ activeTab, setActiveTab, t }) => {
    const tabs = [
        { id: 'general', labelKey: 'tabGeneral', icon: SettingsIcon },
        { id: 'behavior', labelKey: 'tabBehavior', icon: Activity },
        { id: 'data', labelKey: 'tabData', icon: Database },
        { id: 'ai', labelKey: 'tabAI', icon: Sparkles },
        { id: 'about', labelKey: 'tabAbout', icon: Info }
    ];

    return (
        <div className="settings-nav">
            {tabs.map(tab => (
                <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`settings-tab-btn ${activeTab === tab.id ? 'active' : ''}`}
                >
                    <tab.icon size={18} />
                    {t[tab.labelKey] || tab.id}
                </button>
            ))}
        </div>
    );
};

export default SettingsNav;
