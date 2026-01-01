/*
[INPUT]  ：IPC Main Channels
[OUTPUT] ：Electron API exposed to Renderer
[POS]    ：安全通信桥梁 (Context Bridge)
*/
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    getTodayStats: () => ipcRenderer.invoke('get-today-stats'),
});
