const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
    getTodayStats: () => ipcRenderer.invoke('get-today-stats'),
});
