
import { Layout } from './components/Layout';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { PhysicalSize } from '@tauri-apps/api/dpi';
import { useEffect, useState, useCallback, useRef } from 'react';
import { SerialService, SerialConfig as IpcSerialConfig } from './services/ipc';
import { TerminalContainer } from './components/Terminal/TerminalContainer';
import { type LogData } from './components/Terminal/LogEntry';
import { ControlPanel } from './components/ControlPanel';
import { CommandManager } from './components/CommandManager';
import { cn } from './lib/utils';
import { ScriptEditor } from './components/ScriptEditor';
import { ScriptService } from './services/ScriptService';
import { useAppConfig } from './hooks/useAppConfig';
import { PortSharingDialog } from './components/PortSharingDialog';
import { useSerialStore } from './store/serialStore';
import { HighlightManager } from './components/HighlightManager';
import { PortSidebar } from './components/PortSidebar';
import { DashboardView } from './components/DashboardView';
import { SplitView } from './components/SplitView';
import { useCommandFile } from './hooks/useCommandFile';
import { CommandMini } from './components/CommandMini';



const BATCH_UPDATE_INTERVAL = 100; // ms

function App() {
  const { config, updateSerialConfig, updateTerminalConfig, updateSendConfig, updateUiConfig, updateFilesConfig, updateScriptConfig, updateLayoutConfig, getPanesForMode, loaded } = useAppConfig();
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
    setActivePortId,
    updatePortConfig,
    removePort
  } = useSerialStore();

  const activePort = activePortId ? ports[activePortId] : null;

  // Load and Parse Commands File
  const { content: commandContent, setContent: setCommandContent, parsedCommands } = useCommandFile(config.files.commands.path);

  // Extract command strings for autocomplete (exclude scripts for now or include them?)
  // SplitView expects string[].
  const commandStrings = parsedCommands
    .filter(c => !c.isScript) // Filter out scripts for simple autocomplete? Or keep them? User said "commands file commands".
    .map(c => c.isHex ? `*${c.command}*` : c.command); // Format hex as *AA BB* so it sends correctly if SplitView supports it?
  // Wait, SplitView input sends text. If I put *AA BB*, will it be parsed as hex?
  // In CommandGrid execution: `executeCommand` handles hex parsing if `isHex` is true.
  // In SplitView `handleSend`:
  // `const data = new TextEncoder().encode(sendText + '\n');`
  // It sends as TEXT. It does NOT support Hex parsing like *AA BB*.
  // So if I autocomplete *AA BB*, it will send string "*AA BB*".
  // This might be a limitation of SplitView.
  // But user just asks for autocomplete.
  // I will provide the raw command strings.
  // If the user selects a hex command "AA BB", it sends "AA BB" as text?
  // Yes, SplitView currently seems to only support text send.
  // That's a separate issue. For now, just providing autocomplete strings.


  // Initialize Default Port from Config
  useEffect(() => {
    // If store is empty, init a default port from config
    if (loaded && Object.keys(ports).length === 0) {
      // Use config port_name or create a placeholder
      const defaultConfig = {
        ...serialConfig,
        port_name: serialConfig.port_name || 'COM1' // Default to COM1 if empty
      };
      initPort(defaultConfig);
    }
  }, [loaded, initPort, serialConfig, ports]);

  // Render State for Sidebar to manage smooth transition
  const [renderSidebar, setRenderSidebar] = useState(uiConfig.sidebarVisible);
  const mainContentRef = useRef<HTMLDivElement>(null);

  // Sync initial state
  useEffect(() => {
    if (!loaded) return;
    if (renderSidebar !== uiConfig.sidebarVisible) {
      setRenderSidebar(uiConfig.sidebarVisible);
    }
  }, [loaded]);

  // Main Transition Logic
  useEffect(() => {
    if (!loaded) return;
    if (uiConfig.sidebarVisible === renderSidebar) return;

    const transition = async () => {
      try {
        const appWindow = getCurrentWindow();
        const factor = await appWindow.scaleFactor();
        const sidebarW = uiConfig.sidebarWidth;
        const deltaPhysical = Math.round(sidebarW * factor);

        if (uiConfig.sidebarVisible) {
          // OPENING
          // 1. Lock Main Content Width immediately
          if (mainContentRef.current) {
            const width = mainContentRef.current.getBoundingClientRect().width;
            mainContentRef.current.style.flex = 'none';
            mainContentRef.current.style.width = `${width}px`;
          }

          // 2. Resize Window
          const size = await appWindow.innerSize();
          await appWindow.setSize(new PhysicalSize(size.width + deltaPhysical, size.height));

          // 3. Show Sidebar quickly
          setRenderSidebar(true);

          // 4. Unlock after window grow completes
          setTimeout(() => {
            if (mainContentRef.current) {
              mainContentRef.current.style.flex = '';
              mainContentRef.current.style.width = '';
            }
          }, 400); // 400ms buffer for OS/Window growth

        } else {
          // CLOSING
          // 1. Lock Main Content Width to prevent expansion
          if (mainContentRef.current) {
            const width = mainContentRef.current.getBoundingClientRect().width;
            mainContentRef.current.style.flex = 'none';
            mainContentRef.current.style.width = `${width}px`;
          }

          // 2. Hide Sidebar Immediately (DOM removal)
          // This creates a gap on the right because Main Content is locked
          setRenderSidebar(false);

          // 3. Resize Window
          const size = await appWindow.innerSize();
          await appWindow.setSize(new PhysicalSize(size.width - deltaPhysical, size.height));

          // 4. Unlock Main Content after window shrink + buffer
          setTimeout(() => {
            if (mainContentRef.current) {
              mainContentRef.current.style.flex = '';
              mainContentRef.current.style.width = '';
              mainContentRef.current.classList.add('flex-1');
            }
          }, 300);
        }
      } catch (err) {
        console.error('Transition failed:', err);
        // Fallback to sync state
        setRenderSidebar(uiConfig.sidebarVisible);
      }
    };

    transition();

  }, [uiConfig.sidebarVisible, loaded, uiConfig.sidebarWidth]); // Depend on Config changes



  // Initialize Default Port from Config
  useEffect(() => {
    // If store is empty, init a default port from config
    if (loaded && Object.keys(ports).length === 0) {
      // Use config port_name or create a placeholder
      const defaultConfig = {
        ...serialConfig,
        port_name: serialConfig.port_name || 'COM1' // Default to COM1 if empty
      };
      initPort(defaultConfig);
    }
  }, [loaded, initPort, serialConfig, ports]);

  const [showScriptEditor, setShowScriptEditor] = useState(false);
  const [showHighlightManager, setShowHighlightManager] = useState(false);
  const [showPortSharing, setShowPortSharing] = useState(false);

  // Use persistent UI config for collapse state
  const commandMiniCollapsed = uiConfig.commandMiniCollapsed;
  const setCommandMiniCollapsed = (collapsed: boolean) => updateUiConfig({ commandMiniCollapsed: collapsed });

  // Buffer for batch updates - Map<portId, LogData[]>
  const logBufferRef = useRef<Map<string, LogData[]>>(new Map());
  const batchTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const logIdCounterRef = useRef(0);
  // Ref to track latest ports state for SerialService.listen callback
  const portsRef = useRef(ports);

  // Sync ports to ref for SerialService.listen callback
  useEffect(() => {
    portsRef.current = ports;
  }, [ports]);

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

        // 检查端口是否连接，防止断开连接后处理残留数据
        const port = portsRef.current[portId];
        if (!port || !port.connected) {
          return;
        }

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
      // 只处理已连接端口的数据，防止断开连接后的残留数据被处理
      const port = portsRef.current[portId];
      if (!port || !port.connected) {
        return;
      }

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
      id: ++logIdCounterRef.current,
      timestamp: Date.now(),
      type,
      data: msg
    };

    if (!logBufferRef.current.has(portId)) {
      logBufferRef.current.set(portId, []);
    }
    logBufferRef.current.get(portId)?.push(newEntry);
  };

  const handleConnect = async (configOverride?: IpcSerialConfig, specificPortId?: string) => {
    let baseConfig = activePort?.config || serialConfig;
    if (specificPortId && ports[specificPortId]) {
      baseConfig = ports[specificPortId].config;
    }

    const configToUse = configOverride
      ? { ...serialConfig, ...configOverride, timeout: configOverride.timeout ?? serialConfig.timeout }
      : baseConfig;

    const targetPortId = specificPortId || configToUse.port_name;

    try {
      if (!targetPortId) return;

      if (!ports[targetPortId]) {
        initPort(configToUse);
      }
      setActivePortId(targetPortId);

      // 清理该端口的缓冲区，防止上次连接的残留数据出现在连接消息之前
      if (logBufferRef.current.has(targetPortId)) {
        logBufferRef.current.delete(targetPortId);
      }

      const isConnected = ports[targetPortId]?.connected;

      if (isConnected) {
        await SerialService.disconnect(targetPortId);
        // Wait for in-flight events and flush buffer before adding disconnect message
        await new Promise(resolve => setTimeout(resolve, 200));
        flushLogBuffer();
        // 额外等待和刷新，确保所有残留数据处理完成
        await new Promise(resolve => setTimeout(resolve, 50));
        flushLogBuffer();
        setConnected(targetPortId, false);

        // Add disconnect message atomically using addLogs to ensure proper ordering
        const disconnectLog: LogData = {
          id: ++logIdCounterRef.current,
          timestamp: Date.now(),
          type: 'SYS',
          data: "Disconnected"
        };
        addLogs(targetPortId, [disconnectLog]);

        // 断开后清理该端口的缓冲区
        if (logBufferRef.current.has(targetPortId)) {
          logBufferRef.current.delete(targetPortId);
        }
      }


      await SerialService.connect(configToUse);
      setConnected(targetPortId, true);
      updateTerminalConfig({ autoScroll: true });

      // Add connection message immediately to buffer
      addSystemLog(targetPortId, `Connected to ${configToUse.port_name} at ${configToUse.baud_rate}`, 'SYS');
      // 立即刷新缓冲区，确保连接消息先显示
      flushLogBuffer();
      // 短暂延迟后再允许数据接收
      await new Promise(resolve => setTimeout(resolve, 50));
    } catch (e: any) {
      console.error(e);
      addSystemLog(targetPortId, `Connection failed: ${e.toString()}`, 'ERR');
    }
  };

  const handleDisconnect = async (specificPortId?: string) => {
    const portIdToDisconnect = specificPortId || activePortId;
    if (!portIdToDisconnect || !ports[portIdToDisconnect]) return;

    try {
      await SerialService.disconnect(portIdToDisconnect);
      setConnected(portIdToDisconnect, false);

      await new Promise(resolve => setTimeout(resolve, 200));
      flushLogBuffer();
      // 额外等待和刷新，确保所有残留数据处理完成
      await new Promise(resolve => setTimeout(resolve, 50));
      flushLogBuffer();

      const disconnectLog: LogData = {
        id: ++logIdCounterRef.current,
        timestamp: Date.now(),
        type: 'SYS',
        data: "Disconnected"
      };
      addLogs(portIdToDisconnect, [disconnectLog]);

      // 断开后清理该端口的缓冲区
      if (logBufferRef.current.has(portIdToDisconnect)) {
        logBufferRef.current.delete(portIdToDisconnect);
      }

      // Only update autoScroll if we are disconnecting the active port
      if (portIdToDisconnect === activePortId) {
        setTimeout(() => {
          updateTerminalConfig({ autoScroll: false });
        }, 200);
      }
    } catch (e: any) {
      console.error(e);
      addSystemLog(portIdToDisconnect, `Disconnect failed: ${e.toString()}`, 'ERR');
    }
  };

  /* 
   * Handle Configuration Updates from ControlPanel
   * - If port_name changes: Switch Active Port (View)
   * - If other params change: Update active port config & Hot Reload if connected
   */
  const handleConfigUpdate = async (newConfig: IpcSerialConfig) => {
    // 1. Normalize and update global defaults
    const normalized: any = { ...newConfig, timeout: newConfig.timeout ?? 1000 };
    updateSerialConfig(normalized);

    // 2. Check for Port Switch
    if (activePortId && normalized.port_name !== activePortId) {
      const targetPortId = normalized.port_name;
      const prevPortId = activePortId;

      if (!ports[targetPortId]) {
        initPort(normalized);
      }
      setActivePortId(targetPortId);

      // Auto-cleanup unused ports: If previous port was not connected, remove it
      if (ports[prevPortId] && !ports[prevPortId].connected) {
        removePort(prevPortId);
        // 清理已移除端口的缓冲区
        if (logBufferRef.current.has(prevPortId)) {
          logBufferRef.current.delete(prevPortId);
        }
      }
      return;
    }

    // 3. Handle Configuration Update on Current Port
    if (activePortId) {
      // Update the specific port's state
      updatePortConfig(activePortId, normalized);

      // Hot-Reload if connected
      if (activePort?.connected) {
        try {
          addSystemLog(activePortId, `Reconfiguring port settings...`, 'SYS');
          await SerialService.disconnect(activePortId);
          flushLogBuffer(); // Flush legacy logs

          // Small delay to ensure port release
          await new Promise(r => setTimeout(r, 100));

          await SerialService.connect(normalized);
          setConnected(activePortId, true);
          addSystemLog(activePortId, `Reconfigured ${normalized.port_name}`, 'SYS');
        } catch (e: any) {
          console.error("Hot-reload failed", e);
          setConnected(activePortId, false);
          addSystemLog(activePortId, `Reconfiguration failed: ${e.toString()}`, 'ERR');
        }
      }
    }
  };

  const handleSendToPort = async (portId: string, data: Uint8Array | number[]) => {
    try {
      const processedData = ScriptService.runTxHook(data);
      await SerialService.send(portId, processedData);

      addLogs(portId, [{
        id: ++logIdCounterRef.current,
        timestamp: Date.now(),
        type: 'TX',
        data: processedData
      }]);
    } catch (e: any) {
      console.error(e);
      addSystemLog(portId, `Send failed: ${e.toString()}`, 'ERR');
    }
  };

  const handleSend = async (data: Uint8Array | number[]) => {
    if (!activePortId) return;
    await handleSendToPort(activePortId, data);
  };

  const handleClear = useCallback(() => {
    if (activePortId) clearLogs(activePortId);
  }, [activePortId, clearLogs]);

  const setLayoutMode = useCallback((mode: 'dashboard' | 'focus' | 'split1x2' | 'split2x2') => {
    updateLayoutConfig({ mode });
  }, [updateLayoutConfig]);

  const handleAddPort = () => {
    // 生成唯一端口名（如COM1, COM2...）
    const portNames = Object.keys(ports);
    let portNumber = 1;
    while (portNames.includes(`COM${portNumber}`)) {
      portNumber++;
    }
    const newPortName = `COM${portNumber}`;

    // 使用默认配置
    const newConfig = {
      ...serialConfig, // 来自useAppConfig的全局串口配置
      port_name: newPortName
    };

    // 创建串口
    initPort(newConfig);
    setActivePortId(newPortName);
    setLayoutMode('focus');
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
              onRemovePort={async (id) => {
                if (ports[id]?.connected) {
                  try {
                    await SerialService.disconnect(id);
                    setConnected(id, false);
                  } catch (e) {
                    console.error("Failed to disconnect before removing", e);
                  }
                }
                removePort(id);
                // 清理已移除端口的缓冲区
                if (logBufferRef.current.has(id)) {
                  logBufferRef.current.delete(id);
                }
              }}
            />
          ) : (layoutMode === 'split1x2' || layoutMode === 'split2x2') ? (
            <SplitView
              ports={ports}
              globalConfig={config.terminal}
              onClearLogs={clearLogs}
              savedPanes={getPanesForMode(config.layout, layoutMode)}
              onPanesChange={(panes) => updateLayoutConfig({ splitPanes: panes })}
              layoutMode={layoutMode}
              inputHistory={uiConfig.inputHistory || []}
              commands={commandStrings}
              commandContent={commandContent}
              setContent={setCommandContent}
              appendMode={config.send.appendMode}
              onSend={handleSendToPort}
              onConnect={(portId) => handleConnect(undefined, portId)}
              onDisconnect={(portId) => handleDisconnect(portId)}
              onLog={addSystemLog}
              onOpenPort={(portName) => {
                // Create port entry and auto-connect
                const newConfig = { ...serialConfig, port_name: portName };
                initPort(newConfig);
                // Auto-connect
                SerialService.connect(newConfig).then(() => {
                  setConnected(portName, true);
                }).catch((e) => {
                  console.error("Auto-connect failed:", e);
                });
              }}
              availableFiles={config.files.commands.list}
              filePath={config.files.commands.path}
              onFileChange={(path) => updateFilesConfig({
                commands: {
                  ...config.files.commands,
                  path
                }
              })}
              highlightRules={config.highlights?.rules}
            />
          ) : (
            // Focus Mode (Standard View)
            <div className="flex flex-col h-full overflow-hidden relative">
              <div className="flex-1 flex min-h-0 relative">

                <div className="flex-1 flex flex-col min-w-0" ref={mainContentRef}>
                  <div className="flex-1 min-h-0 relative">
                    <div className="absolute inset-0 p-2 pb-0">
                      <div className="h-full border border-border/40 rounded-md overflow-hidden shadow-inner bg-white relative">
                        {activePortId ? (
                          <TerminalContainer
                            key={`terminal-${activePortId}`}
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
                            highlightRules={config.highlights?.rules.filter(r => r.scope === 'global' || (activePortId && r.scope === activePortId))}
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



                  {/* Mini Command Bar - Banner Style with Collapsible Logic */}
                  {activePortId && (
                    <div className="px-2 pb-1 transition-all duration-300 ease-in-out relative group/mini">
                      {/* Resize Handle - Top of Mini */}
                      {!commandMiniCollapsed && (
                        <div
                          className="absolute top-0 left-0 right-0 h-1 z-30 cursor-ns-resize hover:bg-primary/50"
                          onPointerDown={(e) => {
                            e.preventDefault();
                            const handle = e.currentTarget;
                            handle.setPointerCapture(e.pointerId);

                            const startY = e.clientY;
                            const startHeight = uiConfig.commandMiniHeight || 120;
                            // Get the content container (sibling) to update directly
                            const container = e.currentTarget.nextElementSibling as HTMLElement;

                            const handlePointerMove = (moveEvent: PointerEvent) => {
                              const delta = startY - moveEvent.clientY;
                              const newHeight = Math.max(35, Math.min(600, startHeight + delta));

                              if (container) {
                                // Disable transition for instant resizing
                                container.style.transition = 'none';
                                container.style.maxHeight = `${newHeight}px`;
                              }
                            };

                            const handlePointerUp = (upEvent: PointerEvent) => {
                              handle.releasePointerCapture(upEvent.pointerId);
                              handle.removeEventListener('pointermove', handlePointerMove as any);
                              handle.removeEventListener('pointerup', handlePointerUp as any);

                              document.body.style.cursor = '';
                              document.body.style.userSelect = '';

                              if (container) {
                                container.style.transition = '';
                              }

                              const delta = startY - upEvent.clientY;
                              const finalHeight = Math.max(35, Math.min(600, startHeight + delta));
                              updateUiConfig({ commandMiniHeight: finalHeight });
                            };

                            handle.addEventListener('pointermove', handlePointerMove as any);
                            handle.addEventListener('pointerup', handlePointerUp as any);

                            document.body.style.cursor = 'ns-resize';
                            document.body.style.userSelect = 'none';
                          }}
                        />
                      )}

                      <div
                        style={{ maxHeight: commandMiniCollapsed ? 0 : (uiConfig.commandMiniHeight || 120) }}
                        className={cn(
                          "overflow-hidden transition-all duration-300 ease-in-out origin-bottom",
                          commandMiniCollapsed ? "opacity-0 scale-y-95" : "opacity-100 scale-y-100"
                        )}
                      >
                        <CommandMini
                          content={commandContent}
                          setContent={setCommandContent}
                          onSend={handleSend}
                          onLog={(msg) => activePortId && addSystemLog(activePortId, msg, 'SYS')}
                          connected={connected}
                          appendMode={config.send.appendMode}
                          onClose={!uiConfig.sidebarVisible ? () => {
                            updateUiConfig({ sidebarVisible: true });
                          } : undefined}

                          // File Switching
                          filePath={config.files.commands.path}
                          availableFiles={config.files.commands.list}
                          onFileChange={(path) => updateFilesConfig({
                            commands: {
                              ...config.files.commands,
                              path
                            }
                          })}
                        />
                      </div>
                    </div>
                  )}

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
                        onOpenHighlightManager={() => setShowHighlightManager(true)}
                        ui={uiConfig}
                        onUiUpdate={updateUiConfig}
                        terminalConfig={config.terminal}
                        onTerminalConfigChange={updateTerminalConfig}

                        // Mini Toggle Props
                        showMiniToggle={true}
                        isMiniCollapsed={commandMiniCollapsed}
                        onMiniCollapse={setCommandMiniCollapsed}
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
                  <HighlightManager
                    isOpen={showHighlightManager}
                    onClose={() => setShowHighlightManager(false)}
                  />
                </div>

                <div
                  className={cn(
                    "w-1 bg-border/50 hover:bg-primary/50 cursor-col-resize z-20 flex items-center justify-center transition-colors touch-none",
                    !renderSidebar && "hidden"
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
                  style={{ width: renderSidebar ? uiConfig.sidebarWidth : 0 }}
                  className={cn(
                    "border-l border-border bg-background flex flex-col",
                    !renderSidebar && "overflow-hidden border-l-0"
                  )}
                >
                  <div className="flex-1 p-2 pb-0 relative min-h-0 animate-in fade-in duration-300">
                    <CommandManager
                      onSend={handleSend}
                      onLog={(msg) => activePortId && addSystemLog(activePortId, msg, 'SYS')}
                      connected={connected}
                      filePath={config.files.commands.path}
                      onFilePathChange={(path) => updateFilesConfig({
                        commands: {
                          ...config.files.commands,
                          path
                        }
                      })}
                      content={commandContent}
                      setContent={setCommandContent}

                      onMiniToggle={() => {
                        updateUiConfig({
                          commandMiniVisible: true, // Legacy flag, keep it true just in case
                          sidebarVisible: false
                        });
                        setCommandMiniCollapsed(false); // Ensure mini is expanded
                      }}
                      appendMode={uiConfig.commandAppendMode}
                      setAppendMode={(mode) => updateUiConfig({ commandAppendMode: mode })}

                      availableFiles={config.files.commands.list}
                      onFileAdded={(path) => {
                        const list = config.files.commands.list || [];
                        if (!list.includes(path)) {
                          updateFilesConfig({
                            commands: {
                              path,
                              list: [...list, path]
                            }
                          });
                        } else {
                          updateFilesConfig({
                            commands: {
                              ...config.files.commands,
                              path
                            }
                          });
                        }
                      }}
                      onFileRemoved={(path) => {
                        const list = config.files.commands.list || [];
                        const newList = list.filter(p => p !== path);
                        // If we removed the current path, switch to the first available, or empty string if none
                        let newPath = config.files.commands.path;
                        if (path === newPath) {
                          newPath = newList.length > 0 ? newList[0] : '';
                        }
                        updateFilesConfig({
                          commands: {
                            path: newPath,
                            list: newList
                          }
                        });
                      }}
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

          {/* ConnectionDialog removed - + button now directly creates port with default config
            <ConnectionDialog
              isOpen={false}
              onClose={() => {}}
              onConnect={(cfg) => { handleConnect(cfg); }}
              defaultConfig={serialConfig}
            /> */}

        </div>
      </div>
    </Layout>

  );
}

export default App;
