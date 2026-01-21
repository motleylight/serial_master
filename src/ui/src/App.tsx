import { Component, ErrorInfo, ReactNode } from 'react';
import { Layout } from './components/Layout';
import { useEffect, useState, useCallback, useRef } from 'react';
import { SerialService, SerialConfig as IpcSerialConfig } from './services/ipc';
import { TerminalContainer } from './components/Terminal/TerminalContainer';
import { type LogData } from './components/Terminal/LogEntry';
import { ControlPanel } from './components/ControlPanel';
import { CommandManager } from './components/CommandManager';
import { cn } from './lib/utils';
import { ScriptEditor } from './components/ScriptEditor';
import { ScriptService } from './services/ScriptService';
import { useAppConfig, type SerialConfig } from './hooks/useAppConfig';
import { PortSharingDialog } from './components/PortSharingDialog';
import { useSerialStore } from './store/serialStore';
import { PortSidebar } from './components/PortSidebar';
import { DashboardView } from './components/DashboardView';
import { SplitView } from './components/SplitView';
import { ConnectionDialog } from './components/ConnectionDialog';

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean, error: Error | null }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-4 text-red-500">
          <h1>Something went wrong.</h1>
          <pre>{this.state.error?.toString()}</pre>
          <pre>{this.state.error?.stack}</pre>
        </div>
      );
    }

    return this.props.children;
  }
}

const BATCH_UPDATE_INTERVAL = 100; // ms

