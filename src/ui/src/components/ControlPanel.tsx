import { useState, useEffect, KeyboardEvent, useRef } from "react";
import { SerialService, SerialConfig, SerialPortInfo } from "../services/ipc";
import { cn } from "../lib/utils";
import { RefreshCw, Link, Link2Off, Send, ChevronDown, ChevronUp, X, Maximize2, Highlighter, Workflow, MoreHorizontal } from "lucide-react";
import { HexSwitch } from "./ui/HexSwitch";
import { PortSelect } from "./ui/PortSelect";
import { PortSharingToggle } from "./PortSharingToggle";
import { SendConfig, UiConfig } from "../hooks/useAppConfig";
import { ScriptService } from "../services/ScriptService";
import { useI18n } from "../i18n/hooks";

import { TerminalConfig } from "../hooks/useAppConfig";

interface ControlPanelProps {
    config: SerialConfig;
    setConfig: (config: SerialConfig) => void;
    connected: boolean;
    onConnect: () => void;
    onDisconnect: () => void;
    onSend: (data: Uint8Array | number[]) => void;
    onOpenScripting: () => void;
    onOpenPortSharing: () => void;
    onOpenHighlightManager: () => void;
    sendConfig: SendConfig;
    onSendConfigChange: (config: Partial<SendConfig>) => void;
    ui: UiConfig;
    onUiUpdate: (updates: Partial<UiConfig>) => void;
    terminalConfig: TerminalConfig;
    onTerminalConfigChange: (config: Partial<TerminalConfig>) => void;
    showMiniToggle?: boolean;
    isMiniCollapsed?: boolean;
    onMiniCollapse?: (collapsed: boolean) => void;
}

