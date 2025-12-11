const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs').promises;

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,  
      contextIsolation: true,      
      sandbox: true,               
      preload: path.join(__dirname, 'preload.js')
    }
  });

  // Set CSP
  mainWindow.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'none';" +
          "script-src 'self';" +
          "style-src 'self' 'unsafe-inline';" +
          "img-src 'self' data:;" +
          "font-src 'self';" +
          "connect-src 'self';" +
          "base-uri 'self';" +
          "form-action 'none';" +
          "frame-ancestors 'none';" +
          "object-src 'none';"
        ]
      }
    });
  });

  // Navigation protection
  mainWindow.webContents.on('will-navigate', (event, navigationUrl) => {
    const parsedUrl = new URL(navigationUrl);
    if (parsedUrl.protocol !== 'file:') {
      event.preventDefault();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    return { action: 'deny' };
  });

  // Permission handler
  mainWindow.webContents.session.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(false);
  });

  mainWindow.loadFile('src/index.html');
}

// ========================================
// ALL FILE OPERATIONS HAPPEN HERE
// ========================================

// Save notes to file
ipcMain.handle('save-notes', async (event, notes) => {
  try {
    // Validate input
    if (!Array.isArray(notes)) {
      throw new Error('Invalid notes data');
    }

    const userDataPath = app.getPath('userData');
    const notesPath = path.join(userDataPath, 'notes.json');
    
    // Sanitize data
    const sanitizedNotes = notes.map(note => ({
      id: String(note.id).substring(0, 100),
      title: String(note.title).substring(0, 200),
      content: String(note.content).substring(0, 100000),
      createdAt: note.createdAt,
      updatedAt: note.updatedAt
    }));

    await fs.writeFile(notesPath, JSON.stringify(sanitizedNotes, null, 2));
    return { success: true };
  } catch (error) {
    console.error('Error saving notes:', error);
    return { success: false, error: error.message };
  }
});

// Load notes from file
ipcMain.handle('load-notes', async () => {
  try {
    const userDataPath = app.getPath('userData');
    const notesPath = path.join(userDataPath, 'notes.json');
    
    const data = await fs.readFile(notesPath, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    if (error.code === 'ENOENT') {
      // File doesn't exist yet
      return [];
    }
    throw error;
  }
});

// Export note with dialog
ipcMain.handle('export-note', async (event, note) => {
  try {
    const { filePath, canceled } = await dialog.showSaveDialog({
      title: 'Export Note',
      defaultPath: `${note.title}.txt`,
      filters: [
        { name: 'Text Files', extensions: ['txt'] },
        { name: 'All Files', extensions: ['*'] }
      ]
    });

    if (canceled || !filePath) {
      return { success: false, canceled: true };
    }

    const content = `${note.title}\n${'='.repeat(note.title.length)}\n\n${note.content}`;
    await fs.writeFile(filePath, content);
    return { success: true, filePath };
  } catch (error) {
    return { success: false, error: error.message };
  }
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});