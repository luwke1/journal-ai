const { contextBridge, ipcRenderer } = require('electron');

// Subscribe to a channel and get back an unsubscribe function, which is what
// React effects want for cleanup.
function subscribe(channel, callback) {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
}

// Handlers in main return { ok, data } / { ok, error }; turn that back into a
// normal resolve/reject on this side.
async function invoke(channel, ...args) {
    const res = await ipcRenderer.invoke(channel, ...args);
    if (!res.ok) throw new Error(res.error);
    return res.data;
}

contextBridge.exposeInMainWorld('electronAPI', {
    journals: {
        list: () => invoke('journals:list'),
        read: (fileName) => invoke('journals:read', fileName),
        create: (payload) => invoke('journals:create', payload),
        update: (payload) => invoke('journals:update', payload),
        remove: (fileName) => invoke('journals:delete', fileName),
    },

    chat: {
        start: (requestId, messages) => ipcRenderer.send('chat:start', { requestId, messages }),
        cancel: (requestId) => ipcRenderer.send('chat:cancel', requestId),
        onToken: (cb) => subscribe('chat:token', cb),
        onSources: (cb) => subscribe('chat:sources', cb),
        onError: (cb) => subscribe('chat:error', cb),
        onEnd: (cb) => subscribe('chat:end', cb),
    },

    index: {
        onProgress: (cb) => subscribe('index:progress', cb),
    },
});
