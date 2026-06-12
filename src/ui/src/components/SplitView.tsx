import { useState, useEffect, useRef, useCallback } from 'react';
import { PortState } from '../store/serialStore';
import { TerminalContainer } from './Terminal/TerminalContainer';
import { TerminalConfig, SplitPaneConfig, HighlightRule } from '../hooks/useAppConfig';
import { ChevronDown, Send, Plus, RefreshCw, ChevronUp, Link, Link2Off } from 'lucide-react';
import { cn } from '../lib/utils';
import { SerialService, SerialPortInfo } from '../services/ipc';
import { CommandInput, AutocompleteItem } from './CommandInput';
import { CommandMini } from './CommandMini';
import { useI18n } from '../i18n/hooks';
import type { SavedCommand } from '../lib/command-utils';
import { encodeSavedCommand, encodeTextPayload } from '../lib/commandEncoding';

interface SplitViewProps {
    ports: Record<string, PortState>;
    globalConfig: TerminalConfig;
    onSend?: (portId: string, data: Uint8Array) => void;
    onClearLogs?: (portId: string) => void;
    savedPanes?: SplitPaneConfig[];
    onPanesChange?: (panes: SplitPaneConfig[]) => void;
    commands?: SavedCommand[];
    commandContent?: string;
    setContent?: (val: string) => void;
    appendMode?: 'None' | 'CR' | 'LF' | 'CRLF';
    inputHistory?: string[];
    // Callback to create and connect a new port
    onOpenPort?: (portName: string) => void;
    onLog?: (portId: string, msg: string, type: 'SYS' | 'ERR') => void;
    // Layout mode for determining grid layout
    layoutMode?: 'split1x2' | 'split2x2';

    // Command File Props
    availableFiles?: string[];
    filePath?: string;
    onFileChange?: (path: string) => void;

    // Connection Control
    // Connection Control
    onConnect?: (portId: string) => void;
    onDisconnect?: (portId: string) => void;
    highlightRules?: HighlightRule[];
}

interface SplitPaneState {
    portId: string | null;
    inputValue: string;
    selectedSuggestion: AutocompleteItem | null;
    localConfig: TerminalConfig;
    miniVisible: boolean;
    miniCollapsed: boolean;
    miniHeight: number;
}