export function ControlPanel({
    config,
    setConfig,
    connected,
    onConnect,
    onDisconnect,
    onSend,
    onOpenScripting,
    onOpenPortSharing,
    onOpenHighlightManager,
    sendConfig,
    onSendConfigChange,
    ui,
    onUiUpdate,
    terminalConfig,
    onTerminalConfigChange,
    showMiniToggle,
    isMiniCollapsed,
    onMiniCollapse
}: ControlPanelProps) {
    // --- i18n ---
    const { t } = useI18n();

    // --- Settings Logic ---
    const [ports, setPorts] = useState<SerialPortInfo[]>([]);
    const [loading, setLoading] = useState(false);
    const [showConfig, setShowConfig] = useState(false);

    // Settings Popover positioning
    const settingsRef = useRef<HTMLButtonElement>(null);
    const [settingsPos, setSettingsPos] = useState({ left: 0, bottom: 0 });

    // Baud Popover positioning
    const [showBaud, setShowBaud] = useState(false);
    const baudRef = useRef<HTMLButtonElement>(null);
    const [baudPos, setBaudPos] = useState({ left: 0, bottom: 0 });

    // Tools Popover positioning
    const [showTools, setShowTools] = useState(false);
    const toolsRef = useRef<HTMLButtonElement>(null);
    const [toolsPos, setToolsPos] = useState({ left: 0, bottom: 0 });

    const configRef = useRef(config);
    useEffect(() => {
        configRef.current = config;
    }, [config]);

    const refreshPorts = async () => {
        setLoading(true);
        try {
            const availablePorts = await SerialService.getPorts();
            setPorts(availablePorts);
            // Auto-select first ONLY if none is currently configured.
            // Do NOT auto-switch if the configured port is missing/invalid, as it might be temporary 
            // or a virtual port that appears later. Keep user selection stable.
            // Use ref to check the LATEST config, avoiding closure staleness issues
            if (availablePorts.length > 0 && !configRef.current.port_name) {
                handleChange("port_name", availablePorts[0].port_name);
            }
        } catch (error) {
            console.error("Failed to list ports:", error);
        } finally {
            setLoading(false);
        }
    };

    // --- Script State Tracking ---
    const [scriptState, setScriptState] = useState({
        tx: ScriptService.txState,
        rx: ScriptService.rxState
    });

    useEffect(() => {
        const handler = () => {
            setScriptState({
                tx: ScriptService.txState,
                rx: ScriptService.rxState
            });
        };
        ScriptService.addEventListener('change', handler);
        return () => ScriptService.removeEventListener('change', handler);
    }, []);

    const hasTxScript = scriptState.tx.type !== null && (scriptState.tx.type === 'js' ? !!scriptState.tx.js : !!scriptState.tx.external);
    const hasRxScript = scriptState.rx.type !== null && (scriptState.rx.type === 'js' ? !!scriptState.rx.js : !!scriptState.rx.external);
    const isScriptActive = hasTxScript || hasRxScript;

    useEffect(() => {
        refreshPorts();
    }, []);

    const handleChange = (key: keyof SerialConfig, value: string | number) => {
        setConfig({ ...config, [key]: value });
    };

    // --- Input Logic ---
    // Use local state for immediate feedback, sync to config on debounce/blur
    const [input, setInput] = useState(ui.inputDraft);
    const [historyIndex, setHistoryIndex] = useState(-1);



    // Sync input from props if it changes externally (e.g. reload)
    useEffect(() => {
        if (input !== ui.inputDraft) {
            // Only update if significantly different to avoid cursor jumping if we were to sync constantly
            // Actually, for a draft, we probably just want to initialize it.
            // But if we want it to be truly persistent across reloads, initializing useState is enough.
            // If we want two windows to sync, we'd need more complex logic.
            // For now, let's just trust initial state.
        }
    }, []);

    // Debounce update draft
    useEffect(() => {
        const timer = setTimeout(() => {
            if (input !== ui.inputDraft) {
                onUiUpdate({ inputDraft: input });
            }
        }, 500);
        return () => clearTimeout(timer);
    }, [input, onUiUpdate, ui.inputDraft]);


    // Derived values for convenience
    // Unified Hex Mode: View is primary, but we sync Send to it.
    const isHex = terminalConfig?.hexMode ?? false;
    const appendMode = sendConfig?.appendMode ?? 'None';
    const history = ui.inputHistory;

    const handleSend = () => {
        if (!input) return;

        // Update History
        let newHistory = history;
        if (history.length === 0 || history[history.length - 1] !== input) {
            newHistory = [...history, input];
            if (newHistory.length > 50) newHistory = newHistory.slice(newHistory.length - 50);
            onUiUpdate({ inputHistory: newHistory });
        }

        setHistoryIndex(-1);

        try {
            let data: Uint8Array;
            // Use local isHex which reflects terminalConfig.hexMode
            if (isHex) {
                const cleanHex = input.replace(/[^0-9A-Fa-f]/g, '');
                if (cleanHex.length % 2 !== 0) {
                    console.error(t('components:ControlPanel.invalidHexError'));
                    // Could add toast here
                    return;
                }
                const bytes = new Uint8Array(cleanHex.length / 2);
                for (let i = 0; i < cleanHex.length; i += 2) {
                    bytes[i / 2] = parseInt(cleanHex.substring(i, i + 2), 16);
                }
                data = bytes;
            } else {
                let textToSend = input;
                if (appendMode === 'CR') textToSend += '\r';
                if (appendMode === 'LF') textToSend += '\n';
                if (appendMode === 'CRLF') textToSend += '\r\n';
                data = new TextEncoder().encode(textToSend);
            }
            onSend(data);
            setInput('');
        } catch (error) {
            console.error(error);
        }
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter') {
            handleSend();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (history.length > 0) {
                const newIndex = historyIndex === -1 ? history.length - 1 : Math.max(0, historyIndex - 1);
                setHistoryIndex(newIndex);
                setInput(history[newIndex]);
            }
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (historyIndex !== -1) {
                const newIndex = historyIndex + 1;
                if (newIndex >= history.length) {
                    setHistoryIndex(-1);
                    setInput('');
                } else {
                    setHistoryIndex(newIndex);
                    setInput(history[newIndex]);
                }
            }
        }
    };

    return (
        <div className="flex flex-col border-t border-border bg-muted/20">
            {/* Top Row: Settings */}
            <div className="flex items-center gap-1.5 p-1.5 border-b border-border/50 text-xs overflow-hidden relative group/handle">
                {/* Mini Window Toggle & Maximize Handle */}
                {showMiniToggle && (
                    <div className="absolute left-1/2 -top-[1px] -translate-x-1/2 z-20 flex items-start gap-1 p-0">
                        {/* Toggle Button */}
                        <button
                            onClick={() => onMiniCollapse?.(!isMiniCollapsed)}
                            className={cn(
                                "h-4 flex items-center justify-center rounded-b-md shadow-sm border border-t-0 border-border/60 transition-all",
                                "bg-background/95 hover:bg-accent cursor-pointer group/handle",
                                !isMiniCollapsed ? "w-12 bg-primary/5 hover:bg-primary/10 border-primary/20" : "w-12"
                            )}
                            title={(isMiniCollapsed ? t('components:ControlPanel.showShortcuts') : t('components:ControlPanel.hideShortcuts')) as string}
                        >
                            {isMiniCollapsed ? (
                                <ChevronUp className="w-3 h-3 text-muted-foreground/70 group-hover/handle:text-primary transition-colors" />
                            ) : (
                                <ChevronDown className="w-3 h-3 text-muted-foreground/70 group-hover/handle:text-primary transition-colors" />
                            )}
                        </button>

                        {/* Maximize Button (Only when collapsed) */}
                        {isMiniCollapsed && !ui.sidebarVisible && (
                            <button
                                onClick={() => onUiUpdate({ commandMiniVisible: false, sidebarVisible: true })}
                                className={cn(
                                    "h-4 w-6 flex items-center justify-center rounded-b-md shadow-sm border border-t-0 border-border/60 transition-all",
                                    "bg-background/95 hover:bg-accent cursor-pointer group/maximize"
                                )}
                                title={t('components:ControlPanel.openSidebar') as string}
                            >
                                <Maximize2 className="w-2.5 h-2.5 text-muted-foreground/70 group-hover/maximize:text-primary transition-colors" />
                            </button>
                        )}
                    </div>
                )}

                {/* Scrollable Container for Settings */}
                <div className="flex items-center gap-1.5 flex-1 min-w-0 overflow-hidden">
                    {/* Port Selection (Custom Dropdown) */}
                    <div className="relative flex-shrink-0">
                        <button
                            onClick={() => refreshPorts()} // Primary action left click: refresh & open? No, let's keep refresh separate.
                            className="hidden" // Placeholder
                        />
                        <div className="flex items-center gap-1">
                            <PortSelect
                                value={config.port_name}
                                onChange={(val) => handleChange("port_name", val)}
                                ports={ports}
                            />
                            <button
                                onClick={refreshPorts}
                                className="h-7 w-7 inline-flex items-center justify-center rounded border border-border bg-background hover:bg-accent disabled:opacity-50 flex-shrink-0"
                                title={t('buttons.refreshPorts') as string}
                            >
                                <RefreshCw className={cn("h-3 w-3", loading && "animate-spin")} />
                            </button>
                        </div>
                    </div>

                    {/* Baud */}
                    {/* Baud Rate (Custom Dropdown) */}
                    <div className="relative flex-shrink-0">
                        <button
                            ref={baudRef}
                            onClick={() => {
                                if (!showBaud && baudRef.current) {
                                    const rect = baudRef.current.getBoundingClientRect();
                                    setBaudPos({
                                        left: rect.left,
                                        bottom: window.innerHeight - rect.top + 5
                                    });
                                }
                                setShowBaud(!showBaud);
                            }}
                            className="h-7 w-24 flex items-center justify-between rounded border border-input bg-background px-2 text-xs outline-none hover:bg-accent"
                            title={t('components:ControlPanel.baudRate') as string}
                        >
                            <span>{config.baud_rate}</span>
                            <ChevronDown className="h-3 w-3 opacity-50" />
                        </button>

                        {showBaud && (
                            <>
                                <div
                                    className="fixed inset-0 z-40"
                                    onClick={() => setShowBaud(false)}
                                />
                                <div
                                    className="fixed z-50 w-28 max-h-[300px] overflow-y-auto p-1 bg-popover border border-border rounded shadow-md flex flex-col gap-0.5"
                                    style={{
                                        left: baudPos.left,
                                        bottom: baudPos.bottom
                                    }}
                                >
                                    <input
                                        type="number"
                                        className="w-full px-2 py-1 rounded-sm text-xs bg-transparent border border-input focus:outline-none focus:border-primary placeholder:text-muted-foreground/50 mb-1"
                                        placeholder="Custom..."
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                const val = parseInt(e.currentTarget.value);
                                                if (!isNaN(val) && val > 0) {
                                                    handleChange("baud_rate", val);
                                                    setShowBaud(false);
                                                }
                                            }
                                        }}
                                        onClick={(e) => e.stopPropagation()}
                                        autoFocus
                                    />
                                    {[9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600].map((rate) => (
                                        <button
                                            key={rate}
                                            onClick={() => {
                                                handleChange("baud_rate", rate);
                                                setShowBaud(false);
                                            }}
                                            className={cn(
                                                "w-full text-left px-2 py-1 rounded-sm text-xs hover:bg-accent hover:text-accent-foreground",
                                                config.baud_rate === rate && "bg-accent/50 font-medium"
                                            )}
                                        >
                                            {rate}
                                        </button>
                                    ))}
                                </div>
                            </>
                        )}
                    </div>

                    {/* Extra Settings (Compact Popover) */}
                    <div className="relative flex items-center border-l border-r border-border/50 px-2 mx-1 flex-shrink-0">
                        <button
                            ref={settingsRef}
                            onClick={() => {
                                if (!showConfig && settingsRef.current) {
                                    const rect = settingsRef.current.getBoundingClientRect();
                                    // Open upwards by default (above the toolbar)
                                    setSettingsPos({
                                        left: rect.left,
                                        bottom: window.innerHeight - rect.top + 5 // 5px gap
                                    });
                                }
                                setShowConfig(!showConfig);
                            }}
                            className="h-7 px-2 rounded border border-input bg-background hover:bg-accent flex items-center gap-1 text-xs font-mono"
                            title={t('components:ControlPanel.configTitle') as string}
                        >
                            {config.data_bits}
                            {config.parity === 'None' ? 'N' : config.parity.charAt(0)}
                            {config.stop_bits}
                            <ChevronDown className="h-3 w-3 opacity-50" />
                        </button>

                        {showConfig && (
                            <>
                                <div
                                    className="fixed inset-0 z-40"
                                    onClick={() => setShowConfig(false)}
                                />
                                <div
                                    className="fixed z-50 min-w-[140px] p-2 bg-popover border border-border rounded shadow-md flex flex-col gap-2"
                                    style={{
                                        left: settingsPos.left,
                                        bottom: settingsPos.bottom
                                    }}
                                >
                                    <label className="text-[10px] text-muted-foreground font-medium">{t('components:ControlPanel.configDataBits') as string}</label>
                                    <select
                                        className="h-7 w-full rounded border border-input bg-background px-1 focus:outline-none focus:ring-1 focus:ring-primary text-xs"
                                        value={config.data_bits}
                                        onChange={(e) => handleChange("data_bits", parseInt(e.target.value))}
                                    >
                                        {[5, 6, 7, 8].map(b => <option key={b} value={b}>{b} {t('components:ControlPanel.bitUnit') as string}</option>)}
                                    </select>

                                    <label className="text-[10px] text-muted-foreground font-medium">{t('components:ControlPanel.configStopBits') as string}</label>
                                    <select
                                        className="h-7 w-full rounded border border-input bg-background px-1 focus:outline-none focus:ring-1 focus:ring-primary text-xs"
                                        value={config.stop_bits}
                                        onChange={(e) => handleChange("stop_bits", parseInt(e.target.value))}
                                    >
                                        <option value={1}>{t('components:ControlPanel.stopBit1') as string}</option>
                                        <option value={2}>{t('components:ControlPanel.stopBit2') as string}</option>
                                    </select>

                                    <label className="text-[10px] text-muted-foreground font-medium">{t('components:ControlPanel.configParity') as string}</label>
                                    <select
                                        className="h-7 w-full rounded border border-input bg-background px-1 focus:outline-none focus:ring-1 focus:ring-primary text-xs"
                                        value={config.parity}
                                        onChange={(e) => handleChange("parity", e.target.value)}
                                    >
                                        <option value="None">{t('components:ControlPanel.parityNone') as string}</option>
                                        <option value="Odd">{t('components:ControlPanel.parityOdd') as string}</option>
                                        <option value="Even">{t('components:ControlPanel.parityEven') as string}</option>
                                    </select>

                                    <label className="text-[10px] text-muted-foreground font-medium" title={t('components:ControlPanel.configBreakTooltip') as string}>{t('components:ControlPanel.configBreak') as string}</label>
                                    <div className="flex items-center gap-1">
                                        <input
                                            type="number"
                                            className="h-7 w-full rounded border border-input bg-background px-2 focus:outline-none focus:ring-1 focus:ring-primary text-xs"
                                            defaultValue={config.timeout || 10}
                                            key={config.timeout} // Re-render if external config changes
                                            min={1}
                                            max={1000}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    const val = parseInt(e.currentTarget.value) || 10;
                                                    if (val !== config.timeout) handleChange("timeout", val);
                                                    e.currentTarget.blur();
                                                }
                                            }}
                                            onBlur={(e) => {
                                                const val = parseInt(e.target.value) || 10;
                                                if (val !== config.timeout) handleChange("timeout", val);
                                            }}
                                        />
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                </div>

                {/* Tools Button (Highlight, Port Sharing, Hook) */}
                <div className="flex items-center px-2 mx-1 flex-shrink-0">
                    <button
                        ref={toolsRef}
                        onClick={() => {
                            if (!showTools && toolsRef.current) {
                                const rect = toolsRef.current.getBoundingClientRect();
                                setToolsPos({
                                    left: rect.left - 100, // Shift left to align better as it is on right
                                    bottom: window.innerHeight - rect.top + 5
                                });
                            }
                            setShowTools(!showTools);
                        }}
                        className={cn(
                            "h-7 px-2 rounded border border-input bg-background hover:bg-accent flex items-center gap-2 text-xs font-medium transition-colors",
                            isScriptActive && "border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100"
                        )}
                        title={t('components:ControlPanel.advanced') ?? "Advanced Tools"}
                    >
                        <MoreHorizontal className="w-4 h-4" />
                        {isScriptActive && <span className="w-1.5 h-1.5 rounded-full bg-blue-600 animate-pulse" />}
                    </button>

                    {showTools && (
                        <>
                            <div
                                className="fixed inset-0 z-40"
                                onClick={() => setShowTools(false)}
                            />
                            <div
                                className="fixed z-50 min-w-[180px] p-2 bg-popover border border-border rounded shadow-md flex flex-col gap-2"
                                style={{
                                    left: Math.max(10, toolsPos.left), // Prevent off-screen
                                    bottom: toolsPos.bottom
                                }}
                            >
                                {/* Highlight */}
                                <button
                                    onClick={() => {
                                        onOpenHighlightManager();
                                        setShowTools(false);
                                    }}
                                    className="h-8 px-2 rounded flex items-center gap-2 text-xs font-medium transition-colors hover:bg-accent hover:text-accent-foreground text-left w-full"
                                >
                                    <Highlighter className="w-3.5 h-3.5 text-amber-600" />
                                    <span>{t('components:ControlPanel.highlight')}</span>
                                </button>

                                {/* Port Sharing */}
                                <div onClick={() => setShowTools(false)} className="w-full">
                                    <PortSharingToggle onClick={onOpenPortSharing} variant="transparent" className="w-full" />
                                </div>

                                {/* Scripting (Hook) */}

                                {/* Scripting (Hook) */}
                                {!isScriptActive ? (
                                    <button
                                        onClick={() => {
                                            onOpenScripting();
                                            setShowTools(false);
                                        }}
                                        className="h-8 px-2 rounded flex items-center gap-2 text-xs font-medium transition-colors hover:bg-accent hover:text-accent-foreground text-left w-full"
                                    >
                                        <Workflow className="w-3.5 h-3.5 text-blue-600" />
                                        <span>Hook</span>
                                    </button>
                                ) : (
                                    <div className="flex flex-col gap-1 bg-blue-50/50 rounded border border-blue-100 p-1">
                                        <div className="flex items-center justify-between">
                                            <button
                                                onClick={() => {
                                                    onOpenScripting();
                                                    setShowTools(false);
                                                }}
                                                className="flex items-center gap-2 text-xs font-semibold text-blue-700 hover:underline"
                                            >
                                                <Workflow className="w-3.5 h-3.5" />
                                                Hook Active
                                            </button>
                                            <button
                                                onClick={() => ScriptService.stopAll()}
                                                className="p-1 hover:bg-red-100 text-red-400 hover:text-red-500 rounded transition-colors"
                                                title={t('components:ControlPanel.stopAllScripts') as string}
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>

                                        <div className="flex gap-1 mt-1">
                                            {hasTxScript && (
                                                <span className={cn(
                                                    "text-[9px] font-bold px-1.5 py-0.5 rounded border",
                                                    scriptState.tx.type === 'js'
                                                        ? "text-blue-700 bg-blue-100 border-blue-200"
                                                        : "text-purple-700 bg-purple-100 border-purple-200"
                                                )}>TX: {scriptState.tx.type === 'js' ? 'JS' : 'CMD'}</span>
                                            )}
                                            {hasRxScript && (
                                                <span className={cn(
                                                    "text-[9px] font-bold px-1.5 py-0.5 rounded border",
                                                    scriptState.rx.type === 'js'
                                                        ? "text-blue-700 bg-blue-100 border-blue-200"
                                                        : "text-purple-700 bg-purple-100 border-purple-200"
                                                )}>RX: {scriptState.rx.type === 'js' ? 'JS' : 'CMD'}</span>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </div>



                {/* Connect Button - Fixed outside the scrollable container */}
                <button
                    onClick={connected ? () => onDisconnect() : () => onConnect()}
                    className={cn(
                        "h-7 px-3 rounded flex items-center gap-2 font-medium transition-colors text-white shadow-sm flex-shrink-0 ml-auto tracking-widest",
                        connected ? "bg-red-500 hover:bg-red-600" : "bg-green-600 hover:bg-green-700"
                    )}
                >
                    {connected ? <><Link2Off className="w-3.5 h-3.5" /> {t('components:ControlPanel.disconnect')}</> : <><Link className="w-3.5 h-3.5" /> {t('components:ControlPanel.connect')}</>}
                </button>
            </div>

            {/* Bottom Row: Input & Send */}
            {/* Bottom Row: Input & Send */}
            <div className="flex items-center gap-2 p-1.5 bg-background overflow-hidden relative">
                <div className="flex-shrink overflow-hidden flex items-center min-w-0">
                    <HexSwitch
                        checked={isHex}
                        onChange={(val) => {
                            // Update BOTH Send and Terminal (Input and Output) Configs
                            onSendConfigChange({ hexMode: val });
                            onTerminalConfigChange({ hexMode: val });
                        }}
                        size="sm"
                        className="flex-shrink-0"
                    />
                </div>

                <div className="flex items-center gap-2 flex-1 min-w-[240px]">
                    <div className="relative flex-1">
                        <input
                            type="text"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder={(isHex ? t('components:ControlPanel.placeholderHexHistory') : t('components:ControlPanel.placeholderTextHistory')) as string}
                            className={cn(
                                "w-full h-7 px-2 text-xs border border-input rounded shadow-sm focus:outline-none focus:ring-1 focus:ring-primary",
                                isHex && "font-mono"
                            )}
                        />
                        {!isHex && (
                            <div className="absolute right-1 top-1/2 -translate-y-1/2 bg-white rounded-sm pl-1">
                                <select
                                    value={appendMode}
                                    onChange={(e) => onSendConfigChange({ appendMode: e.target.value as any })}
                                    className="h-6 text-[10px] bg-transparent border-none text-muted-foreground focus:ring-0 cursor-pointer hover:bg-black/5 rounded px-1"
                                    title={t('components:ControlPanel.lineEnding') as string}
                                >
                                    <option value="None">{t('components:ControlPanel.optionNone') as string}</option>
                                    <option value="LF">{t('components:ControlPanel.optionLF') as string}</option>
                                    <option value="CR">{t('components:ControlPanel.optionCR') as string}</option>
                                    <option value="CRLF">{t('components:ControlPanel.optionCRLF') as string}</option>
                                </select>
                            </div>
                        )}
                    </div>
                </div>

                <div className="flex-shrink overflow-hidden flex items-center min-w-0">
                    <button
                        onClick={handleSend}
                        disabled={!connected || !input}
                        className="h-7 px-3 bg-primary text-primary-foreground rounded shadow hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2 font-medium transition-colors text-xs flex-shrink-0 tracking-widest"
                    >
                        <Send className="w-3.5 h-3.5" /> {t('components:ControlPanel.sendButton') as string}
                    </button>
                </div>
            </div>
        </div >
    );
}
