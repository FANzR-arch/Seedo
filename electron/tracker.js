/*
[INPUT]  ：Windows API (via PowerShell)
[OUTPUT] ：Clean Activity Data
[POS]    ：核心监控引擎，负责定时轮询与数据清洗
*/
const { execSync } = require('child_process');
const path = require('path');
const db = require('./db');

class Tracker {
    constructor() {
        this.interval = null;
        this.currentActivity = null;
        this.scriptPath = path.join(__dirname, 'get_active_window.ps1');
    }

    async start() {
        console.log('✓ Tracker started');
        this.interval = setInterval(() => {
            try {
                const output = execSync(`powershell -ExecutionPolicy Bypass -File "${this.scriptPath}"`, {
                    encoding: 'utf-8',
                    windowsHide: true,
                    timeout: 3000
                });

                if (!output || output.trim() === '') return;

                const result = JSON.parse(output);
                const now = new Date().toISOString();

                if (result && result.ProcessName) {
                    const processName = result.ProcessName;
                    const title = result.Title || '无标题';

                    // 检查活动是否发生了变化
                    if (!this.currentActivity ||
                        this.currentActivity.processName !== processName ||
                        this.currentActivity.title !== title) {

                        // 1. 如果有旧活动,先结算
                        if (this.currentActivity) {
                            this.finishCurrentActivity(now);
                        }

                        // 2. 开启新活动
                        this.currentActivity = {
                            processName,
                            title,
                            startTime: now,
                            lastCheck: now
                        };
                        console.log('[FOCUS]', processName);
                    } else {
                        // 3. 活动没变,更新最后活跃时间
                        this.currentActivity.lastCheck = now;
                    }
                }
            } catch (err) {
                // 静默处理单次采集失败
            }
        }, 5000);
    }

    finishCurrentActivity(endTime) {
        if (!this.currentActivity) return;

        const start = new Date(this.currentActivity.startTime);
        const end = new Date(endTime);
        const duration = Math.round((end - start) / 1000);

        if (duration >= 5) {
            db.logActivity({
                ...this.currentActivity,
                endTime,
                duration
            });
            console.log(`[LOGGED] ${this.currentActivity.processName} for ${duration}s`);
        }
        this.currentActivity = null;
    }

    stop() {
        if (this.interval) clearInterval(this.interval);
        if (this.currentActivity) {
            this.finishCurrentActivity(new Date().toISOString());
        }
    }
}

module.exports = new Tracker();
