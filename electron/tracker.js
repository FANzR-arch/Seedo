/*
[INPUT]  ：Windows API (via PowerShell)
[OUTPUT] ：Clean Activity Data
[POS]    ：核心监控引擎，负责定时轮询与数据清洗
*/
const { execSync, spawn } = require('child_process');
const path = require('path');
const db = require('./db');
const { BrowserWindow } = require('electron');

class Tracker {
    constructor() {
        this.interval = null;
        this.currentActivity = null;
        this.scriptPath = path.join(__dirname, 'get_active_window.ps1');
        this.idleScriptPath = path.join(__dirname, 'get_idle_time.ps1');
        this.browserUrlScriptPath = path.join(__dirname, 'get_browser_url.ps1');
        this.windowIdScriptPath = path.join(__dirname, 'get_window_id.ps1');
        this.lastIdleSeconds = 0;
        this.idleStartTime = null;
        this.returnPopupWindow = null;
        this.browserWindowHandles = new Map(); // 缓存浏览器窗口句柄，避免频繁查询
        this.lastWindowId = null; // 缓存上次窗口ID，用于快速检测窗口切换
        this.lastFullCheck = 0; // 上次完整检测的时间戳
        this.FULL_CHECK_INTERVAL = 30000; // 30秒执行一次完整检测（即使窗口没变）
    }

    async start() {
        console.log('✓ Tracker started (Event-driven mode)');
        this.interval = setInterval(() => {
            try {
                const now = Date.now();
                const shouldDoFullCheck = (now - this.lastFullCheck) >= this.FULL_CHECK_INTERVAL;

                // 1. 快速检测窗口是否切换（轻量级检测）
                let windowChanged = false;
                try {
                    const windowIdOutput = execSync(`powershell -ExecutionPolicy Bypass -File "${this.windowIdScriptPath}"`, {
                        encoding: 'utf-8',
                        windowsHide: true,
                        timeout: 500
                    });
                    const currentWindowId = windowIdOutput.trim();
                    
                    if (currentWindowId && currentWindowId !== this.lastWindowId) {
                        windowChanged = true;
                        this.lastWindowId = currentWindowId;
                    }
                } catch (e) {
                    // 如果快速检测失败，执行完整检测
                    windowChanged = true;
                }

                // 2. 如果窗口没变且不需要完整检测，只更新时间戳
                if (!windowChanged && !shouldDoFullCheck && this.currentActivity) {
                    this.currentActivity.lastCheck = new Date().toISOString();
                    return; // 跳过后续检测，节省资源
                }

                // 3. 检查空闲时间（仅在窗口变化或需要完整检测时）
                let isIdle = false;
                let idleSeconds = 0;
                try {
                    const idleOutput = execSync(`powershell -ExecutionPolicy Bypass -File "${this.idleScriptPath}"`, {
                        encoding: 'utf-8',
                        windowsHide: true,
                        timeout: 1000
                    });
                    idleSeconds = parseInt(idleOutput.trim()) || 0;
                    
                    if (idleSeconds > 180) {
                        isIdle = true;
                        if (!this.idleStartTime) {
                            this.idleStartTime = new Date();
                        }
                    } else {
                        if (this.lastIdleSeconds > 300 && idleSeconds < 5 && this.idleStartTime) {
                            const idleDuration = Math.round((new Date() - this.idleStartTime) / 1000);
                            if (idleDuration > 300) {
                                this.showReturnPopup(idleDuration);
                            }
                        }
                        this.idleStartTime = null;
                    }
                    this.lastIdleSeconds = idleSeconds;
                } catch (e) {
                    // Ignore idle check failure
                }

                if (isIdle) {
                    if (this.currentActivity) {
                        console.log('[IDLE DETECTED] Pausing tracking...');
                        this.finishCurrentActivity(new Date().toISOString());
                    }
                    this.lastWindowId = null; // 重置窗口ID缓存
                    return;
                }

                // 4. 执行完整窗口检测（仅在窗口变化或需要定期检查时）
                if (windowChanged || shouldDoFullCheck) {
                    this.lastFullCheck = now;
                    this.performFullWindowCheck();
                }
            } catch (err) {
                // 静默处理单次采集失败
            }
        }, 2000); // 缩短检测间隔到2秒，但大部分情况下只做轻量级检测
    }

