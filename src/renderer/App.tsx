import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as monaco from 'monaco-editor';
import { Terminal as XTerm } from 'xterm';
import 'xterm/css/xterm.css';
import './styles.css';
import { CommandPalette, Command } from './CommandPalette';

type TreeNode = { name: string; isDir: boolean; path: string; children?: TreeNode[]; expanded?: boolean };

function useProject() {
  const [root, setRoot] = useState<string | null>(null);
  const [tree, setTree] = useState<TreeNode[] | null>(null);
  const load = async (dir: string) => {
    const entries = await window.api.readDir(dir);
    setRoot(dir);
    setTree(entries.map(e => ({ name: e.name, isDir: e.isDir, path: `${dir}/${e.name}`, expanded: false })));
  };
  const expandFolder = async (node: TreeNode) => {
    if (!node.isDir) return;
    const entries = await window.api.readDir(node.path);
    node.children = entries.map(e => ({ 
      name: e.name, 
      isDir: e.isDir, 
      path: `${node.path}/${e.name}`,
      expanded: false 
    }));
    node.expanded = true;
    setTree([...(tree || [])]);
  };
  const toggleFolder = (node: TreeNode) => {
    if (!node.isDir) return;
    if (node.expanded) {
      node.expanded = false;
      setTree([...(tree || [])]);
    } else {
      expandFolder(node);
    }
  };
  return { root, tree, load, toggleFolder };
}

function getFileIcon(name: string, isDir: boolean, expanded?: boolean): string {
  if (isDir) return expanded ? '📂' : '📁';
  
  const ext = name.split('.').pop()?.toLowerCase();
  const iconMap: Record<string, string> = {
    'js': '🟨',
    'ts': '🔷',
    'jsx': '⚛️',
    'tsx': '⚛️',
    'py': '🐍',
    'rs': '🦀',
    'go': '🐹',
    'java': '☕',
    'cpp': '⚙️',
    'c': '⚙️',
    'html': '🌐',
    'css': '🎨',
    'json': '📋',
    'md': '📝',
    'txt': '📄',
    'xml': '📰',
    'yaml': '⚙️',
    'yml': '⚙️',
    'sh': '🔧',
    'bat': '🔧',
    'sql': '🗄️',
    'png': '🖼️',
    'jpg': '🖼️',
    'jpeg': '🖼️',
    'gif': '🖼️',
    'svg': '🎨',
    'pdf': '📕',
    'zip': '📦',
    'tar': '📦',
    'gz': '📦'
  };
  
  return iconMap[ext || ''] || '📄';
}

