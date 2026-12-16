import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import started from 'electron-squirrel-startup';
import { startChat } from './api/ollama.js';
import { indexJournal, removeJournal, syncJournals } from './api/embed.js';
import { createJournalStore } from './api/journals.js';

if (started) app.quit();

const JOURNALS_DIR = path.join(app.getPath('userData'), 'journals');
fs.mkdirSync(JOURNALS_DIR, { recursive: true });

const journals = createJournalStore(JOURNALS_DIR);

let mainWindow = null;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1600,
        height: 900,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
    });

    if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
        mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
    } else {
        mainWindow.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
    }
    mainWindow.on('closed', () => { mainWindow = null; });
}

function sendToRenderer(channel, payload) {
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(channel, payload);
}

// Wraps a handler so the renderer always gets { ok, data } or { ok, error }
// back instead of a rejected promise with a mangled Electron error message.
function handle(channel, fn) {
    ipcMain.handle(channel, async (_event, ...args) => {
        try {
            return { ok: true, data: await fn(...args) };
        } catch (err) {
            console.error(`[ipc] ${channel} failed:`, err);
            return { ok: false, error: err.message };
        }
    });
}

// Re-indexing calls the embedding model, which can take a second or two.
// Do it in the background so saving feels instant.
function reindexInBackground(fileName) {
    indexJournal(journals.resolve(fileName)).catch(err => console.error(`[index] ${fileName}:`, err.message));
}

function registerJournalHandlers() {
    handle('journals:list', () => journals.list());
    handle('journals:read', (fileName) => journals.read(fileName));

    handle('journals:create', async ({ fileName, metadata }) => {
        await journals.create(fileName, metadata);
        return { fileName };
    });

    handle('journals:update', async ({ fileName, metadata, content }) => {
        await journals.update(fileName, metadata, content);
        reindexInBackground(fileName);
    });

    handle('journals:delete', async (fileName) => {
        await journals.remove(fileName);
        await removeJournal(fileName);
    });
}

// Each chat request carries an id from the renderer. Tokens are tagged with
// it so a late chunk from a cancelled reply can't leak into the next one.
const activeChats = new Map();

function registerChatHandlers() {
    ipcMain.on('chat:start', (event, { requestId, messages }) => {
        const reply = (channel, payload = {}) => {
            if (!event.sender.isDestroyed()) event.sender.send(channel, { requestId, ...payload });
        };

        const chat = startChat(messages, {
            onSources: (sources) => reply('chat:sources', { sources }),
            onToken: (text) => reply('chat:token', { text }),
            onError: (error) => reply('chat:error', { error }),
        });
        activeChats.set(requestId, chat);

        chat.done.finally(() => {
            activeChats.delete(requestId);
            reply('chat:end');
        });
    });

    ipcMain.on('chat:cancel', (_event, requestId) => {
        activeChats.get(requestId)?.abort();
    });
}

async function syncIndex() {
    const t0 = Date.now();
    try {
        const stats = await syncJournals(JOURNALS_DIR, {
            onProgress: (progress) => sendToRenderer('index:progress', progress),
        });
        console.log(
            `[index] synced in ${Date.now() - t0}ms: ${stats.indexed} indexed, ` +
            `${stats.skipped} unchanged, ${stats.removed} removed, ${stats.failed.length} failed`
        );
        for (const { file, error } of stats.failed) console.warn(`[index]   ${file}: ${error}`);
    } catch (err) {
        console.error('[index] sync failed:', err.message);
    }
}

app.whenReady().then(() => {
    registerJournalHandlers();
    registerChatHandlers();
    createWindow();

    // Not awaited: chat works (just without fresh context) while this runs.
    syncIndex();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', () => {
    for (const chat of activeChats.values()) chat.abort();
    if (process.platform !== 'darwin') app.quit();
});
