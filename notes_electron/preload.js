const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  saveNotes: (notes) => ipcRenderer.invoke('save-notes', notes),
  loadNotes: () => ipcRenderer.invoke('load-notes'),
  exportNote: (note) => ipcRenderer.invoke('export-note', note),
  importNotesFile: () => ipcRenderer.invoke('import-notes-file'),
  
  platform: process.platform,
  isElectron: true
});