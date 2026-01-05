/*
[INPUT]  ：Electron BrowserWindow, screen module
[OUTPUT] ：Popup window for offline activity selection
[POS]    ：Manages the return popup lifecycle
[DECISION]：Separate window for popup to avoid blocking main app; transparent frameless design for Neubrutalism aesthetic
*/
const { BrowserWindow, screen, ipcMain } = require('electron');
const path = require('path');

let popupWindow = null;
let autoCloseTimer = null;

function createPopupWindow(idleStartTime, idleDuration) {
    if (popupWindow) {
        popupWindow.focus();
        return;
    }

    const { width, height } = screen.getPrimaryDisplay().workAreaSize;

    popupWindow = new BrowserWindow({
        width: 320,
        height: 280,
        x: width - 340,
        y: height - 300,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: false,
        show: false,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });

    // Load popup HTML
    const isDev = process.env.NODE_ENV === 'development';
    if (isDev) {
        popupWindow.loadURL('http://localhost:3000/return-popup.html');
    } else {
        popupWindow.loadFile(path.join(__dirname, '../dist/return-popup.html'));
    }

    popupWindow.once('ready-to-show', () => {
        popupWindow.show();
        // Send idle data to popup
        popupWindow.webContents.send('idle-data', {
            startTime: idleStartTime,
            duration: idleDuration
        });

        // Start 15s auto-close timer
        startAutoCloseTimer();
    });

    popupWindow.on('closed', () => {
        popupWindow = null;
        clearAutoCloseTimer();
    });
}

function startAutoCloseTimer() {
    clearAutoCloseTimer();
    autoCloseTimer = setTimeout(() => {
        closePopup();
    }, 15000);
}

function clearAutoCloseTimer() {
    if (autoCloseTimer) {
        clearTimeout(autoCloseTimer);
        autoCloseTimer = null;
    }
}

function closePopup() {
    if (popupWindow) {
        popupWindow.close();
        popupWindow = null;
    }
    clearAutoCloseTimer();
}

// IPC Handlers
ipcMain.on('popup-select-tag', (event, tag, idleData) => {
    const db = require('./db');

    // Record offline activity
    db.addActivity({
        processName: `Offline: ${tag}`,
        title: tag,
        startTime: idleData.startTime,
        endTime: new Date().toISOString(),
        duration: idleData.duration,
        category: 'Life'
    });

    console.log(`[POPUP] Recorded: ${tag} (${Math.round(idleData.duration / 60)}min)`);
    closePopup();
});

ipcMain.on('popup-skip', () => {
    console.log('[POPUP] Skipped');
    closePopup();
});

ipcMain.on('popup-close', () => {
    closePopup();
});

module.exports = {
    showReturnPopup: createPopupWindow,
    closePopup
};
