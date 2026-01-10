/*
[INPUT]  ：Electron Lifecycle Events, IPC Requests
[OUTPUT] ：Window Management, Data Responses
[POS]    ：Electron 主进程入口
[DECISION]：纯 JS 实现，移除 Rust 依赖和无效模块引用。
*/
const { app, BrowserWindow, ipcMain, Tray, Menu, dialog } = require('electron'); // Added dialog
const path = require('path');
const db = require('./db');
const tracker = require('./tracker');
const memoryMonitor = require('./memory-monitor'); // Name fixed: memory_monitor -> memory-monitor

let mainWindow;
let tray;

// --- Window Management ---
function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1280,
        height: 800,
        frame: false,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js')
        },
        icon: path.join(__dirname, '../public/icon.png')
    });

    if (process.env.NODE_ENV === 'development') {
        mainWindow.loadURL('http://localhost:3000');
    } else {
        mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
    }

    mainWindow.on('maximize', () => mainWindow.webContents.send('window-maximized'));
    mainWindow.on('unmaximize', () => mainWindow.webContents.send('window-restored'));
}

// --- Tray ---
function createTray() {
    try {
        const iconPath = path.join(__dirname, '../public/icon.png');
        tray = new Tray(iconPath);
        const contextMenu = Menu.buildFromTemplate([
            { label: 'Show', click: () => mainWindow.show() },
            { label: 'Quit', click: () => { app.isQuitting = true; app.quit(); } }
        ]);
        tray.setToolTip('Seedo Time Tracker');
        tray.setContextMenu(contextMenu);
        tray.on('click', () => mainWindow.show());
    } catch (e) {
        console.warn("Tray creation failed:", e);
    }
}

// --- Lifecycle ---
app.whenReady().then(() => {
    createWindow();
    createTray();

    tracker.start();
    memoryMonitor.startMonitoring();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        // Keep running
    }
});

app.on('will-quit', () => {
    console.log('App closing...');
    tracker.stop();
    db.flushData();
});

// --- Window Controls ---
ipcMain.handle('minimize-window', () => mainWindow.minimize());
ipcMain.handle('maximize-window', () => {
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
});
ipcMain.handle('close-window', () => mainWindow.hide());

// --- Core Data IPC ---
ipcMain.handle('get-today-stats', () => {
    const data = db.getTodayStats();
    return {
        stats: data.stats,
        categories: data.categories,
        hourly: data.hourly,
        total: db.getTodayTotalDuration() // Ensure this method exists in db.js or compute it
    };
});

ipcMain.handle('set-category', (event, processName, category) => {
    db.setCategory(processName, category);
    return true;
});

// Categories & Settings
ipcMain.handle('get-categories', () => db.getCategories());
ipcMain.handle('save-categories', (e, data) => db.saveCategories(data));
ipcMain.handle('get-offline-tags', () => db.getOfflineTags());
ipcMain.handle('set-offline-tag', (e, proc, tag) => db.setOfflineTag(proc, tag));
ipcMain.handle('save-offline-tags', (e, data) => db.saveOfflineTags(data));

ipcMain.handle('get-settings', () => db.getSettings());
ipcMain.handle('save-settings', (e, settings) => db.saveSettings(settings));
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

// Monitoring
ipcMain.handle('get-memory-usage', () => process.memoryUsage());

ipcMain.handle('get-stats-by-range', (event, range) => db.getStatsByRange(range));
ipcMain.handle('get-stats-by-date', (event, dateStr) => db.getStatsByDate(dateStr));
ipcMain.handle('get-heatmap-data', () => db.getHeatmapStats());

ipcMain.handle('get-app-icon', async (event, appPath) => {
    if (!appPath) return null;
    try {
        const icon = await app.getFileIcon(appPath);
        return icon.toDataURL();
    } catch (e) {
        return null; // Fallback
    }
});

// Export/Import (Optional)
ipcMain.handle('export-data', async (e, format) => {
    const { filePath } = await dialog.showSaveDialog({
        defaultPath: `seedo_data.${format}`,
        filters: [{ name: 'Data File', extensions: [format] }]
    });
    if (filePath) db.exportData(format, filePath);
    return !!filePath;
});