const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tickTrack', {
  loadSummary: (range) => ipcRenderer.invoke('load-summary', range),
  loadTargets: (range) => ipcRenderer.invoke('load-targets', range),

  addProject: (name) => ipcRenderer.invoke('add-project', name),
  addTask: (payload) => ipcRenderer.invoke('add-task-v2', payload),
  addSubtask: (payload) => ipcRenderer.invoke('add-subtask', payload),

  toggleTimer: (target) => ipcRenderer.invoke('toggle-timer', target),
  deleteTarget: (target) => ipcRenderer.invoke('delete-target', target),
});