function App() {
  const { config, updateSerialConfig, updateTerminalConfig, updateSendConfig, updateUiConfig, updateFilesConfig, updateScriptConfig, updateLayoutConfig, loaded } = useAppConfig();
  const serialConfig = config.serial;
  const uiConfig = config.ui;
  const layoutMode = config.layout.mode;

  // Global Store Access
  const {
    ports,
    activePortId,
    initPort,
    addLogs,
    setConnected,
    clearLogs,
    setActivePortId
  } = useSerialStore();

  const activePort = activePortId ? ports[activePortId] : null;

  // Initialize Default Port from Config
  useEffect(() => {
    // If store is empty, init from config.
    if (loaded && !activePortId && serialConfig.port_name && Object.keys(ports).length === 0) {
      initPort(serialConfig);
    }
  }, [loaded, serialConfig.port_name, activePortId, initPort, serialConfig, ports]);

  const [showScriptEditor, setShowScriptEditor] = useState(false);
  const [showPortSharing, setShowPortSharing] = useState(false);
  const [showAddDialog, setShowAddDialog] = useState(false);

  // Buffer for batch updates - Map<portId, LogData[]>
  const logBufferRef = useRef<Map<string, LogData[]>>(new Map());
  const batchTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const logIdCounterRef = useRef(0);

  // Sync Script Config <-> Script Service
  useEffect(() => {
    ScriptService.syncState(config.scripts);
  }, [config.scripts]);

  useEffect(() => {
    const handleScriptChange = () => {
      const tx = ScriptService.txState;
      const rx = ScriptService.rxState;
      if (JSON.stringify(config.scripts.tx) !== JSON.stringify(tx) ||
        JSON.stringify(config.scripts.rx) !== JSON.stringify(rx)) {
        updateScriptConfig({ tx, rx });
      }
    };
    ScriptService.addEventListener('change', handleScriptChange);
    return () => ScriptService.removeEventListener('change', handleScriptChange);
  }, [config.scripts, updateScriptConfig]);


  // Flush buffer to store
  const flushLogBuffer = useCallback(() => {
    if (logBufferRef.current.size === 0) return;

    logBufferRef.current.forEach((logs, portId) => {
      if (logs.length > 0) {
        addLogs(portId, logs);
      }
    });
    logBufferRef.current.clear();
  }, [addLogs]);

  // Worker Ref
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    // Initialize Worker
    workerRef.current = new Worker(new URL('./workers/logProcessor.ts', import.meta.url), { type: 'module' });

    workerRef.current.onmessage = (e) => {
      const { type, payload, context } = e.data;
      if (type === 'PROCESSED_DATA') {
        const portId = context?.portId;
        if (!portId) return;

        const blocks: any[] = payload;
        const newEntries: LogData[] = blocks.map(b => ({
          id: ++logIdCounterRef.current,
          timestamp: b.timestamp || Date.now(),
          type: 'RX',
          data: new Uint8Array(b.rawBytes)
        }));

        if (!logBufferRef.current.has(portId)) {
          logBufferRef.current.set(portId, []);
        }
        logBufferRef.current.get(portId)?.push(...newEntries);
      }
    };

    return () => {
      workerRef.current?.terminate();
    };
  }, []);

  // Sync Config to Worker
  useEffect(() => {
    if (workerRef.current) {
      workerRef.current.postMessage({
        type: 'CONFIG',
        payload: { viewMode: config.terminal.hexMode ? 'HEX' : 'ASCII' }
      });
    }
  }, [config.terminal.hexMode]);

  useEffect(() => {
    batchTimerRef.current = setInterval(flushLogBuffer, BATCH_UPDATE_INTERVAL);

    const unlisten = SerialService.listen((portId, data) => {
      const processed = ScriptService.runRxHook(data);
      if (processed.length === 0) return;

      if (workerRef.current) {
        workerRef.current.postMessage({
          type: 'DATA',
          payload: processed,
          context: { portId: portId }
        });
      }
    });

    const handleToggleSidebar = () => updateUiConfig({ sidebarVisible: !uiConfig.sidebarVisible });
    window.addEventListener('toggle-sidebar', handleToggleSidebar);

    return () => {
      if (batchTimerRef.current) clearInterval(batchTimerRef.current);
      flushLogBuffer();
      unlisten.then(f => f());
      window.removeEventListener('toggle-sidebar', handleToggleSidebar);
    };
  }, [flushLogBuffer, uiConfig.sidebarVisible, updateUiConfig]);

  const addSystemLog = (portId: string, msg: string, type: 'SYS' | 'ERR') => {
    const newEntry: LogData = {
      id: Date.now() + Math.random(),
      timestamp: Date.now(),
      type,
      data: msg
    };

    if (!logBufferRef.current.has(portId)) {
      logBufferRef.current.set(portId, []);
    }
    logBufferRef.current.get(portId)?.push(newEntry);
  };

  const handleConnect = async (configOverride?: IpcSerialConfig) => {
    const mergedConfig = { ...serialConfig, ...(configOverride || {}) };
    const configToUse = configOverride
      ? { ...serialConfig, ...configOverride, timeout: configOverride.timeout ?? serialConfig.timeout }
      : (activePort?.config || serialConfig);

    const targetPortId = configToUse.port_name;

    try {
      if (!targetPortId) return;

      if (!ports[targetPortId]) {
        initPort(configToUse);
      }
      setActivePortId(targetPortId);

      const isConnected = ports[targetPortId]?.connected;

      if (isConnected) {
        await SerialService.disconnect(targetPortId);
        flushLogBuffer();
        setConnected(targetPortId, false);
      }

      await SerialService.connect(configToUse);
      setConnected(targetPortId, true);
      updateTerminalConfig({ autoScroll: true });
      addSystemLog(targetPortId, `Connected to ${configToUse.port_name} at ${configToUse.baud_rate}`, 'SYS');
    } catch (e: any) {
      console.error(e);
      addSystemLog(targetPortId, `Connection failed: ${e.toString()}`, 'ERR');
    }
  };

  const handleDisconnect = async () => {
    if (!activePortId || !activePort) return;

    try {
      await SerialService.disconnect(activePortId);
      setConnected(activePortId, false);

      await new Promise(resolve => setTimeout(resolve, 150));
      flushLogBuffer();

      const disconnectLog: LogData = {
        id: ++logIdCounterRef.current,
        timestamp: Date.now(),
        type: 'SYS',
        data: "Disconnected"
      };
      addLogs(activePortId, [disconnectLog]);

      setTimeout(() => {
        updateTerminalConfig({ autoScroll: false });
      }, 200);
    } catch (e: any) {
      console.error(e);
      addSystemLog(activePortId, `Disconnect failed: ${e.toString()}`, 'ERR');
    }
  };

  const handleConfigUpdate = async (newConfig: IpcSerialConfig) => {
    const normalized: any = { ...newConfig, timeout: newConfig.timeout ?? 1000 };
    updateSerialConfig(normalized);

    if (activePortId && activePort?.connected) {
      const oldConfig = activePort.config;

      try {
        await SerialService.disconnect(activePortId);
        flushLogBuffer();

        if (oldConfig.port_name === newConfig.port_name) {
          await new Promise(r => setTimeout(r, 10));
        }

        let lastError;
        for (let i = 0; i < 3; i++) {
          try {
            await SerialService.connect(normalized);
            lastError = null;
            break;
          } catch (e: any) {
            lastError = e;
            await new Promise(r => setTimeout(r, 100));
          }
        }
        if (lastError) throw lastError;

        addSystemLog(activePortId, `Reconfigured: ${newConfig.port_name}`, 'SYS');
      } catch (e: any) {
        console.error("Hot-reload failed", e);
        setConnected(activePortId, false);
        addSystemLog(activePortId, `Reconfiguration failed: ${e.toString()}`, 'ERR');
      }
    }
  };

  const handleSend = async (data: Uint8Array | number[]) => {
    if (!activePortId) return;
    try {
      const processedData = ScriptService.runTxHook(data);
      await SerialService.send(activePortId, processedData);

      addLogs(activePortId, [{
        id: Date.now() + Math.random(),
        timestamp: Date.now(),
        type: 'TX',
        data: processedData
      }]);
    } catch (e: any) {
      console.error(e);
      addSystemLog(activePortId, `Send failed: ${e.toString()}`, 'ERR');
    }
  };

  const handleClear = useCallback(() => {
    if (activePortId) clearLogs(activePortId);
  }, [activePortId, clearLogs]);

  const setLayoutMode = useCallback((mode: 'dashboard' | 'focus' | 'split') => {
    updateLayoutConfig({ mode });
  }, [updateLayoutConfig]);

  const handleAddPort = () => {
    setShowAddDialog(true);
  };

  if (!loaded) {
    return (
      <div className="flex items-center justify-center h-screen bg-background text-foreground">
        <div className="flex flex-col items-center gap-2">
          <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
          <span className="text-sm text-muted-foreground">Loading configuration...</span>
        </div>
      </div>
    );
  }

  const logs = activePort?.logs || [];
  const connected = activePort?.connected || false;

  return (
    <ErrorBoundary>
      <Layout>
        <div className="flex flex-row h-full overflow-hidden">
          {/* Navigation Sidebar */}
          <PortSidebar
            ports={ports}
            activePortId={activePortId}
            onSelectPort={(id) => {
              setActivePortId(id);
              setLayoutMode('focus');
            }}
            layoutMode={layoutMode}
            onChangeLayout={setLayoutMode}
            onAddPort={handleAddPort}
          />

          {/* Main Content Area */}
          <div className="flex-1 flex flex-col min-w-0 bg-background h-full overflow-hidden relative">

            {layoutMode === 'dashboard' ? (
              <DashboardView
                ports={ports}
                onSelectPort={(id) => {
                  setActivePortId(id);
                  setLayoutMode('focus');
                }}
                onAddPort={handleAddPort}
              />
            ) : layoutMode === 'split' ? (
              <SplitView
                ports={ports}
                globalConfig={config.terminal}
                onClearLogs={clearLogs}
                savedPanes={config.layout.splitPanes}
                onPanesChange={(panes) => updateLayoutConfig({ splitPanes: panes })}
              />
            ) : (
              // Focus Mode (Standard View)
              <div className="flex flex-col h-full overflow-hidden relative">
                <div className="flex-1 flex min-h-0 relative">

                  <div className="flex-1 flex flex-col min-w-0">
                    <div className="flex-1 min-h-0 relative">
                      <div className="absolute inset-0 p-2 pb-0">
                        <div className="h-full border border-border/40 rounded-md overflow-hidden shadow-inner bg-white">
                          {activePortId ? (
                            <TerminalContainer
                              logs={logs}
                              setLogs={(newLogs) => {
                                if (activePortId && newLogs) {
                                  clearLogs(activePortId);
                                  addLogs(activePortId, newLogs);
                                }
                              }}
                              onClear={handleClear}
                              config={config.terminal}
                              onConfigChange={updateTerminalConfig}
                            />
                          ) : (
                            <div className="flex items-center justify-center h-full text-muted-foreground bg-muted/10 flex-col gap-2">
                              <span>Select a Port from Sidebar</span>
                              <button onClick={() => setLayoutMode('dashboard')} className="text-primary hover:underline text-sm">
                                Go to Dashboard
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="p-2 pt-0">
                      {activePortId ? (
                        <ControlPanel
                          config={activePort?.config || serialConfig}
                          setConfig={handleConfigUpdate}
                          connected={connected}
                          onConnect={() => handleConnect()}
                          onDisconnect={handleDisconnect}
                          onSend={handleSend}
                          onOpenScripting={() => setShowScriptEditor(true)}
                          sendConfig={config.send}
                          onSendConfigChange={updateSendConfig}
                          onOpenPortSharing={() => setShowPortSharing(true)}
                          ui={uiConfig}
                          onUiUpdate={updateUiConfig}
                          terminalConfig={config.terminal}
                          onTerminalConfigChange={updateTerminalConfig}
                        />
                      ) : <div className="p-2 text-center text-xs text-muted-foreground border-t">No Active Port</div>}
                    </div>

                    <ScriptEditor isOpen={showScriptEditor} onClose={() => setShowScriptEditor(false)} />
                    <PortSharingDialog
                      isOpen={showPortSharing}
                      onClose={() => setShowPortSharing(false)}
                      currentPhysicalPort={activePort?.config.port_name || serialConfig.port_name}
                      currentBaudRate={activePort?.config.baud_rate || serialConfig.baud_rate}
                    />
                  </div>

                  <div
                    className={cn(
                      "w-1 bg-border/50 hover:bg-primary/50 cursor-col-resize z-20 flex items-center justify-center transition-colors touch-none",
                      !uiConfig.sidebarVisible && "hidden"
                    )}
                    onMouseDown={(e) => {
                      const startX = e.clientX;
                      const startWidth = uiConfig.sidebarWidth;
                      const handleMouseMove = (moveEvent: MouseEvent) => {
                        const newWidth = Math.max(200, Math.min(600, startWidth + (startX - moveEvent.clientX)));
                        updateUiConfig({ sidebarWidth: newWidth });
                      };
                      const handleMouseUp = () => {
                        document.removeEventListener('mousemove', handleMouseMove);
                        document.removeEventListener('mouseup', handleMouseUp);
                        document.body.style.cursor = 'default';
                        document.body.style.userSelect = 'auto';
                      };
                      document.addEventListener('mousemove', handleMouseMove);
                      document.addEventListener('mouseup', handleMouseUp);
                      document.body.style.cursor = 'col-resize';
                      document.body.style.userSelect = 'none';
                    }}
                  />

                  <div
                    style={{ width: uiConfig.sidebarVisible ? uiConfig.sidebarWidth : 0 }}
                    className={cn(
                      "border-l border-border bg-background flex flex-col transition-[width] duration-0 ease-linear",
                      !uiConfig.sidebarVisible && "overflow-hidden border-l-0"
                    )}
                  >
                    <div className="flex-1 p-2 pb-0 relative min-h-0">
                      <CommandManager
                        onSend={handleSend}
                        onLog={(msg) => activePortId && addSystemLog(activePortId, msg, 'SYS')}
                        connected={connected}
                        filePath={config.files.commands}
                        onFilePathChange={(path) => updateFilesConfig({ commands: path })}
                      />
                    </div>
                  </div>

                  {window.location.protocol.startsWith('http') && !('__TAURI_INTERNALS__' in window) && (
                    <div className="absolute bottom-1 right-1 pointer-events-none opacity-50 bg-yellow-100 text-yellow-800 text-[10px] px-1 rounded border border-yellow-200">
                      MOCK MODE
                    </div>
                  )}
                </div>
              </div>
            )}

            <ConnectionDialog
              isOpen={showAddDialog}
              onClose={() => setShowAddDialog(false)}
              onConnect={(cfg) => { handleConnect(cfg); }}
              defaultConfig={serialConfig}
            />

          </div>
        </div>
      </Layout>
    </ErrorBoundary>
  );
}

export default App;
