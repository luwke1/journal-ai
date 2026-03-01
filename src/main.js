import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'node:path';
import fs from 'fs'; // Needed to read files
import started from 'electron-squirrel-startup';
import { streamChat } from './api/ollama.js';
import { ingestJournals } from './api/embed.js'; // Import the DB function
import matter from 'gray-matter';

// Define your persistent data paths
const USER_DATA_PATH = app.getPath('userData');
const JOURNALS_DIR = path.join(USER_DATA_PATH, 'journals');
const DB_DIR = path.join(USER_DATA_PATH, 'database');

// Ensure these directories exist on startup
[JOURNALS_DIR, DB_DIR].forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

if (started) {
  app.quit();
}

const createWindow = () => {
  const mainWindow = new BrowserWindow({
    width: 1600,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`));
  }
};

app.whenReady().then(async () => {
  createWindow();

  // --- 1. AUTO-INGEST JOURNALS ---
  // Using process.cwd() helps find files relative to where you ran 'npm start'
  
  if (fs.existsSync(JOURNALS_DIR)) {
    console.log('📚 Checking journals in:', JOURNALS_DIR);
    const files = fs.readdirSync(JOURNALS_DIR).filter(f => f.endsWith('.md'));
    
    for (const file of files) {
      try {
        await ingestJournals(path.join(JOURNALS_DIR, file));
      } catch (e) {
        console.error(`Failed to ingest ${file}:`, e);
      }
    }
    console.log('✅ Database update check complete.');
  }

  // --- 2. CHAT STREAM HANDLER ---
  ipcMain.on('chat-stream-start', async (event, history) => {
    const webContents = event.sender;
    try {
      await streamChat(history, (chunk) => {
        webContents.send('chat-stream-data', chunk);
      });
      webContents.send('chat-stream-end');
    } catch (err) {
      webContents.send('chat-stream-data', `\n\n*System Error: ${err.message}*`);
      webContents.send('chat-stream-end');
    }
  });
});

// 1. Fetch and Parse Journals
ipcMain.handle('get-journals', async () => {
    try {
        const files = fs.readdirSync(JOURNALS_DIR).filter(f => f.endsWith('.md'));
        
        return files.map(file => {
            const filePath = path.join(JOURNALS_DIR, file);
            const fileContent = fs.readFileSync(filePath, 'utf8');
            
            // gray-matter does the heavy lifting
            const { data } = matter(fileContent);
            
            return {
                fileName: file,
                title: data.title || file,
                type: data.type || 'journal',
                date: data.date || '',
                tags: data.tags || []
            };
        });
    } catch (err) {
        console.error("Error reading journals:", err);
        return [];
    }
});

// 2. Create New Journal
ipcMain.handle('create-journal', async (event, { fileName, metadata }) => {
    try {
        const filePath = path.join(JOURNALS_DIR, fileName);
        
        // Use gray-matter to stringify the frontmatter + empty content
        const fileContent = matter.stringify('', metadata);
        
        fs.writeFileSync(filePath, fileContent);
        
        // Trigger ingestion for your RAG/search setup
        // await ingestJournals(filePath); 
        
        return { success: true, fileName };
    } catch (err) {
        console.error("Save error:", err);
        return { success: false, error: err.message };
    }
});

// 3. Read a specific journal (Content + Metadata)
ipcMain.handle('read-journal', async (event, fileName) => {
    try {
        const filePath = path.join(JOURNALS_DIR, fileName);
        const fileContent = fs.readFileSync(filePath, 'utf8');
        const { data, content } = matter(fileContent);
        return { success: true, metadata: data, content };
    } catch (err) {
        return { success: false, error: err.message };
    }
});

// 4. Update an existing journal
ipcMain.handle('update-journal', async (event, { fileName, metadata, content }) => {
    try {
        const filePath = path.join(JOURNALS_DIR, fileName);
        const newFileContent = matter.stringify(content, metadata);
        fs.writeFileSync(filePath, newFileContent);
        
        // Optional: Re-ingest for AI search
        await ingestJournals(filePath); 
        
        return { success: true };
    } catch (err) {
        return { success: false, error: err.message };
    }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});