export function SplitView({
    ports,
    globalConfig,
    onSend,
    onClearLogs,
    savedPanes,
    onPanesChange,
    commands = [],
    commandContent = '',
    setContent,
    appendMode = 'None',
    inputHistory = [],
    onOpenPort,
    onLog,
    layoutMode = 'split2x2',
    availableFiles,
    filePath,
    onFileChange,
    onConnect,
    onDisconnect,
    highlightRules
}: SplitViewProps) {
    const { t } = useI18n();
    const openPortIds = Object.keys(ports);

    // Available serial ports from system
    const [availablePorts, setAvailablePorts] = useState<SerialPortInfo[]>([]);
    const [loadingPorts, setLoadingPorts] = useState(false);

    // Fetch available ports on mount
    useEffect(() => {
        refreshPorts();
    }, []);

    const refreshPorts = async () => {
        setLoadingPorts(true);
        try {
            const portList = await SerialService.getPorts();
            setAvailablePorts(portList);
        } catch (e) {
            console.error(t('components:SplitView.errors.failedToGetPorts'), e);
        } finally {
            setLoadingPorts(false);
        }
    };

    // Build suggestions from commands and history
    const commandLookup = new Map(commands.map((cmd) => [cmd.id, cmd]));
    const suggestions: AutocompleteItem[] = [
        ...commands
            .filter(cmd => !cmd.isScript)
            .map((cmd) => ({ id: cmd.id, text: cmd.command, type: 'command' as const, isHex: cmd.isHex })),
        ...inputHistory.map((h, i) => ({ id: `his-${i}`, text: h, type: 'history' as const }))
    ];

    const createDefaultConfig = useCallback((): TerminalConfig => ({
        ...globalConfig,
        autoScroll: true
    }), [globalConfig]);

    const [panes, setPanes] = useState<SplitPaneState[]>(() => {
        const initial: SplitPaneState[] = [];
        const initialPorts = savedPanes || [];

        // Determine default pane count based on layout mode
        const defaultPaneCount = layoutMode === 'split1x2' ? 2 : 4;
        const paneCount = initialPorts.length > 0 ? initialPorts.length : defaultPaneCount;

        for (let i = 0; i < paneCount; i++) {
            initial.push({
                portId: initialPorts[i]?.portId || null,
                inputValue: '',
                selectedSuggestion: null,
                localConfig: initialPorts[i]?.config || createDefaultConfig(),
                miniVisible: initialPorts[i]?.commandMiniVisible ?? false, // 与保存的配置默认值一致
                miniCollapsed: initialPorts[i]?.commandMiniCollapsed ?? false, // 与保存的配置默认值一致
                miniHeight: initialPorts[i]?.commandMiniHeight || 120
            });
        }
        return initial;
    });

    // Track last saved panes to avoid infinite loop
    const lastSavedPanesRef = useRef<string>('');
    // Track previous savedPanes from parent to avoid unnecessary updates
    const prevSavedPanesRef = useRef<string>('');

    useEffect(() => {
        if (onPanesChange) {
            const simplified: SplitPaneConfig[] = panes.map(p => ({
                portId: p.portId,
                config: p.localConfig,
                commandMiniVisible: p.miniVisible,
                commandMiniCollapsed: p.miniCollapsed,
                commandMiniHeight: p.miniHeight
            }));

            // Only call onPanesChange if data actually changed
            const serialized = JSON.stringify(simplified);
            if (serialized !== lastSavedPanesRef.current) {
                lastSavedPanesRef.current = serialized;
                onPanesChange(simplified);
            }
        }
    }, [panes, onPanesChange]);

    // Automatically create instances for selected ports if they don't exist
    useEffect(() => {
        panes.forEach(pane => {
            if (pane.portId && !ports[pane.portId] && onOpenPort) {
                onOpenPort(pane.portId);
            }
        });
    }, [panes, ports, onOpenPort]);

    // Sync savedPanes from parent to internal panes state
    useEffect(() => {
        if (!savedPanes) return;

        const serialized = JSON.stringify(savedPanes);
        if (serialized === prevSavedPanesRef.current) return;
        prevSavedPanesRef.current = serialized;

        // Convert savedPanes to panes format
        const newPanes: SplitPaneState[] = savedPanes.map(p => ({
            portId: p.portId || null,
            inputValue: '',
            selectedSuggestion: null,
            localConfig: p.config || createDefaultConfig(),
            miniVisible: p.commandMiniVisible ?? false, // 与保存的配置默认值一致
            miniCollapsed: p.commandMiniCollapsed ?? false, // 与保存的配置默认值一致
            miniHeight: p.commandMiniHeight || 120
        }));

        setPanes(newPanes);
    }, [savedPanes, createDefaultConfig]); // 移除'panes'依赖

    const updatePane = (index: number, updates: Partial<SplitPaneState>) => {
        setPanes(prev => {
            const next = [...prev];
            next[index] = { ...next[index], ...updates };
            return next;
        });
    };

    const handlePortSelect = (index: number, portName: string | null) => {
        updatePane(index, { portId: portName });

        // If port is not yet opened, open it
        if (portName && !ports[portName] && onOpenPort) {
            onOpenPort(portName);
        }
    };

    const updatePaneConfig = (index: number, configUpdates: Partial<TerminalConfig>) => {
        setPanes(prev => {
            const next = [...prev];
            next[index] = {
                ...next[index],
                localConfig: { ...next[index].localConfig, ...configUpdates }
            };
            return next;
        });
    };

    const addPane = () => {
        const maxPanes = layoutMode === 'split1x2' ? 2 : 4;
        if (panes.length >= maxPanes) return;
        setPanes(prev => [...prev, {
            portId: null,
            inputValue: '',
            selectedSuggestion: null,
            localConfig: createDefaultConfig(),
            miniVisible: false, // 与保存的配置默认值一致
            miniCollapsed: false, // 与保存的配置默认值一致
            miniHeight: 120
        }]);
    };

    const handleSend = async (index: number, text?: string) => {
        const pane = panes[index];
        const sendText = text || pane.inputValue;
        if (!pane.portId || !sendText.trim()) return;

        const port = ports[pane.portId];
        if (!port?.connected) return;

        const selectedCommand = pane.selectedSuggestion?.type === 'command'
            && pane.selectedSuggestion.text === sendText
            ? commandLookup.get(pane.selectedSuggestion.id)
            : undefined;

        const data = selectedCommand
            ? encodeSavedCommand(selectedCommand, appendMode)
            : encodeTextPayload(sendText, appendMode);

        if (onSend) {
            onSend(pane.portId, data);
        } else {
            await SerialService.send(pane.portId, data);
        }

        updatePane(index, { inputValue: '' });
    };

    const getGridClass = (mode: 'split1x2' | 'split2x2') => {
        switch (mode) {
            case 'split1x2':
                return 'grid-cols-2 grid-rows-1'; // 1行2列布局
            case 'split2x2':
                return 'grid-cols-2 grid-rows-2'; // 2x2布局
            default:
                return 'grid-cols-2 grid-rows-1'; // 默认
        }
    };
    const gridClass = getGridClass(layoutMode);

    // Combine available ports with opened ports for the selector
    const allPortNames = new Set([
        ...availablePorts.map(p => p.port_name),
        ...openPortIds
    ]);

    return (
        <div className={cn("flex-1 grid h-full overflow-hidden", gridClass)} style={{ gap: '3px', background: '#6b7280' }}>
            {panes.map((pane, index) => {
                const port = pane.portId ? ports[pane.portId] : null;

                return (
                    <div key={index} className="flex flex-col bg-background overflow-hidden min-h-0">
                        <div className="flex-1 min-h-0 relative flex flex-col">
                            {/* Terminal Area */}
                            <div className="flex-1 min-h-0 relative">
                                {port ? (
                                    <TerminalContainer
                                        key={`terminal-${pane.portId}-${index}`}
                                        logs={port.logs}
                                        setLogs={() => { }}
                                        onClear={() => pane.portId && onClearLogs?.(pane.portId)}
                                        config={pane.localConfig}
                                        onConfigChange={(updates) => updatePaneConfig(index, updates)}
                                        highlightRules={highlightRules?.filter(r => r.scope === 'global' || r.scope === pane.portId)}
                                    />
                                ) : (
                                    <div className="absolute inset-0 flex items-center justify-center text-muted-foreground text-sm bg-muted/10 flex-col gap-2">
                                        {pane.portId ? (
                                            <span>{t('components:SplitView.status.openingPort', { portId: pane.portId })}</span>
                                        ) : (
                                            <span>{t('components:SplitView.status.selectPortBelow')}</span>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Command Mini Area */}
                            {port && (
                                <div className="px-1 bg-muted/10 border-t border-border/40 relative group/mini">
                                    {/* Resize Handle - Top of Mini */}
                                    {!pane.miniCollapsed && (
                                        <div
                                            className="absolute top-0 left-0 right-0 h-1 z-30 cursor-ns-resize hover:bg-primary/50"
                                            onPointerDown={(e) => {
                                                e.preventDefault();
                                                const handle = e.currentTarget;
                                                handle.setPointerCapture(e.pointerId);

                                                const startY = e.clientY;
                                                const startHeight = pane.miniHeight || 120;
                                                const container = e.currentTarget.nextElementSibling as HTMLElement;

                                                const handlePointerMove = (moveEvent: PointerEvent) => {
                                                    const delta = startY - moveEvent.clientY;
                                                    const newHeight = Math.max(35, Math.min(600, startHeight + delta));
                                                    if (container) {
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
                                                    updatePane(index, { miniHeight: finalHeight });
                                                };

                                                handle.addEventListener('pointermove', handlePointerMove as any);
                                                handle.addEventListener('pointerup', handlePointerUp as any);

                                                document.body.style.cursor = 'ns-resize';
                                                document.body.style.userSelect = 'none';
                                            }}
                                        />
                                    )}

                                    <div
                                        style={{ maxHeight: pane.miniCollapsed ? 0 : (pane.miniHeight || 120) }}
                                        className={cn(
                                            "overflow-hidden transition-all duration-300 ease-in-out origin-bottom",
                                            pane.miniCollapsed ? "opacity-0 scale-y-95" : "opacity-100 scale-y-100"
                                        )}
                                    >
                                        <CommandMini
                                            content={commandContent}
                                            onSend={(data) => pane.portId && onSend?.(pane.portId, new Uint8Array(data))}
                                            onLog={(msg) => pane.portId && onLog?.(pane.portId, msg, 'SYS')}
                                            connected={port.connected}
                                            appendMode={appendMode}
                                            setContent={setContent}
                                            availableFiles={availableFiles}
                                            filePath={filePath}
                                            onFileChange={onFileChange}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Bottom Toolbar */}
                        <div className="flex items-center gap-1.5 p-1.5 border-t border-border bg-muted/30 shrink-0 relative group/panel">
                            {/* Toggle Handle (Consistent with Focus view) */}
                            {port && (
                                <div className="absolute left-1/2 -top-[1px] -translate-x-1/2 z-20 flex items-start gap-1 p-0">
                                    <button
                                        onClick={() => updatePane(index, { miniCollapsed: !pane.miniCollapsed })}
                                        className={cn(
                                            "h-4 flex items-center justify-center rounded-b-md shadow-sm border border-t-0 border-border/60 transition-all",
                                            "bg-background/95 hover:bg-accent cursor-pointer group/handle",
                                            !pane.miniCollapsed ? "w-12 bg-primary/5 hover:bg-primary/10 border-primary/20" : "w-12"
                                        )}
                                        title={pane.miniCollapsed ? t('components:SplitView.tooltips.showShortcuts') : t('components:SplitView.tooltips.hideShortcuts')}
                                    >
                                        {pane.miniCollapsed ? (
                                            <ChevronUp className="w-3 h-3 text-muted-foreground/70 group-hover/handle:text-primary transition-colors" />
                                        ) : (
                                            <ChevronDown className="w-3 h-3 text-muted-foreground/70 group-hover/handle:text-primary transition-colors" />
                                        )}
                                    </button>
                                </div>
                            )}

                            <div className="shrink-0 flex items-center gap-1">
                                <div className="relative">
                                    <select
                                        value={pane.portId || ''}
                                        onChange={(e) => handlePortSelect(index, e.target.value || null)}
                                        className="h-7 pl-2 pr-6 text-xs border border-border rounded bg-background appearance-none cursor-pointer hover:bg-accent/50 font-mono"
                                    >
                                        <option value="">{t('components:SplitView.selectOptions.dashDash')}</option>
                                        {Array.from(allPortNames).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })).map(name => {
                                            const isOpen = !!ports[name];
                                            const isConnected = ports[name]?.connected;
                                            return (
                                                <option key={name} value={name}>
                                                    {name} {isConnected ? '●' : isOpen ? '○' : ''}
                                                </option>
                                            );
                                        })}
                                    </select>
                                    <ChevronDown className="w-3 h-3 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-muted-foreground" />
                                </div>
                                <button
                                    onClick={refreshPorts}
                                    className="h-7 w-7 flex items-center justify-center hover:bg-accent rounded border border-border bg-background"
                                    title={t('components:SplitView.tooltips.refreshPorts')}
                                >
                                    <RefreshCw className={cn("w-3 h-3", loadingPorts && "animate-spin")} />
                                </button>
                                <button
                                    onClick={() => {
                                        if (!pane.portId) return;
                                        if (port?.connected) {
                                            onDisconnect?.(pane.portId);
                                        } else {
                                            onConnect?.(pane.portId);
                                        }
                                    }}
                                    disabled={!pane.portId}
                                    className={cn(
                                        "h-7 w-7 flex items-center justify-center rounded transition-all shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring border",
                                        !pane.portId
                                            ? "opacity-50 cursor-not-allowed bg-muted text-muted-foreground border-border/50"
                                            : port?.connected
                                                ? "bg-background border-green-500/50 text-green-600 hover:bg-green-50 dark:hover:bg-green-950/30 shadow-sm"
                                                : "bg-background border-border text-muted-foreground hover:bg-accent hover:text-foreground shadow-sm"
                                    )}
                                    title={port?.connected ? t('components:ControlPanel.disconnect') : t('components:ControlPanel.connect')}
                                >
                                    {port?.connected ? <Link className="w-3.5 h-3.5" /> : <Link2Off className="w-3.5 h-3.5" />}
                                </button>
                            </div>

                            <CommandInput
                                value={pane.inputValue}
                                onChange={(val) => updatePane(index, { inputValue: val, selectedSuggestion: null })}
                                onSend={(val) => handleSend(index, val)}
                                onSelectSuggestion={(item) => updatePane(index, { selectedSuggestion: item })}
                                disabled={!port?.connected}
                                suggestions={suggestions}
                                placeholder="Send..."
                            />

                            <button
                                onClick={() => handleSend(index)}
                                disabled={!port?.connected || !pane.inputValue.trim()}
                                className="h-7 px-2 bg-primary text-primary-foreground rounded text-xs font-medium disabled:opacity-50 flex items-center gap-1 shrink-0"
                            >
                                <Send className="w-3 h-3" />
                            </button>
                        </div>
                    </div>
                );
            })}

            {
                ((layoutMode === 'split1x2' && panes.length < 2) || (layoutMode === 'split2x2' && panes.length < 4)) && (
                    <button
                        onClick={addPane}
                        className="flex items-center justify-center bg-background hover:bg-accent/50 text-muted-foreground hover:text-primary transition-colors"
                    >
                        <Plus className="w-5 h-5 mr-1" /> Add
                    </button>
                )
            }
        </div >
    );
}
