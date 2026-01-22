import { useState, useEffect, useRef } from 'react';
import { PortState } from '../store/serialStore';
import { TerminalContainer } from './Terminal/TerminalContainer';
import { TerminalConfig, SplitPaneConfig } from '../hooks/useAppConfig';
import { ChevronDown, Send, Plus, RefreshCw } from 'lucide-react';
import { cn } from '../lib/utils';
import { SerialService, SerialPortInfo } from '../services/ipc';
import { CommandInput, AutocompleteItem } from './CommandInput';

interface SplitViewProps {
    ports: Record<string, PortState>;
    globalConfig: TerminalConfig;
    onSend?: (portId: string, data: Uint8Array) => void;
    onClearLogs?: (portId: string) => void;
    savedPanes?: SplitPaneConfig[];
    onPanesChange?: (panes: SplitPaneConfig[]) => void;
    commands?: string[];
    inputHistory?: string[];
    // Callback to create and connect a new port
    onOpenPort?: (portName: string) => void;
}

interface SplitPaneState {
    portId: string | null;
    inputValue: string;
    localConfig: TerminalConfig;
}

export function SplitView({
    ports,
    globalConfig,
    onSend,
    onClearLogs,
    savedPanes,
    onPanesChange,
    commands = [],
    inputHistory = [],
    onOpenPort
}: SplitViewProps) {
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
            console.error("Failed to get ports:", e);
        } finally {
            setLoadingPorts(false);
        }
    };

    // Build suggestions from commands and history
    const suggestions: AutocompleteItem[] = [
        ...commands.map((cmd, i) => ({ id: `cmd-${i}`, text: cmd, type: 'command' as const })),
        ...inputHistory.map((h, i) => ({ id: `his-${i}`, text: h, type: 'history' as const }))
    ];

    const createDefaultConfig = (): TerminalConfig => ({
        ...globalConfig,
        autoScroll: true
    });

    const [panes, setPanes] = useState<SplitPaneState[]>(() => {
        const initial: SplitPaneState[] = [];
        const initialPorts = savedPanes || [];

        for (let i = 0; i < Math.max(2, initialPorts.length); i++) {
            initial.push({
                portId: initialPorts[i]?.portId || null,
                inputValue: '',
                localConfig: initialPorts[i]?.config || createDefaultConfig()
            });
        }
        return initial;
    });

    // Track last saved panes to avoid infinite loop
    const lastSavedPanesRef = useRef<string>('');

    useEffect(() => {
        if (onPanesChange) {
            const simplified: SplitPaneConfig[] = panes.map(p => ({
                portId: p.portId,
                config: p.localConfig
            }));

            // Only call onPanesChange if data actually changed
            const serialized = JSON.stringify(simplified);
            if (serialized !== lastSavedPanesRef.current) {
                lastSavedPanesRef.current = serialized;
                onPanesChange(simplified);
            }
        }
    }, [panes, onPanesChange]);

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
        if (panes.length >= 4) return;
        setPanes(prev => [...prev, {
            portId: null,
            inputValue: '',
            localConfig: createDefaultConfig()
        }]);
    };

    const handleSend = async (index: number, text?: string) => {
        const pane = panes[index];
        const sendText = text || pane.inputValue;
        if (!pane.portId || !sendText.trim()) return;

        const port = ports[pane.portId];
        if (!port?.connected) return;

        const data = new TextEncoder().encode(sendText + '\n');

        if (onSend) {
            onSend(pane.portId, data);
        } else {
            await SerialService.send(pane.portId, data);
        }

        updatePane(index, { inputValue: '' });
    };

    const gridClass = panes.length <= 2
        ? 'grid-cols-2 grid-rows-1'
        : 'grid-cols-2 grid-rows-2';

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
                        <div className="flex-1 min-h-0 relative">
                            {port ? (
                                <TerminalContainer
                                    logs={port.logs}
                                    setLogs={() => { }}
                                    onClear={() => pane.portId && onClearLogs?.(pane.portId)}
                                    config={pane.localConfig}
                                    onConfigChange={(updates) => updatePaneConfig(index, updates)}
                                />
                            ) : (
                                <div className="absolute inset-0 flex items-center justify-center text-muted-foreground text-sm bg-muted/10 flex-col gap-2">
                                    {pane.portId ? (
                                        <span>Opening {pane.portId}...</span>
                                    ) : (
                                        <span>Select a port below</span>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="flex items-center gap-1.5 p-1.5 border-t border-border bg-muted/30 shrink-0">
                            <div className="relative shrink-0 flex items-center gap-1">
                                <select
                                    value={pane.portId || ''}
                                    onChange={(e) => handlePortSelect(index, e.target.value || null)}
                                    className="h-7 pl-2 pr-5 text-xs border border-border rounded bg-background appearance-none cursor-pointer hover:bg-accent/50 font-mono"
                                >
                                    <option value="">--</option>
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
                                <ChevronDown className="w-3 h-3 absolute right-6 top-1/2 -translate-y-1/2 pointer-events-none text-muted-foreground" />
                                <button
                                    onClick={refreshPorts}
                                    className="h-6 w-6 flex items-center justify-center hover:bg-accent rounded"
                                    title="Refresh Ports"
                                >
                                    <RefreshCw className={cn("w-3 h-3", loadingPorts && "animate-spin")} />
                                </button>
                            </div>

                            <CommandInput
                                value={pane.inputValue}
                                onChange={(val) => updatePane(index, { inputValue: val })}
                                onSend={(val) => handleSend(index, val)}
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

            {panes.length < 4 && (
                <button
                    onClick={addPane}
                    className="flex items-center justify-center bg-background hover:bg-accent/50 text-muted-foreground hover:text-primary transition-colors"
                >
                    <Plus className="w-5 h-5 mr-1" /> Add
                </button>
            )}
        </div>
    );
}
