/*
[INPUT]  ：Electron API, vite.config.js, preload.js
[OUTPUT] ：应用主窗口, 系统托盘, IPC 通信通道
[POS]    ：Electron 主进程入口，负责应用生命周期与窗口管理
*/
const { app, BrowserWindow, ipcMain, Tray, Menu } = require('electron');
const path = require('path');
const tracker = require('./tracker');
const isDev = process.env.NODE_ENV === 'development';

let mainWindow;
let tray;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1000,
        height: 700,
        show: true, // Show window on launch
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            nodeIntegration: false,
            contextIsolation: true,
        },
        frame: false, // Frameless for custom look
        backgroundColor: '#0c0e14',
    });

    const url = isDev
        ? 'http://localhost:3000'
        : `file://${path.join(__dirname, '../dist/index.html')}`;

    mainWindow.loadURL(url);

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
}

function createTray() {
    try {
        const iconPath = path.join(__dirname, '../public/icon.png');
        tray = new Tray(iconPath);
        const contextMenu = Menu.buildFromTemplate([
            { label: '打开 Seedo', click: () => mainWindow.show() },
            { type: 'separator' },
            { label: '退出', click: () => app.quit() }
        ]);
        tray.setToolTip('Seedo - 时间种子');
        tray.setContextMenu(contextMenu);

        tray.on('double-click', () => {
            mainWindow.show();
        });
    } catch (err) {
        console.error('Failed to create tray:', err);
    }
}

app.whenReady().then(() => {
    createWindow();
    createTray();

    // 启动追踪器
    tracker.start();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        // Keep running in tray even if window is closed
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

// Range Stats
ipcMain.handle('get-stats-by-range', (event, range) => {
    const db = require('./db');
    return db.getStatsByRange(range);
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
    try {
        const { filePaths, canceled } = await dialog.showOpenDialog(mainWindow, {
            title: '导入数据',
            filters: [
                { name: 'Excel/CSV 文件', extensions: ['xlsx', 'csv'] }
            ],
            properties: ['openFile']
        });

        if (canceled || !filePaths || filePaths.length === 0) {
            return { success: false, canceled: true };
        }

        const filePath = filePaths[0];
        const isCSV = filePath.endsWith('.csv');

        if (isCSV) {
            // CSV 导入需要先转换为 XLSX 格式处理
            return { success: false, error: 'CSV 导入功能开发中，请使用 XLSX 格式' };
        }

        const result = await db.importData(filePath);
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