function FileTreeItem({ node, onOpen, onToggle, depth = 0 }: { 
  node: TreeNode; 
  onOpen: (p: string) => void; 
  onToggle: (n: TreeNode) => void;
  depth?: number;
}) {
  const handleClick = () => {
    if (node.isDir) {
      onToggle(node);
    } else {
      onOpen(node.path);
    }
  };

  return (
    <>
      <div 
        className="file-tree-item" 
        onClick={handleClick}
        style={{ paddingLeft: `${8 + depth * 16}px` }}
      >
        {node.isDir && (
          <span className="folder-arrow">{node.expanded ? '▼' : '▶'}</span>
        )}
        <span className="icon">{getFileIcon(node.name, node.isDir, node.expanded)}</span>
        <span>{node.name}</span>
      </div>
      {node.expanded && node.children && (
        <div>
          {node.children.map(child => (
            <FileTreeItem 
              key={child.path} 
              node={child} 
              onOpen={onOpen} 
              onToggle={onToggle}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </>
  );
}

function FileTree({ nodes, onOpen, onToggle }: { 
  nodes: TreeNode[]; 
  onOpen: (p: string) => void;
  onToggle: (n: TreeNode) => void;
}) {
  return (
    <div className="file-tree">
      {nodes.map(n => (
        <FileTreeItem 
          key={n.path} 
          node={n} 
          onOpen={onOpen} 
          onToggle={onToggle}
        />
      ))}
    </div>
  );
}

type Tab = { path: string; title: string; content: string; dirty: boolean };

function Editor({ tab, onChange }: { tab: Tab; onChange: (v: string) => void }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    const ed = monaco.editor.create(ref.current, { 
      value: tab.content, 
      language: detectLanguage(tab.path), 
      theme: 'vs-dark', 
      automaticLayout: true,
      fontSize: 14,
      lineNumbers: 'on',
      minimap: { enabled: true },
      scrollBeyondLastLine: false,
      renderWhitespace: 'selection'
    });
    editorRef.current = ed;
    const sub = ed.onDidChangeModelContent(() => onChange(ed.getValue()));
    return () => { sub.dispose(); ed.dispose(); };
  }, [tab.path]);
  useEffect(() => {
    if (editorRef.current && editorRef.current.getValue() !== tab.content) editorRef.current.setValue(tab.content);
  }, [tab.content]);
  return <div style={{ height: '100%', width: '100%' }} ref={ref} />;
}

function detectLanguage(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase();
  const langMap: Record<string, string> = {
    'js': 'javascript',
    'ts': 'typescript',
    'jsx': 'javascript',
    'tsx': 'typescript',
    'py': 'python',
    'rs': 'rust',
    'go': 'go',
    'java': 'java',
    'cpp': 'cpp',
    'c': 'c',
    'html': 'html',
    'css': 'css',
    'json': 'json',
    'md': 'markdown',
    'xml': 'xml',
    'yaml': 'yaml',
    'yml': 'yaml'
  };
  return langMap[ext || ''] || 'plaintext';
}

function Terminal({ cwd }: { cwd: string | null }) {
  const termRef = useRef<XTerm | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fitTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!cwd || !containerRef.current) return;
    
    const term = new XTerm({ 
      cursorBlink: true, 
      theme: { 
        background: '#1e1e1e',
        foreground: '#cccccc',
        cursor: '#ffffff',
        selection: '#264f78',
        black: '#000000',
        red: '#cd3131',
        green: '#0dbc79',
        yellow: '#e5e510',
        blue: '#2472c8',
        magenta: '#bc3fbc',
        cyan: '#11a8cd',
        white: '#e5e5e5',
        brightBlack: '#666666',
        brightRed: '#f14c4c',
        brightGreen: '#23d18b',
        brightYellow: '#f5f543',
        brightBlue: '#3b8eea',
        brightMagenta: '#d670d6',
        brightCyan: '#29b8db',
        brightWhite: '#e5e5e5'
      },
      fontFamily: 'Consolas, Monaco, "Courier New", monospace',
      fontSize: 14,
      lineHeight: 1.2,
      convertEol: true,
      disableStdin: false,
      scrollback: 10000,
      allowTransparency: false,
      cursorStyle: 'block',
      scrollOnUserInput: true,
      fastScrollModifier: 'shift',
      fastScrollSensitivity: 5
    });
    
    termRef.current = term;
    term.open(containerRef.current);
    
    // Fit terminal to container
    const fitAddon = () => {
      if (containerRef.current && term) {
        const width = containerRef.current.clientWidth;
        const height = containerRef.current.clientHeight;
        const cols = Math.floor(width / 9);
        const rows = Math.floor(height / 17);
        if (cols > 0 && rows > 0) {
          term.resize(cols, rows);
          window.terminal.resize(cols, rows);
        }
      }
    };
    
    // Initial fit with delay
    fitTimeoutRef.current = setTimeout(fitAddon, 100);
    
    // Spawn terminal
    const off = window.terminal.spawn(cwd, 80, 24, 
      (data) => {
        term.write(data);
        // Auto-scroll to bottom on new data
        term.scrollToBottom();
      },
      (code) => {
        term.write(`\r\nProcess exited with code ${code}\r\n`);
        term.scrollToBottom();
      }
    );
    
    // Handle user input
    const disposable = term.onData((data) => {
      window.terminal.write(data);
    });
    
    // Handle resize with debounce
    const resizeObserver = new ResizeObserver(() => {
      if (fitTimeoutRef.current) {
        clearTimeout(fitTimeoutRef.current);
      }
      fitTimeoutRef.current = setTimeout(fitAddon, 100);
    });
    
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }
    
    // Focus terminal
    setTimeout(() => term.focus(), 150);
    
    return () => {
      if (fitTimeoutRef.current) {
        clearTimeout(fitTimeoutRef.current);
      }
      disposable.dispose();
      resizeObserver.disconnect();
      off();
      term.dispose();
    };
  }, [cwd]);

  return <div ref={containerRef} style={{ height: '100%', width: '100%', overflow: 'hidden' }} />;
}

