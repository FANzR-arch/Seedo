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
    getAppIcon: (path) => ipcRenderer.invoke('get-app-icon', path),
    minimize: () => ipcRenderer.send('window-minimize'),
    maximize: () => ipcRenderer.send('window-maximize'),
    close: () => ipcRenderer.send('window-close'),
});
