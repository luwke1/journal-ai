// src/preload.js
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // 1. Send the history to the Main process to start the stream
  startChatStream: (history) => ipcRenderer.send('chat-stream-start', history),

  // 2. Listen for chunks of text coming back
  onChatChunk: (callback) => {
    // We wrap the callback so we can strip the 'event' object
    const subscription = (_event, chunk) => callback(chunk);
    ipcRenderer.on('chat-stream-data', subscription);

    // Return a cleanup function to remove this specific listener
    return () => ipcRenderer.removeListener('chat-stream-data', subscription);
  },

  // 3. Optional: Listen for when the stream is completely finished
  onChatEnd: (callback) => {
    ipcRenderer.once('chat-stream-end', (_event) => callback());
  },
  getJournals: () => ipcRenderer.invoke('get-journals'),
  createJournal: (payload) => ipcRenderer.invoke('create-journal', payload),
  readJournal: (fileName) => ipcRenderer.invoke('read-journal', fileName),
  updateJournal: (payload) => ipcRenderer.invoke('update-journal', payload),
});