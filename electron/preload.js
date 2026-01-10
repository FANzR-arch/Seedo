/*
[INPUT]  ：IPC Main Channels
[OUTPUT] ：Electron API exposed to Renderer
[POS]    ：安全通信桥梁 (Context Bridge)
*/
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    getTodayStats: () => ipcRenderer.invoke('get-today-stats'),
    setCategory: (process, category) => ipcRenderer.invoke('set-category', process, category),
    getStatsByRange: (range) => ipcRenderer.invoke('get-stats-by-range', range),
    getStatsByDate: (dateStr) => ipcRenderer.invoke('get-stats-by-date', dateStr),
    getAppIcon: (path) => ipcRenderer.invoke('get-app-icon', path),

    // Custom Categories & Offline Tags
    getCategories: () => ipcRenderer.invoke('get-categories'),
    saveCategories: (data) => ipcRenderer.invoke('save-categories', data),
    getOfflineTags: () => ipcRenderer.invoke('get-offline-tags'),
    saveOfflineTags: (data) => ipcRenderer.invoke('save-offline-tags', data),
    getHeatmapData: () => ipcRenderer.invoke('get-heatmap-data'),

    // Settings Management
    getSettings: () => ipcRenderer.invoke('get-settings'),
    saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
    setAutoStart: (enable) => ipcRenderer.invoke('set-auto-start', enable),

    // Data Management
    exportData: (format) => ipcRenderer.invoke('export-data', format),
    importData: () => ipcRenderer.invoke('import-data'),
    createBackup: () => ipcRenderer.invoke('create-backup'),
    logOfflineActivity: (tag, duration) => ipcRenderer.invoke('log-offline-activity', tag, duration),

    // Window Controls
    minimize: () => ipcRenderer.send('window-minimize'),
    maximize: () => ipcRenderer.send('window-maximize'),
    close: () => ipcRenderer.send('window-close'),

    // Return Popup
    popupSelectTag: (tag, idleData) => ipcRenderer.send('popup-select-tag', tag, idleData),
    popupSkip: () => ipcRenderer.send('popup-skip'),
    popupClose: () => ipcRenderer.send('popup-close'),
    onIdleData: (callback) => ipcRenderer.on('idle-data', (event, data) => callback(data)),
    onDataUpdate: (callback) => {
        const handler = (event, data) => callback(data);
        ipcRenderer.on('data-update', handler);
        return () => ipcRenderer.removeListener('data-update', handler);
    },
});
