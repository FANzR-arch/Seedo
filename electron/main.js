/*
[INPUT]  ：Electron API, vite.config.js, preload.js, settings.js
[OUTPUT] ：应用主窗口, 系统托盘, 跨进程 IPC 通道
[POS]    ：Electron 主进程入口，整体生命周期管理者
[DECISION]：采用 Frameless 透明窗口配合自定义 TitleBar 实现 Neubrutalism 强冲击视觉；使用 settings.js 独立处理配置逻辑以解耦业务数据。
*/
const { app, BrowserWindow, ipcMain, Tray, Menu } = require('electron');
const path = require('path');
const sidecar = require('./sidecar'); // [NEW] Sidecar Manager
// const tracker = require('./tracker'); // [DEPRECATED]
const memoryMonitor = require('./memory-monitor');
const returnPopup = require('./return-popup');
const isDev = process.env.NODE_ENV === 'development';

let mainWindow;

// Listen to Sidecar
sidecar.onMessage = (msg) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
        // Forward to frontend
        // If msg.result is the stats array
        mainWindow.webContents.send('data-update', {
            stats: msg.result,
            // Mock other fields expected by frontend
            categories: {},
            hourly: new Array(24).fill(0),
            total: msg.result.reduce((acc, cur) => acc + cur.duration, 0)
        });
    }
};
let tray;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1000,
        height: 700,
        minWidth: 1250,
        minHeight: 850,
        show: true, // Show window on launch
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            // 启用 webview 标签
            webviewTag: true
        },
        frame: false, // Frameless for custom look
        backgroundColor: '#0c0e14',
    });

    const url = isDev
        ? 'http://localhost:3000'
        : `file://${path.join(__dirname, '../dist/index.html')}`;

    mainWindow.loadURL(url).catch(err => {
        console.error('Failed to load URL:', err);
        if (isDev) {
            console.error('Make sure Vite dev server is running on port 3000');
        } else {
            console.error('Make sure the app is built. Run: npm run build');
        }
    });

    // 开发模式下打开开发者工具
    if (isDev) {
        mainWindow.webContents.openDevTools();
    }

    // 监听页面加载失败
    mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription, validatedURL) => {
        console.error('Page failed to load:', errorCode, errorDescription, validatedURL);
        if (isDev && errorCode === -106) {
            console.error('Connection refused. Is Vite dev server running?');
        }
    });

    // Focus Refresh (v4.1)
    mainWindow.on('focus', () => {
        // Send async request to Rust
        // We'll broadcast the result to renderer when it arrives
        sidecar.send('get_today_stats');
    });

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

function createTray() {
    try {
        const iconPath = path.join(__dirname, '../public/icon.png');
        tray = new Tray(iconPath);
        const showApp = () => {
            if (mainWindow) {
                if (mainWindow.isMinimized()) mainWindow.restore();
                mainWindow.show();
                mainWindow.focus();
            } else {
                createWindow();
            }
        };

        const contextMenu = Menu.buildFromTemplate([
            { label: '打开 Seedo', click: showApp },
            { type: 'separator' },
            {
                label: '退出', click: () => {
                    app.isQuitting = true;
                    app.quit();
                }
            }
        ]);
        tray.setToolTip('Seedo - 时间种子');
        tray.setContextMenu(contextMenu);

        tray.on('double-click', showApp);
    } catch (err) {
        console.error('Failed to create tray:', err);
    }
}