export default function App() {
  const project = useProject();
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [active, setActive] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<Array<{ file: string; line: number; preview: string }>>([]);
  const [git, setGit] = useState<{ branch?: string; files?: any[]; error?: string } | null>(null);
  const [commitMsg, setCommitMsg] = useState('');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [terminalHeight, setTerminalHeight] = useState(200);
  const [isResizing, setIsResizing] = useState(false);
  const [activeView, setActiveView] = useState<'explorer' | 'search' | 'git' | 'run' | 'extensions'>('explorer');

  const activeTab = useMemo(() => tabs.find(t => t.path === active) || null, [tabs, active]);

  // Terminal resize handler
  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      const newHeight = window.innerHeight - e.clientY;
      if (newHeight >= 100 && newHeight <= window.innerHeight - 200) {
        setTerminalHeight(newHeight);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);

  const openFile = async (p: string) => {
    const content = await window.api.readFile(p);
    setTabs(ts => {
      const existing = ts.find(t => t.path === p);
      if (existing) return ts.map(t => (t.path === p ? { ...t, content } : t));
      return [...ts, { path: p, title: p.split(/[/\\]/).pop() || p, content, dirty: false }];
    });
    setActive(p);
  };

  const saveActive = async () => {
    if (!activeTab) return;
    await window.api.writeFile(activeTab.path, activeTab.content);
    setTabs(ts => ts.map(t => (t.path === activeTab.path ? { ...t, dirty: false } : t)));
  };

  const closeActiveTab = () => {
    if (!activeTab) return;
    const idx = tabs.findIndex(tab => tab.path === activeTab.path);
    if (idx !== -1) {
      if (activeTab.dirty && !confirm(`${activeTab.title} has unsaved changes. Close anyway?`)) return;
      const newTabs = tabs.filter(tab => tab.path !== activeTab.path);
      setTabs(newTabs);
      setActive(newTabs.length > 0 ? newTabs[Math.max(0, idx - 1)].path : null);
    }
  };

  const closeAllTabs = () => {
    const dirtyTabs = tabs.filter(t => t.dirty);
    if (dirtyTabs.length > 0) {
      if (!confirm(`${dirtyTabs.length} file(s) have unsaved changes. Close all anyway?`)) return;
    }
    setTabs([]);
    setActive(null);
  };

  const saveAllTabs = async () => {
    for (const tab of tabs.filter(t => t.dirty)) {
      await window.api.writeFile(tab.path, tab.content);
    }
    setTabs(ts => ts.map(t => ({ ...t, dirty: false })));
  };

  // Define commands for command palette
  const commands: Command[] = [
    {
      id: 'file.open',
      label: 'Open Folder',
      description: 'Open a folder in the workspace',
      keybinding: 'Ctrl+K Ctrl+O',
      action: async () => {
        const dir = await window.api.openFolder();
        if (dir) project.load(dir);
      }
    },
    {
      id: 'file.save',
      label: 'Save File',
      description: 'Save the active file',
      keybinding: 'Ctrl+S',
      action: saveActive
    },
    {
      id: 'file.saveAll',
      label: 'Save All Files',
      description: 'Save all open files',
      keybinding: 'Ctrl+K S',
      action: saveAllTabs
    },
    {
      id: 'file.closeTab',
      label: 'Close Tab',
      description: 'Close the active tab',
      keybinding: 'Ctrl+W',
      action: closeActiveTab
    },
    {
      id: 'file.closeAll',
      label: 'Close All Tabs',
      description: 'Close all open tabs',
      action: closeAllTabs
    },
    {
      id: 'search.find',
      label: 'Find in Files',
      description: 'Search across all files in workspace',
      keybinding: 'Ctrl+Shift+F',
      action: () => {
        // Focus search input
        const searchInput = document.querySelector('.search-input-group input') as HTMLInputElement;
        searchInput?.focus();
      }
    },
    {
      id: 'view.commandPalette',
      label: 'Command Palette',
      description: 'Show all commands',
      keybinding: 'Ctrl+Shift+P',
      action: () => setCommandPaletteOpen(true)
    },
    {
      id: 'git.commit',
      label: 'Git: Commit All',
      description: 'Commit all changes',
      action: () => {
        const commitInput = document.querySelector('.git-commit-group input') as HTMLInputElement;
        commitInput?.focus();
      }
    }
  ];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Command Palette: Ctrl+Shift+P or F1
      if (((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') || e.key === 'F1') {
        e.preventDefault();
        setCommandPaletteOpen(true);
        return;
      }
      
      // Save: Ctrl+S
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveActive();
        return;
      }
      
      // Close Tab: Ctrl+W
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        closeActiveTab();
        return;
      }
      
      // Find: Ctrl+F
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        const searchInput = document.querySelector('.search-input-group input') as HTMLInputElement;
        searchInput?.focus();
        return;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTab, tabs]);

  useEffect(() => {
    const refreshGit = async () => {
      if (!project.root) return setGit(null);
      const res = await (window as any).api?.gitStatus?.(project.root);
      setGit(res || null);
    };
    refreshGit();
  }, [project.root, tabs]);

  // Menu event handlers
  useEffect(() => {
    window.api.onMenuOpenFolder((path) => project.load(path));
    window.api.onMenuSave(() => saveActive());
    window.api.onMenuToggleTerminal(() => setTerminalVisible(v => !v));
    window.api.onMenuToggleSidebar(() => setSidebarVisible(v => !v));
    window.api.onMenuCloseTab(() => {
      if (activeTab) {
        const idx = tabs.findIndex(t => t.path === activeTab.path);
        if (idx !== -1) {
          if (activeTab.dirty && !confirm(`${activeTab.title} has unsaved changes. Close anyway?`)) return;
          const newTabs = tabs.filter(t => t.path !== activeTab.path);
          setTabs(newTabs);
          if (active === activeTab.path) {
            setActive(newTabs.length > 0 ? newTabs[Math.max(0, idx - 1)].path : null);
          }
        }
      }
    });
    window.api.onMenuRunFile(() => {
      if (!activeTab || !activeTab.path) return;
      const ext = activeTab.path.split('.').pop()?.toLowerCase();
      let cmd = '';
      if (ext === 'py') cmd = `python "${activeTab.path}"`;
      else if (ext === 'js') cmd = `node "${activeTab.path}"`;
      else if (ext === 'rs') cmd = 'cargo run';
      if (cmd) {
        setTerminalVisible(true);
        // Send command to terminal (would need terminal ref)
      }
    });
  }, [activeTab, tabs, active, project]);

  return (
    <>
      <CommandPalette 
        isOpen={commandPaletteOpen} 
        onClose={() => setCommandPaletteOpen(false)} 
        commands={commands}
      />
      
      <div className="app-layout">
        <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        {/* Activity Bar */}
        <div className="activity-bar">
          <div 
            className={`activity-bar-item ${activeView === 'explorer' ? 'active' : ''}`}
            onClick={() => setActiveView('explorer')}
            title="Explorer"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
              <path d="M20 6h-8l-2-2H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2z"/>
            </svg>
          </div>
          <div 
            className={`activity-bar-item ${activeView === 'search' ? 'active' : ''}`}
            onClick={() => setActiveView('search')}
            title="Search"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="8"/>
              <path d="m21 21-4.35-4.35"/>
            </svg>
          </div>
          <div 
            className={`activity-bar-item ${activeView === 'git' ? 'active' : ''}`}
            onClick={() => setActiveView('git')}
            title="Source Control"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="18" cy="18" r="3"/>
              <circle cx="6" cy="6" r="3"/>
              <path d="M13 6h3a2 2 0 0 1 2 2v7"/>
              <line x1="6" y1="9" x2="6" y2="21"/>
            </svg>
          </div>
          <div 
            className={`activity-bar-item ${activeView === 'run' ? 'active' : ''}`}
            onClick={() => setActiveView('run')}
            title="Run and Debug"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polygon points="5 3 19 12 5 21 5 3"/>
              <path d="M12 12h7"/>
            </svg>
          </div>
          <div 
            className={`activity-bar-item ${activeView === 'extensions' ? 'active' : ''}`}
            onClick={() => setActiveView('extensions')}
            title="Extensions"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="3" width="7" height="7"/>
              <rect x="14" y="3" width="7" height="7"/>
              <rect x="14" y="14" width="7" height="7"/>
              <rect x="3" y="14" width="7" height="7"/>
            </svg>
          </div>
        </div>

        {/* Sidebar */}
        <div className="sidebar">
          <div className="sidebar-header">
            {activeView === 'explorer' && (project.root ? project.root.split(/[/\\]/).pop() || 'Explorer' : 'Explorer')}
            {activeView === 'search' && 'Search'}
            {activeView === 'git' && 'Source Control'}
            {activeView === 'run' && 'Run and Debug'}
            {activeView === 'extensions' && 'Extensions'}
          </div>
          <div className="sidebar-content">
            {activeView === 'explorer' && (
              <>
                {project.tree ? (
                  <FileTree nodes={project.tree} onOpen={openFile} onToggle={project.toggleFolder} />
                ) : (
                  <div className="empty-state">
                    <em>Open a folder to get started</em>
                  </div>
                )}
              </>
            )}

            {activeView === 'search' && (
              <div className="search-panel">
                <div className="search-input-group">
                  <input 
                    value={query} 
                    onChange={e => setQuery(e.target.value)} 
                    placeholder="Search in files..." 
                  />
                  <button 
                    onClick={async () => {
                      if (project.root) {
                        setMatches(await window.api.search(project.root, query, 300));
                      }
                    }} 
                    disabled={!query || !project.root}
                  >
                    Go
                  </button>
                </div>
                <div className="search-results">
                  {matches.map((m, i) => (
                    <div key={i} className="search-result-item" onClick={() => openFile(m.file)}>
                      <div className="search-result-file">{m.file}</div>
                      <div className="search-result-preview">:{m.line} {m.preview}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeView === 'git' && (
              <div className="git-sidebar-panel">
                {git?.error ? (
                  <div className="git-error">Not a git repository</div>
                ) : (
                  <>
                    <div className="git-branch">
                      Branch: <strong>{git?.branch || '-'}</strong>
                    </div>
                    <div className="git-files">
                      {(git?.files || []).map((f: any, i: number) => (
                        <div key={i} className="git-file-item">
                          {f.working_tree || f.index || ''} {f.path || f.file || ''}
                        </div>
                      ))}
                    </div>
                    <div className="git-commit-group">
                      <input 
                        value={commitMsg} 
                        onChange={e => setCommitMsg(e.target.value)} 
                        placeholder="Commit message" 
                      />
                      <button 
                        onClick={async () => { 
                          if (!project.root) return; 
                          await (window as any).api?.gitCommitAll?.(project.root, commitMsg); 
                          setCommitMsg(''); 
                          setGit(await (window as any).api?.gitStatus?.(project.root)); 
                        }} 
                        disabled={!commitMsg}
                      >
                        Commit
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {activeView === 'run' && (
              <div className="empty-state">
                <em>Run and Debug features coming soon</em>
              </div>
            )}

            {activeView === 'extensions' && (
              <div className="empty-state">
                <em>Extensions marketplace coming soon</em>
              </div>
            )}
          </div>
        </div>

        {/* Editor Area */}
        <div className="editor-area">
        <div className="tab-bar">
          {tabs.map(t => (
            <div 
              key={t.path} 
              className={`tab ${active === t.path ? 'active' : ''}`}
              onClick={() => setActive(t.path)}
            >
              {t.title}
              {t.dirty && <span className="dirty-indicator">●</span>}
              <span 
                className="close-btn" 
                onClick={(e) => {
                  e.stopPropagation();
                  const idx = tabs.findIndex(tab => tab.path === t.path);
                  if (idx !== -1) {
                    if (t.dirty && !confirm(`${t.title} has unsaved changes. Close anyway?`)) return;
                    const newTabs = tabs.filter(tab => tab.path !== t.path);
                    setTabs(newTabs);
                    if (active === t.path) {
                      setActive(newTabs.length > 0 ? newTabs[Math.max(0, idx - 1)].path : null);
                    }
                  }
                }}
              >
                ×
              </span>
            </div>
          ))}
        </div>
        <div className="editor-container">
          {activeTab ? (
            <Editor 
              tab={activeTab} 
              onChange={v => setTabs(ts => ts.map(t => (
                t.path === activeTab.path 
                  ? { ...t, content: v, dirty: v !== t.content ? true : t.dirty } 
                  : t
              )))} 
            />
          ) : (
            <div className="editor-empty">No file open</div>
          )}
          </div>
        </div>
        </div>

        {/* Bottom Panel - Terminal Only */}
      <div className="bottom-panel" style={{ height: `${terminalHeight}px` }}>
        {/* Resize Handle */}
        <div 
          className="terminal-resize-handle"
          onMouseDown={() => setIsResizing(true)}
        />
        <div className="terminal-container">
          <div className="terminal-header">
            <h3>Terminal</h3>
          </div>
          <Terminal cwd={project.root} />
        </div>
      </div>
      </div>
    </>
  );
}
