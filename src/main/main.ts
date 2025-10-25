import { app, BrowserWindow, ipcMain, dialog, Menu, MenuItemConstructorOptions } from 'electron';
import { join } from 'node:path';
import { promises as fs, statSync } from 'node:fs';
import os from 'node:os';
import { spawn } from 'node:child_process';
import simpleGit from 'simple-git';

let mainWindow: BrowserWindow | null = null;

const isDev = process.env.VITE_DEV_SERVER_URL || process.env.ELECTRON_START_URL;

function createMenu() {
  const isMac = process.platform === 'darwin';
  
  const template: MenuItemConstructorOptions[] = [
    {
      label: 'File',
      submenu: [
        {
          label: 'New File',
          accelerator: 'CmdOrCtrl+N',
          click: () => mainWindow?.webContents.send('menu:new-file')
        },
        {
          label: 'Open File',
          accelerator: 'CmdOrCtrl+O',
          click: async () => {
            const result = await dialog.showOpenDialog({ properties: ['openFile'] });
            if (!result.canceled && result.filePaths.length > 0) {
              mainWindow?.webContents.send('menu:open-file', result.filePaths[0]);
            }
          }
        },
        {
          label: 'Open Folder',
          accelerator: 'CmdOrCtrl+K CmdOrCtrl+O',
          click: async () => {
            const result = await dialog.showOpenDialog({ properties: ['openDirectory'] });
            if (!result.canceled && result.filePaths.length > 0) {
              mainWindow?.webContents.send('menu:open-folder', result.filePaths[0]);
            }
          }
        },
        { type: 'separator' },
        {
          label: 'Save',
          accelerator: 'CmdOrCtrl+S',
          click: () => mainWindow?.webContents.send('menu:save')
        },
        {
          label: 'Save As',
          accelerator: 'CmdOrCtrl+Shift+S',
          click: () => mainWindow?.webContents.send('menu:save-as')
        },
        { type: 'separator' },
        {
          label: 'Close Tab',
          accelerator: 'CmdOrCtrl+W',
          click: () => mainWindow?.webContents.send('menu:close-tab')
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
        { type: 'separator' },
        {
          label: 'Find',
          accelerator: 'CmdOrCtrl+F',
          click: () => mainWindow?.webContents.send('menu:find')
        },
        {
          label: 'Replace',
          accelerator: 'CmdOrCtrl+H',
          click: () => mainWindow?.webContents.send('menu:replace')
        }
      ]
    },
    {
      label: 'Selection',
      submenu: [
        {
          label: 'Select All',
          accelerator: 'CmdOrCtrl+A',
          click: () => mainWindow?.webContents.send('menu:select-all')
        }
      ]
    },
    {
      label: 'View',
      submenu: [
        {
          label: 'Toggle Terminal',
          accelerator: 'CmdOrCtrl+`',
          click: () => mainWindow?.webContents.send('menu:toggle-terminal')
        },
        {
          label: 'Toggle Sidebar',
          accelerator: 'CmdOrCtrl+B',
          click: () => mainWindow?.webContents.send('menu:toggle-sidebar')
        },
        { type: 'separator' },
        { role: 'reload' },
        { role: 'forceReload' },
        { role: 'toggleDevTools' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' }
      ]
    },
    {
      label: 'Go',
      submenu: [
        {
          label: 'Go to File',
          accelerator: 'CmdOrCtrl+P',
          click: () => mainWindow?.webContents.send('menu:go-to-file')
        },
        {
          label: 'Go to Line',
          accelerator: 'CmdOrCtrl+G',
          click: () => mainWindow?.webContents.send('menu:go-to-line')
        }
      ]
    },
    {
      label: 'Run',
      submenu: [
        {
          label: 'Run File',
          accelerator: 'F5',
          click: () => mainWindow?.webContents.send('menu:run-file')
        },
        {
          label: 'Run in Terminal',
          accelerator: 'CmdOrCtrl+Shift+R',
          click: () => mainWindow?.webContents.send('menu:run-terminal')
        }
      ]
    },
    {
      label: 'Terminal',
      submenu: [
        {
          label: 'New Terminal',
          accelerator: 'CmdOrCtrl+Shift+`',
          click: () => mainWindow?.webContents.send('menu:new-terminal')
        },
        {
          label: 'Clear Terminal',
          accelerator: 'CmdOrCtrl+K',
          click: () => mainWindow?.webContents.send('menu:clear-terminal')
        }
      ]
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About',
          click: () => {
            dialog.showMessageBox({
              type: 'info',
              title: 'About Electron IDE',
              message: 'Electron IDE',
              detail: 'A lightweight code editor built with Electron, React, and Monaco Editor.\n\nVersion: 0.1.0'
            });
          }
        }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      preload: join(__dirname, '../preload/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  createMenu();

  if (process.env.VITE_DEV_SERVER_URL) {
    await mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    const indexHtml = join(__dirname, '../renderer/index.html');
    await mainWindow.loadFile(indexHtml);
  }
}

app.whenReady().then(async () => {
  await createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// IPC: File system operations
ipcMain.handle('dialog:open-folder', async () => {
  const res = await dialog.showOpenDialog({ properties: ['openDirectory'] });
  if (res.canceled || res.filePaths.length === 0) return null;
  return res.filePaths[0];
});

ipcMain.handle('fs:readDir', async (_e, dir: string) => {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  return entries.map(e => ({ name: e.name, isDir: e.isDirectory() }));
});

ipcMain.handle('fs:readFile', async (_e, file: string) => {
  return fs.readFile(file, 'utf-8');
});

ipcMain.handle('fs:writeFile', async (_e, file: string, content: string) => {
  await fs.writeFile(file, content, 'utf-8');
  return true;
});

ipcMain.handle('fs:delete', async (_e, path: string) => {
  await fs.rm(path, { recursive: true, force: true });
  return true;
});

// IPC: Terminal using child_process (improved shell with better encoding)
const childProcs = new Map<number, ReturnType<typeof spawn>>();

ipcMain.on('pty:spawn', (event, cwd: string) => {
  const isWindows = process.platform === 'win32';
  const shell = isWindows ? 'powershell.exe' : (process.env.SHELL || '/bin/bash');
  const shellArgs = isWindows ? [
    '-NoLogo',
    '-NoProfile',
    '-NonInteractive',
    '-Command',
    '-'
  ] : [];
  
  const child = spawn(shell, shellArgs, { 
    cwd: cwd || os.homedir(), 
    env: { 
      ...process.env,
      TERM: 'xterm-256color',
      COLORTERM: 'truecolor',
      // Force UTF-8 encoding
      PYTHONIOENCODING: 'utf-8',
      LANG: 'en_US.UTF-8'
    },
    shell: false,
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe']
  });
  
  childProcs.set(event.sender.id, child);
  const wc = event.sender;
  
  // Set encoding to utf8
  if (child.stdout) {
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', d => {
      wc.send('pty:data', d);
    });
  }
  
  if (child.stderr) {
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', d => {
      wc.send('pty:data', d);
    });
  }
  
  child.on('close', code => {
    wc.send('pty:exit', code ?? 0);
    childProcs.delete(event.sender.id);
  });
  
  child.on('error', (err) => {
    wc.send('pty:data', `\r\nError: ${err.message}\r\n`);
  });
  
  // Send initial prompt for Windows
  if (isWindows) {
    setTimeout(() => {
      wc.send('pty:data', `PS ${cwd || os.homedir()}> `);
    }, 100);
  }
});

ipcMain.on('pty:write', (event, data: string) => {
  const child = childProcs.get(event.sender.id);
  if (child?.stdin && child.stdin.writable) {
    try {
      // Handle special characters properly
      if (data === '\r') {
        // Enter key - send newline
        child.stdin.write('\n');
      } else if (data === '\x7F' || data === '\b') {
        // Backspace
        child.stdin.write('\b');
      } else if (data === '\x03') {
        // Ctrl+C
        child.stdin.write('\x03');
      } else if (data === '\x04') {
        // Ctrl+D (EOF)
        child.stdin.write('\x04');
      } else {
        // Regular character
        child.stdin.write(data);
      }
    } catch (err) {
      console.error('Error writing to terminal:', err);
    }
  }
});

ipcMain.on('pty:resize', () => {
  // no-op without true pty
});

ipcMain.on('pty:kill', (event) => {
  const child = childProcs.get(event.sender.id);
  if (child) {
    try { 
      if (child.stdin) child.stdin.end();
      child.kill('SIGTERM');
      setTimeout(() => {
        if (!child.killed) child.kill('SIGKILL');
      }, 1000);
    } catch {}
    childProcs.delete(event.sender.id);
  }
});

// IPC: simple recursive text search
ipcMain.handle('search:text', async (_e, rootDir: string, query: string, maxResults = 200) => {
  const results: Array<{ file: string; line: number; preview: string }>=[];
  const ignore = new Set(['node_modules', '.git', 'dist', 'build', 'release']);
  async function walk(dir: string) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const ent of entries) {
      if (ignore.has(ent.name)) continue;
      const p = join(dir, ent.name);
      if (ent.isDirectory()) {
        await walk(p);
        if (results.length >= maxResults) return;
      } else {
        // Skip large files > 2MB
        try {
          const st = statSync(p);
          if (st.size > 2 * 1024 * 1024) continue;
        } catch {}
        try {
          const text = await fs.readFile(p, 'utf-8');
          const lines = text.split(/\r?\n/);
          for (let i = 0; i < lines.length; i++) {
            if (lines[i].includes(query)) {
              results.push({ file: p, line: i + 1, preview: lines[i].slice(0, 300) });
              if (results.length >= maxResults) return;
            }
          }
        } catch {}
      }
    }
  }
  await walk(rootDir);
  return results;
});

// Git IPC (basic)
ipcMain.handle('git:status', async (_e, cwd: string) => {
  const git = simpleGit({ baseDir: cwd });
  try {
    const status = await git.status();
    const branch = status.current;
    return { branch, files: status.files };
  } catch (e) {
    return { error: String(e) };
  }
});

ipcMain.handle('git:commitAll', async (_e, cwd: string, message: string) => {
  const git = simpleGit({ baseDir: cwd });
  try {
    await git.add('.');
    const res = await git.commit(message || 'chore: commit');
    return { hash: res.commit, summary: res.summary };
  } catch (e) {
    return { error: String(e) };
  }
});