app.whenReady().then(() => {
    createWindow();
    createTray();

    // 启动追踪器 (Sidecar)
    // tracker.start();
    sidecar.start();

    // 启动内存监控
    memoryMonitor.startMonitoring();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

// Clean Exit
app.on('will-quit', () => {
    console.log('App closing, flushing data...');
    sidecar.stop();
    // tracker.stop();
    require('./db').flushData();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        // Keep running in tray even if window is closed
        // Unless explicit quit
    }
});

// IPC 通信通道
ipcMain.handle('get-today-stats', () => {
    const db = require('./db');
    // db.getTodayStats() 现在返回 { stats: [], categories: {} }
    // 我们需要把这个结构原样传给前端
    const data = db.getTodayStats();
    return {
        stats: data.stats,
        categories: data.categories,
        hourly: data.hourly,
        total: db.getTodayTotalDuration()
    };
});

ipcMain.handle('set-category', (event, processName, category) => {
    const db = require('./db');
    db.setCategory(processName, category);
    return true;
});

// Custom Categories & Tags
ipcMain.handle('get-categories', () => require('./db').getCategories());
ipcMain.handle('save-categories', (e, data) => require('./db').saveCategories(data));
ipcMain.handle('get-offline-tags', () => require('./db').getOfflineTags());
ipcMain.handle('save-offline-tags', (e, data) => require('./db').saveOfflineTags(data));

// Settings Management
ipcMain.handle('get-settings', () => require('./settings').getSettings());
ipcMain.handle('save-settings', (e, settings) => require('./settings').saveSettings(settings));
ipcMain.handle('set-auto-start', async (e, enable) => {
    try {
        app.setLoginItemSettings({
            openAtLogin: enable,
            path: process.execPath
        });
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
});

// Range Stats
ipcMain.handle('get-stats-by-range', (event, range) => {
    const db = require('./db');
    return db.getStatsByRange(range);
});

// Date Stats
ipcMain.handle('get-stats-by-date', (event, dateStr) => {
    const db = require('./db');
    return db.getStatsByDate(dateStr);
});

// Heatmap Stats
ipcMain.handle('get-heatmap-data', () => {
    const db = require('./db');
    return db.getHeatmapStats();
});

// Get App Icon
ipcMain.handle('get-app-icon', async (event, appPath) => {
    if (!appPath) return null;
    try {
        const icon = await app.getFileIcon(appPath);
        return icon.toDataURL(); // Base64
    } catch (e) {
        return null; // Fallback
    }
});

// Window Controls
ipcMain.on('window-minimize', () => BrowserWindow.getFocusedWindow()?.minimize());
ipcMain.on('window-maximize', () => {
    const win = BrowserWindow.getFocusedWindow();
    if (win) win.isMaximized() ? win.unmaximize() : win.maximize();
});
ipcMain.on('window-close', () => BrowserWindow.getFocusedWindow()?.hide()); // Minimize to tray instead of verify quit

// Export/Import Data
const { dialog } = require('electron');

ipcMain.handle('export-data', async (event, format = 'xlsx') => {
    const db = require('./db');
    try {
        const { filePath, canceled } = await dialog.showSaveDialog(mainWindow, {
            title: '导出数据',
            defaultPath: `Seedo_数据_${new Date().toISOString().split('T')[0]}.${format}`,
            filters: [
                { name: format === 'xlsx' ? 'Excel 文件' : 'CSV 文件', extensions: [format] }
            ]
        });

        if (canceled) return { success: false, canceled: true };

        const result = await db.exportData(format, filePath);
        return result;
    } catch (err) {
        console.error('Export error:', err);
        return { success: false, error: err.message };
    }
});

ipcMain.handle('import-data', async () => {
    const db = require('./db');
    const importer = require('./importer');
    try {
        const { filePaths, canceled } = await dialog.showOpenDialog(mainWindow, {
            title: '导入数据 (Import Data)',
            filters: [
                { name: 'Data Files', extensions: ['xlsx', 'csv'] }
            ],
            properties: ['openFile']
        });

        if (canceled || !filePaths || filePaths.length === 0) {
            return { success: false, canceled: true };
        }

        const filePath = filePaths[0];

        // 1. Parse File
        const activities = await importer.parseFile(filePath);
        if (activities.length === 0) {
            return { success: false, message: 'No valid data found in file.' };
        }

        // 2. Merge into Database
        const result = await db.mergeActivities(activities);
        return result;

    } catch (err) {
        console.error('Import error:', err);
        return { success: false, error: err.message };
    }
});

ipcMain.handle('create-backup', async () => {
    const db = require('./db');
    return db.createBackup();
});

// Log Offline Activity (from return popup)
ipcMain.handle('log-offline-activity', (event, tag, duration) => {
    const db = require('./db');
    const now = new Date();
    const startTime = new Date(now.getTime() - duration * 1000);

    db.addActivity({
        processName: `Offline: ${tag}`,
        title: `离线活动: ${tag}`,
        startTime: startTime.toISOString(),
        endTime: now.toISOString(),
        duration: duration,
        category: 'Unclassified',
        path: ''
    });

    return { success: true };
});