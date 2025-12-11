const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');
const fsPromises = fs.promises;

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: true
    }
  });

  mainWindow.loadFile('src/index.html');
  mainWindow.webContents.openDevTools();
}

// unrestricted file operations
ipcMain.handle('save-file', async (event, filepath, content) => {
  // vulnerable to path traversal
  fs.writeFileSync(filepath, content);
  return { success: true };
});

// vulnerable to remote code execution
ipcMain.handle('execute-command', async (event, command) => {
  // directly executes command from renderer
  return new Promise((resolve) => {
    exec(command, (error, stdout, stderr) => {
      resolve({ stdout, stderr, error: error?.message });
    });
  });
});

app.whenReady().then(createWindow);

// IPC handlers for notes storage
ipcMain.handle('save-notes', async (event, notes) => {
  try {
    const userData = app.getPath('userData');
    const file = path.join(userData, 'notes.json');
    await fsPromises.mkdir(userData, { recursive: true });
    await fsPromises.writeFile(file, JSON.stringify(notes, null, 2), 'utf8');
    return { success: true };
  } catch (err) {
    console.error('Error saving notes:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('load-notes', async () => {
  try {
    const userData = app.getPath('userData');
    const file = path.join(userData, 'notes.json');
    if (!fs.existsSync(file)) return [];
    const content = await fsPromises.readFile(file, 'utf8');
    return JSON.parse(content);
  } catch (err) {
    console.error('Error loading notes:', err);
    return [];
  }
});

ipcMain.handle('export-note', async (event, note) => {
  try {
    const defaultName = (note && note.title) ? note.title.replace(/[^a-z0-9\-_\. ]/gi, '_') : 'note';
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      defaultPath: `${defaultName}.txt`,
      buttonLabel: 'Export'
    });

    if (canceled || !filePath) return { success: false, canceled: true };

    await fsPromises.writeFile(filePath, (note.content || ''), 'utf8');
    return { success: true, filePath };
  } catch (err) {
    console.error('Error exporting note:', err);
    return { success: false, error: err.message };
  }
});

ipcMain.handle('import-notes-file', async (event) => {
  const { filePaths } = await dialog.showOpenDialog({
    properties: ['openFile'],
    filters: [{ name: 'Notes Backup', extensions: ['json'] }]
  });
  
  if (filePaths && filePaths.length > 0) {
    const data = fs.readFileSync(filePaths[0], 'utf8');
    return JSON.parse(data);
  }
  return null;
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});