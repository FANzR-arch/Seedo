/*
[INPUT]  ：activeTab, setActiveTab
[OUTPUT] ：Settings Tab Navigation UI
[POS]    ：Settings component sub-module
[DECISION]：Extracted to separate component for cleaner main Settings file
*/
import React from 'react';
import { Settings as SettingsIcon, Activity, Database, Info } from 'lucide-react';

const SettingsNav = ({ activeTab, setActiveTab }) => {
    const tabs = [
        { id: 'general', label: '常规', icon: SettingsIcon },
        { id: 'behavior', label: '行为', icon: Activity },
        { id: 'data', label: '数据', icon: Database },
        { id: 'about', label: '关于', icon: Info }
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
                    {tab.label}
                </button>
            ))}
        </div>
    );
};

export default SettingsNav;
