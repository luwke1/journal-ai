// See the Electron documentation for details on how to use preload scripts:
// https://www.electronjs.org/docs/latest/tutorial/process-model#preload-scripts
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  chat: async (message, history) => {
    return await ipcRenderer.invoke('chat', { message, history });
  },
  testOllama: async () => {
    return await ipcRenderer.invoke('test-ollama');
  },
});