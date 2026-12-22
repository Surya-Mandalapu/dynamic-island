const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('islandAPI', {
  isElectron: true,
  loadData: () => ipcRenderer.invoke('load-data'),
  saveData: (payload) => ipcRenderer.invoke('save-data', payload),
  setIslandBounds: (width, height) => ipcRenderer.invoke('set-island-bounds', { width, height }),
  onToggleIsland: (callback) => {
    const listener = () => callback()
    ipcRenderer.on('toggle-island', listener)
    return () => ipcRenderer.removeListener('toggle-island', listener)
  },
  // Google Calendar & Tasks OAuth sync API
  googleStatus: () => ipcRenderer.invoke('google-status'),
  googleConnect: (creds) => ipcRenderer.invoke('google-connect', creds),
  googleDisconnect: () => ipcRenderer.invoke('google-disconnect'),
  googleSync: () => ipcRenderer.invoke('google-sync'),
  googleToggleTask: (payload) => ipcRenderer.invoke('google-toggle-task', payload),
  googleAddSubtask: (payload) => ipcRenderer.invoke('google-add-subtask', payload),
})
