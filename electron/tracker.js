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
        this.idleScriptPath = path.join(__dirname, 'get_idle_time.ps1');
    }

    async start() {
        console.log('✓ Tracker started');
        this.interval = setInterval(() => {
            try {
                // 1. Check Idle Time First
                let isIdle = false;
                try {
                    const idleSeconds = execSync(`powershell -ExecutionPolicy Bypass -File "${this.idleScriptPath}"`, {
                        encoding: 'utf-8',
                        windowsHide: true,
                        timeout: 1000
                    });
                    // 如果空闲超过 180秒 (3分钟)，则判定为 Idle
                    if (parseInt(idleSeconds.trim()) > 180) {
                        isIdle = true;
                    }
                } catch (e) {
                    // Ignore idle check failure
                }

                if (isIdle) {
                    if (this.currentActivity) {
                        console.log('[IDLE DETECTED] Pausing tracking...');
                        this.finishCurrentActivity(new Date().toISOString());
                    }
                    return; // Skip window tracking
                }

                // 2. Normal Window Tracking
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
                    const procPath = result.Path || '';

                    // Trigger non-blocking icon check
                    this.checkIcon(processName, procPath);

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
                            path: procPath, // Capture path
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

    checkIcon(processName, processPath) {
        if (!processName || !processPath) return;
        if (!processPath.toLowerCase().endsWith('.exe')) return;

        // Ensure cache directory exists
        const fs = require('fs');
        const CACHE_DIR = path.join(__dirname, '../public/icons/cache');
        if (!fs.existsSync(CACHE_DIR)) {
            fs.mkdirSync(CACHE_DIR, { recursive: true });
        }

        const iconPath = path.join(CACHE_DIR, `${processName}.png`);

        // If not cached, extract it
        if (!fs.existsSync(iconPath)) {
            const { spawn } = require('child_process');
            const iconScript = path.join(__dirname, 'get_icon.ps1');

            console.log(`[ICON] Extracting for ${processName}...`);
            spawn('powershell', [
                '-ExecutionPolicy', 'Bypass',
                '-File', iconScript,
                '-ProcessPath', processPath,
                '-OutputPath', iconPath
            ], {
                detached: true,
                stdio: 'ignore',
                windowsHide: true
            }).unref();
        }
    }

    stop() {
        if (this.interval) clearInterval(this.interval);
        if (this.currentActivity) {
            this.finishCurrentActivity(new Date().toISOString());
        }
    }
}

module.exports = new Tracker();