    performFullWindowCheck() {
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
                let title = result.Title || '无标题';
                const procPath = result.Path || '';

                // 网站追踪：如果是浏览器，尝试获取当前 URL/域名
                if (processName === 'chrome' || processName === 'msedge' || processName === 'firefox') {
                    this.getBrowserUrl(processName, (url) => {
                        if (url && url.trim()) {
                            if (this.currentActivity && this.currentActivity.processName === processName) {
                                this.currentActivity.title = url;
                            }
                        }
                    });
                }

                // Trigger non-blocking icon check
                this.checkIcon(processName, procPath);

                // 检查活动是否发生了变化
                if (!this.currentActivity ||
                    this.currentActivity.processName !== processName ||
                    this.currentActivity.title !== title) {

                    // 如果有旧活动,先结算
                    if (this.currentActivity) {
                        this.finishCurrentActivity(now);
                    }

                    // 开启新活动
                    this.currentActivity = {
                        processName,
                        title,
                        path: procPath,
                        startTime: now,
                        lastCheck: now
                    };
                    console.log('[FOCUS]', processName, title);
                } else {
                    // 活动没变,更新最后活跃时间
                    this.currentActivity.lastCheck = now;
                }
            }
        } catch (err) {
            // 静默处理失败
        }
    }

    finishCurrentActivity(endTime) {
        if (!this.currentActivity) return;

        const start = new Date(this.currentActivity.startTime);
        const end = new Date(endTime);
        const duration = Math.round((end - start) / 1000);

        if (duration >= 5) {
            db.addActivity({
                ...this.currentActivity,
                endTime,
                duration
            });
            console.log(`[LOGGED] ${this.currentActivity.processName} for ${duration}s`);
        }
        this.currentActivity = null;
    }

    // 获取浏览器 URL（异步，不阻塞主流程）
    getBrowserUrl(processName, callback) {
        // 性能熔断：如果该进程在 1 分钟内查询过，跳过
        const cacheKey = `browser_${processName}`;
        const lastQuery = this.browserWindowHandles.get(cacheKey);
        if (lastQuery && (Date.now() - lastQuery) < 60000) {
            return;
        }
        this.browserWindowHandles.set(cacheKey, Date.now());

        // 异步查询 URL
        try {
            const startTime = Date.now();
            const ps = spawn('powershell', [
                '-ExecutionPolicy', 'Bypass',
                '-File', this.browserUrlScriptPath,
                '-ProcessName', processName
            ], {
                detached: true,
                stdio: ['ignore', 'pipe', 'ignore'],
                windowsHide: true
            });
            
            let output = '';
            ps.stdout.on('data', (data) => {
                output += data.toString();
            });
            
            ps.on('close', () => {
                const elapsed = Date.now() - startTime;
                if (elapsed > 500) {
                    // 性能熔断：如果耗时超过 500ms，标记该进程 1 分钟内不再查询
                    this.browserWindowHandles.set(cacheKey, Date.now());
                }
                const url = output.trim();
                if (url && callback) callback(url);
            });
        } catch (e) {
            // 静默处理失败
        }
    }

    // 显示回归弹窗
    showReturnPopup(idleDuration) {
        if (this.returnPopupWindow) return; // 避免重复弹窗

        const { BrowserWindow } = require('electron');
        const idleMinutes = Math.floor(idleDuration / 60);
        
        this.returnPopupWindow = new BrowserWindow({
            width: 320,
            height: 200,
            frame: false,
            transparent: true,
            alwaysOnTop: true,
            skipTaskbar: true,
            resizable: false,
            webPreferences: {
                nodeIntegration: true,
                contextIsolation: false
            }
        });

        // 计算位置（右下角）
        const { screen } = require('electron');
        const primaryDisplay = screen.getPrimaryDisplay();
        const { width, height } = primaryDisplay.workAreaSize;
        this.returnPopupWindow.setPosition(width - 340, height - 220);

        // 设置 IPC 通信
        const { ipcMain } = require('electron');
        const popupHandler = (event, tag) => {
            const db = require('./db');
            const now = new Date();
            const startTime = new Date(now.getTime() - idleDuration * 1000);
            
            db.addActivity({
                processName: `Offline: ${tag}`,
                title: `离线活动: ${tag}`,
                startTime: startTime.toISOString(),
                endTime: now.toISOString(),
                duration: idleDuration,
                category: 'Unclassified',
                path: ''
            });
            
            if (this.returnPopupWindow && !this.returnPopupWindow.isDestroyed()) {
                this.returnPopupWindow.close();
            }
        };
        
        ipcMain.once('popup-log-activity', popupHandler);
        
        // 加载弹窗 HTML
        const popupHTML = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        body {
            margin: 0;
            padding: 16px;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
            background: rgba(15, 23, 42, 0.95);
            border-radius: 12px;
            color: white;
            backdrop-filter: blur(10px);
        }
        .title {
            font-size: 14px;
            font-weight: 600;
            margin-bottom: 12px;
            opacity: 0.9;
        }
        .buttons {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .btn {
            padding: 10px 16px;
            border: none;
            border-radius: 8px;
            background: rgba(255, 255, 255, 0.1);
            color: white;
            cursor: pointer;
            font-size: 13px;
            transition: all 0.2s;
        }
        .btn:hover {
            background: rgba(255, 255, 255, 0.2);
        }
        .countdown {
            font-size: 11px;
            opacity: 0.6;
            margin-top: 8px;
            text-align: center;
        }
    </style>
</head>
<body>
    <div class="title">离座 ${idleMinutes} 分钟，刚才在做什么？</div>
    <div class="buttons">
        <button class="btn" data-tag="健身">💪 健身</button>
        <button class="btn" data-tag="手机">📱 手机</button>
        <button class="btn" data-tag="社交">👥 社交</button>
        <button class="btn" data-tag="灵感">💡 灵感</button>
    </div>
    <div class="countdown" id="countdown">15 秒后自动关闭</div>
    <script>
        let countdown = 15;
        const countdownEl = document.getElementById('countdown');
        const timer = setInterval(() => {
            countdown--;
            countdownEl.textContent = countdown + ' 秒后自动关闭';
            if (countdown <= 0) {
                clearInterval(timer);
                window.close();
            }
        }, 1000);

        const { ipcRenderer } = require('electron');
        document.querySelectorAll('.btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const tag = btn.dataset.tag;
                ipcRenderer.send('popup-log-activity', tag);
                clearInterval(timer);
                window.close();
            });
        });
    </script>
</body>
</html>
        `;

        this.returnPopupWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(popupHTML)}`);
        
        // 15 秒后自动关闭
        setTimeout(() => {
            if (this.returnPopupWindow && !this.returnPopupWindow.isDestroyed()) {
                this.returnPopupWindow.close();
                this.returnPopupWindow = null;
            }
        }, 15000);

        this.returnPopupWindow.on('closed', () => {
            // 清理 IPC 监听器
            ipcMain.removeListener('popup-log-activity', popupHandler);
            this.returnPopupWindow = null;
        });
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
