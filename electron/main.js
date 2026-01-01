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
        show: false, // Start hidden for Ghost Mode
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
    return {
        stats: db.getTodayStats(),
        total: db.getTodayTotalDuration()
    };
});
