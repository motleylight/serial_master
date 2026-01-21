import { useState, KeyboardEvent, useEffect } from 'react';
import { PortState } from '../store/serialStore';
import { TerminalContainer } from './Terminal/TerminalContainer';
import { TerminalConfig } from '../hooks/useAppConfig';
import { ChevronDown, Send, Plus } from 'lucide-react';
import { cn } from '../lib/utils';
import { SerialService } from '../services/ipc';

interface SplitViewProps {
    ports: Record<string, PortState>;
    globalConfig: TerminalConfig;
    onSend?: (portId: string, data: Uint8Array) => void;
    onClearLogs?: (portId: string) => void;
    // Persisted pane config
    savedPanes?: { portId: string | null }[];
    onPanesChange?: (panes: { portId: string | null }[]) => void;
}

interface SplitPaneState {
    portId: string | null;
    inputValue: string;
    localConfig: TerminalConfig;
}

export function SplitView({ ports, globalConfig, onSend, onClearLogs, savedPanes, onPanesChange }: SplitViewProps) {
    const portIds = Object.keys(ports);

    const createDefaultConfig = (): TerminalConfig => ({
        ...globalConfig,
        autoScroll: true
    });

    // Initialize from saved panes or defaults
    const [panes, setPanes] = useState<SplitPaneState[]>(() => {
        const initial: SplitPaneState[] = [];
        const initialPorts = savedPanes || [];

        for (let i = 0; i < Math.max(2, initialPorts.length); i++) {
            initial.push({
                portId: initialPorts[i]?.portId || null,
                inputValue: '',
                localConfig: createDefaultConfig()
            });
        }
        return initial;
    });

    // Sync pane port selections to parent for persistence
    useEffect(() => {
        if (onPanesChange) {
            const simplified = panes.map(p => ({ portId: p.portId }));
            onPanesChange(simplified);
        }
    }, [panes.map(p => p.portId).join(',')]); // Only when port selections change

    const updatePane = (index: number, updates: Partial<SplitPaneState>) => {
        setPanes(prev => {
            const next = [...prev];
            next[index] = { ...next[index], ...updates };
            return next;
        });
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

    const handleSend = async (index: number) => {
        const pane = panes[index];
        if (!pane.portId || !pane.inputValue.trim()) return;

        const port = ports[pane.portId];
        if (!port?.connected) return;

        const data = new TextEncoder().encode(pane.inputValue + '\n');

        if (onSend) {
            onSend(pane.portId, data);
        } else {
            await SerialService.send(pane.portId, data);
        }

        updatePane(index, { inputValue: '' });
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>, index: number) => {
        if (e.key === 'Enter') {
            handleSend(index);
        }
    };

    const gridClass = panes.length <= 2
        ? 'grid-cols-2 grid-rows-1'
        : 'grid-cols-2 grid-rows-2';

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
                                    <span>Select a port below</span>
                                </div>
                            )}
                        </div>

                        <div className="flex items-center gap-1.5 p-1.5 border-t border-border bg-muted/30 shrink-0">
                            <div className="relative shrink-0">
                                <select
                                    value={pane.portId || ''}
                                    onChange={(e) => updatePane(index, { portId: e.target.value || null })}
                                    className="h-7 pl-2 pr-5 text-xs border border-border rounded bg-background appearance-none cursor-pointer hover:bg-accent/50 font-mono"
                                >
                                    <option value="">--</option>
                                    {portIds.map(id => (
                                        <option key={id} value={id}>
                                            {id} {ports[id]?.connected ? '●' : ''}
                                        </option>
                                    ))}
                                </select>
                                <ChevronDown className="w-3 h-3 absolute right-1 top-1/2 -translate-y-1/2 pointer-events-none text-muted-foreground" />
                            </div>

                            <input
                                type="text"
                                value={pane.inputValue}
                                onChange={(e) => updatePane(index, { inputValue: e.target.value })}
                                onKeyDown={(e) => handleKeyDown(e, index)}
                                placeholder="Send..."
                                disabled={!port?.connected}
                                className="flex-1 h-7 px-2 text-xs border border-border rounded bg-background disabled:opacity-50 disabled:cursor-not-allowed min-w-0"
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
