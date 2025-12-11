const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  saveNotes: (notes) => ipcRenderer.invoke('save-notes', notes),
  loadNotes: () => ipcRenderer.invoke('load-notes'),
  exportNote: (note) => ipcRenderer.invoke('export-note', note),
  
  platform: process.platform,
  isElectron: true
});