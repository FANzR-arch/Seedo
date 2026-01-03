/*
[INPUT]  ：IPC调用或内部管理函数调用
[OUTPUT] ：持久化的设置对象 (settings.json)
[POS]    ：Settings管理层，介于main.js和数据文件之间
[DECISION]：采用独立的settings.json存储，避免与db.json混淆
*/

const fs = require('fs');
const path = require('path');

class SettingsManager {
    constructor() {
        // 使用../data相对路径（相对于electron目录）
        this.settingsPath = path.join(__dirname, '../data/settings.json');
        this.defaultSettings = {
            general: {
                autoStart: false,
                startPage: 'dashboard', // 'dashboard' | 'stats'
                showMainWindow: true,
                theme: 'light', // 'light' | 'dark'
                themeColor: '#3b82f6', // Primary accent color
                keepWindowSize: false,
                topDisplayCount: 5,
                moreDisplayCount: 12
            },
            behavior: {
                sleepMonitor: true,
                sleepThreshold: 300, // 秒，5分钟无操作视为离开
                ignoreApps: [], // 正则表达式字符串数组
                ignoreUrls: [], // 正则表达式字符串数组
                whitelistMode: false, // 是否启用白名单模式
                whitelist: [] // 白名单应用
            },
            data: {
                // offlineTags已移至此处管理
                offlineTags: ['午休', '健身', '通勤', '会议']
            }
        };
        this.init();
    }

    init() {
        if (!fs.existsSync(this.settingsPath)) {
            fs.writeFileSync(
                this.settingsPath,
                JSON.stringify(this.defaultSettings, null, 2)
            );
        }
    }

    getSettings() {
        try {
            const data = fs.readFileSync(this.settingsPath, 'utf8');
            return JSON.parse(data);
        } catch (e) {
            console.error('Settings read error:', e);
            return this.defaultSettings;
        }
    }

    saveSettings(settings) {
        try {
            fs.writeFileSync(this.settingsPath, JSON.stringify(settings, null, 2));
            return true;
        } catch (e) {
            console.error('Settings write error:', e);
            return false;
        }
    }

    // 获取单个设置项
    get(category, key) {
        const settings = this.getSettings();
        return settings[category] ? settings[category][key] : undefined;
    }

    // 更新单个设置项
    set(category, key, value) {
        const settings = this.getSettings();
        if (!settings[category]) settings[category] = {};
        settings[category][key] = value;
        return this.saveSettings(settings);
    }

    // 重置为默认设置
    reset() {
        return this.saveSettings(this.defaultSettings);
    }
}

module.exports = new SettingsManager();
