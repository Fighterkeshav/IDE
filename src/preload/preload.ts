import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('api', {
  openFolder: () => ipcRenderer.invoke('dialog:open-folder'),
  readDir: (dir: string) => ipcRenderer.invoke('fs:readDir', dir),
  readFile: (file: string) => ipcRenderer.invoke('fs:readFile', file),
  writeFile: (file: string, content: string) => ipcRenderer.invoke('fs:writeFile', file, content),
  deletePath: (path: string) => ipcRenderer.invoke('fs:delete', path),
  search: (root: string, query: string, maxResults?: number) => ipcRenderer.invoke('search:text', root, query, maxResults),
  gitStatus: (cwd: string) => ipcRenderer.invoke('git:status', cwd),
  gitCommitAll: (cwd: string, message: string) => ipcRenderer.invoke('git:commitAll', cwd, message),
  shell: {
    getDefault: () => ipcRenderer.invoke('shell:getDefault'),
    spawn: (cwd: string, onData: (d: string) => void, onExit: (code: number) => void) => {
      const dataHandler = (_: any, d: string) => onData(d);
      const exitHandler = (_: any, code: number) => onExit(code);
      ipcRenderer.on('shell:data', dataHandler);
      ipcRenderer.on('shell:exit', exitHandler);
      ipcRenderer.send('shell:spawn', cwd);
      return () => {
        ipcRenderer.removeListener('shell:data', dataHandler);
        ipcRenderer.removeListener('shell:exit', exitHandler);
      };
    },
    write: (data: string) => ipcRenderer.send('shell:stdin', data)
  },
  // Menu event listeners
  onMenuNewFile: (callback: () => void) => ipcRenderer.on('menu:new-file', callback),
  onMenuOpenFile: (callback: (path: string) => void) => ipcRenderer.on('menu:open-file', (_, path) => callback(path)),
  onMenuOpenFolder: (callback: (path: string) => void) => ipcRenderer.on('menu:open-folder', (_, path) => callback(path)),
  onMenuSave: (callback: () => void) => ipcRenderer.on('menu:save', callback),
  onMenuSaveAs: (callback: () => void) => ipcRenderer.on('menu:save-as', callback),
  onMenuCloseTab: (callback: () => void) => ipcRenderer.on('menu:close-tab', callback),
  onMenuFind: (callback: () => void) => ipcRenderer.on('menu:find', callback),
  onMenuReplace: (callback: () => void) => ipcRenderer.on('menu:replace', callback),
  onMenuToggleTerminal: (callback: () => void) => ipcRenderer.on('menu:toggle-terminal', callback),
  onMenuToggleSidebar: (callback: () => void) => ipcRenderer.on('menu:toggle-sidebar', callback),
  onMenuRunFile: (callback: () => void) => ipcRenderer.on('menu:run-file', callback),
  onMenuRunTerminal: (callback: () => void) => ipcRenderer.on('menu:run-terminal', callback)
});

contextBridge.exposeInMainWorld('terminal', {
  spawn: (cwd: string, cols: number, rows: number, onData: (d: string) => void, onExit: (code: number) => void) => {
    const dataHandler = (_: any, d: string) => onData(d);
    const exitHandler = (_: any, code: number) => onExit(code);
    ipcRenderer.on('pty:data', dataHandler);
    ipcRenderer.on('pty:exit', exitHandler);
    ipcRenderer.send('pty:spawn', cwd, cols, rows);
    return () => {
      ipcRenderer.send('pty:kill');
      ipcRenderer.removeListener('pty:data', dataHandler);
      ipcRenderer.removeListener('pty:exit', exitHandler);
    };
  },
  write: (data: string) => ipcRenderer.send('pty:write', data),
  resize: (cols: number, rows: number) => ipcRenderer.send('pty:resize', cols, rows)
});

declare global {
  interface Window {
    api: {
      openFolder: () => Promise<string | null>;
      readDir: (dir: string) => Promise<Array<{ name: string; isDir: boolean }>>;
      readFile: (file: string) => Promise<string>;
      writeFile: (file: string, content: string) => Promise<boolean>;
      deletePath: (path: string) => Promise<boolean>;
      search: (root: string, query: string, maxResults?: number) => Promise<Array<{ file: string; line: number; preview: string }>>;
      gitStatus: (cwd: string) => Promise<any>;
      gitCommitAll: (cwd: string, message: string) => Promise<any>;
      shell: {
        getDefault: () => Promise<string>;
        spawn: (cwd: string, onData: (d: string) => void, onExit: (code: number) => void) => () => void;
        write: (data: string) => void;
      }
    }
    terminal: {
      spawn: (cwd: string, cols: number, rows: number, onData: (d: string) => void, onExit: (code: number) => void) => () => void;
      write: (data: string) => void;
      resize: (cols: number, rows: number) => void;
    }
  }
}
