import { useState, useEffect, useCallback, useRef, createContext, useContext, ReactNode } from 'react';
import { writeTextFile, exists } from '@tauri-apps/plugin-fs';
import { readTextFileWithEncoding } from '../utils/fileUtils';
import { BaseDirectory } from '@tauri-apps/plugin-fs';
import yaml from 'js-yaml';
import { useDebounce } from './useDebounce';

const CONFIG_FILE = 'config.yaml';

export interface ScriptStateConfig {
    type: 'js' | 'external' | null;
    js: string;
    external: string;
}

export interface ScriptConfig {
    tx: ScriptStateConfig;
    rx: ScriptStateConfig;
}

export interface SerialConfig {
    port_name: string;
    baud_rate: number;
    data_bits: number;
    stop_bits: number;
    parity: string;
    flow_control: string;
    timeout: number; // ms
}

export interface TerminalConfig {
    hexMode: boolean; // Receive Hex
    autoScroll: boolean;
    wordWrap: boolean;
    showControlChars: boolean; // Display \r\n characters
    showMetadata: boolean; // Display timestamp & type info
    includeTypeInSearch: boolean; // Include RX/TX/SYS/ERR type in search
    scrollPosition?: number; // 滚动位置（像素偏移量）
}

export interface SendConfig {
    hexMode: boolean; // Send Hex
    appendMode: 'None' | 'CR' | 'LF' | 'CRLF';
}

export interface UiConfig {
    sidebarVisible: boolean;
    sidebarWidth: number;
    showTimestamp: boolean;
    inputDraft: string;
    inputHistory: string[];
    commandMiniVisible: boolean;
    commandMiniCollapsed: boolean; // Add this line
    commandMiniHeight: number;
    commandAppendMode: 'None' | 'CR' | 'LF' | 'CRLF';
}

export interface CommandFilesConfig {
    path: string;
    list: string[];
}

export interface FilesConfig {
    commands: CommandFilesConfig;
}

export type LayoutMode = 'dashboard' | 'focus' | 'split1x2' | 'split2x2';

export interface SplitPaneConfig {
    portId: string | null;
    config: TerminalConfig;

    commandMiniVisible?: boolean;
    commandMiniCollapsed?: boolean;
    commandMiniHeight?: number;
}

export interface LayoutConfig {
    mode: LayoutMode;
    // 向后兼容：保留原有字段用于迁移
    splitPanes?: SplitPaneConfig[];

    // 新的独立配置字段
    split1x2?: {
        panes: SplitPaneConfig[]; // 恰好2个窗格
    };
    split2x2?: {
        panes: SplitPaneConfig[]; // 恰好4个窗格
    };
}

export interface HighlightRule {
    id: string; // unique ID
    keyword: string;
    color: string; // Hex color
    active: boolean;
    isRegex: boolean;
    caseSensitive: boolean;
    scope: 'global' | string; // 'global' or port_name
    isBackground?: boolean; // true for background, false for foreground. Default true (legacy).
}

export interface HighlightConfig {
    rules: HighlightRule[];
}

export interface AppConfig {
    serial: SerialConfig;
    terminal: TerminalConfig;
    send: SendConfig;
    ui: UiConfig;
    files: FilesConfig;
    scripts: ScriptConfig;
    layout: LayoutConfig;
    highlights: HighlightConfig;
}

const DEFAULT_CONFIG: AppConfig = {
    serial: {
        port_name: '',
        baud_rate: 115200,
        data_bits: 8,
        stop_bits: 1,
        parity: 'None',
        flow_control: 'None',
        timeout: 10
    },
    terminal: {
        hexMode: false,
        autoScroll: true,
        wordWrap: false,
        showControlChars: false,
        showMetadata: true,
        includeTypeInSearch: false, // Default off
        scrollPosition: undefined,
    },
    send: {
        hexMode: false,
        appendMode: 'CRLF'
    },
    ui: {
        sidebarVisible: true,
        sidebarWidth: 340,
        showTimestamp: true,
        inputDraft: '',
        inputHistory: [],

        commandMiniVisible: false,
        commandMiniCollapsed: false, // Add this line
        commandMiniHeight: 120,
        commandAppendMode: 'CRLF'
    },
    files: {
        commands: {
            path: 'commands.md', // Default relative path
            list: ['commands.md']
        }
    },
    scripts: {
        tx: { type: null, js: '', external: '' },
        rx: { type: null, js: '', external: '' }
    },
    layout: {
        mode: 'focus',
        splitPanes: [
            { portId: null, config: { hexMode: false, autoScroll: true, wordWrap: false, showControlChars: false, showMetadata: true, includeTypeInSearch: false, scrollPosition: undefined }, commandMiniVisible: false, commandMiniCollapsed: false, commandMiniHeight: 120 },
            { portId: null, config: { hexMode: false, autoScroll: true, wordWrap: false, showControlChars: false, showMetadata: true, includeTypeInSearch: false, scrollPosition: undefined }, commandMiniVisible: false, commandMiniCollapsed: false, commandMiniHeight: 120 },
            { portId: null, config: { hexMode: false, autoScroll: true, wordWrap: false, showControlChars: false, showMetadata: true, includeTypeInSearch: false, scrollPosition: undefined }, commandMiniVisible: false, commandMiniCollapsed: false, commandMiniHeight: 120 },
            { portId: null, config: { hexMode: false, autoScroll: true, wordWrap: false, showControlChars: false, showMetadata: true, includeTypeInSearch: false, scrollPosition: undefined }, commandMiniVisible: false, commandMiniCollapsed: false, commandMiniHeight: 120 }
        ],
        split1x2: {
            panes: [
                { portId: null, config: { hexMode: false, autoScroll: true, wordWrap: false, showControlChars: false, showMetadata: true, includeTypeInSearch: false, scrollPosition: undefined }, commandMiniVisible: false, commandMiniCollapsed: false, commandMiniHeight: 120 },
                { portId: null, config: { hexMode: false, autoScroll: true, wordWrap: false, showControlChars: false, showMetadata: true, includeTypeInSearch: false, scrollPosition: undefined }, commandMiniVisible: false, commandMiniCollapsed: false, commandMiniHeight: 120 }
            ]
        },
        split2x2: {
            panes: [
                { portId: null, config: { hexMode: false, autoScroll: true, wordWrap: false, showControlChars: false, showMetadata: true, includeTypeInSearch: false, scrollPosition: undefined }, commandMiniVisible: false, commandMiniCollapsed: false, commandMiniHeight: 120 },
                { portId: null, config: { hexMode: false, autoScroll: true, wordWrap: false, showControlChars: false, showMetadata: true, includeTypeInSearch: false, scrollPosition: undefined }, commandMiniVisible: false, commandMiniCollapsed: false, commandMiniHeight: 120 },
                { portId: null, config: { hexMode: false, autoScroll: true, wordWrap: false, showControlChars: false, showMetadata: true, includeTypeInSearch: false, scrollPosition: undefined }, commandMiniVisible: false, commandMiniCollapsed: false, commandMiniHeight: 120 },
                { portId: null, config: { hexMode: false, autoScroll: true, wordWrap: false, showControlChars: false, showMetadata: true, includeTypeInSearch: false, scrollPosition: undefined }, commandMiniVisible: false, commandMiniCollapsed: false, commandMiniHeight: 120 }
            ]
        }
    },
    highlights: {
        rules: []
    }
};

const DEFAULT_PANES: SplitPaneConfig[] = DEFAULT_CONFIG.layout.splitPanes || [
    { portId: null, config: { hexMode: false, autoScroll: true, wordWrap: false, showControlChars: false, showMetadata: true, includeTypeInSearch: false, scrollPosition: undefined }, commandMiniVisible: false, commandMiniCollapsed: false, commandMiniHeight: 120 },
    { portId: null, config: { hexMode: false, autoScroll: true, wordWrap: false, showControlChars: false, showMetadata: true, includeTypeInSearch: false, scrollPosition: undefined }, commandMiniVisible: false, commandMiniCollapsed: false, commandMiniHeight: 120 },
    { portId: null, config: { hexMode: false, autoScroll: true, wordWrap: false, showControlChars: false, showMetadata: true, includeTypeInSearch: false, scrollPosition: undefined }, commandMiniVisible: false, commandMiniCollapsed: false, commandMiniHeight: 120 },
    { portId: null, config: { hexMode: false, autoScroll: true, wordWrap: false, showControlChars: false, showMetadata: true, includeTypeInSearch: false, scrollPosition: undefined }, commandMiniVisible: false, commandMiniCollapsed: false, commandMiniHeight: 120 }
];

function useAppConfigState() {
    const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
    const [loaded, setLoaded] = useState(false);

    // 获取指定模式的窗格配置
    const getCurrentPanes = (layout: LayoutConfig, mode: LayoutMode): SplitPaneConfig[] | null => {
        switch (mode) {
            case 'split1x2':
                return layout.split1x2?.panes || null;
            case 'split2x2':
                return layout.split2x2?.panes || null;
            default:
                return null;
        }
    };

    // 获取当前模式应该使用的窗格配置
    const getPanesForMode = (layout: LayoutConfig, mode: LayoutMode): SplitPaneConfig[] => {
        const panes = getCurrentPanes(layout, mode);
        if (panes) return panes;

        // 返回默认配置
        if (mode === 'split1x2') {
            return DEFAULT_PANES.slice(0, 2);
        } else if (mode === 'split2x2') {
            return DEFAULT_PANES.slice(0, 4);
        }
        return [];
    };

    // Initial Load
    useEffect(() => {
        const loadConfig = async () => {
            try {
                const fileExists = await exists(CONFIG_FILE, { baseDir: BaseDirectory.Resource });

                if (fileExists) {
                    const content = await readTextFileWithEncoding(CONFIG_FILE, { baseDir: BaseDirectory.Resource });
                    const parsed = yaml.load(content) as any; // Use any to safely merge

                    if (parsed) {
                        // Deep merge helper for splitPanes config migration
                        const migrateSplitPanes = (savedPanes: any[], defaultPanes: SplitPaneConfig[]) => {
                            if (!Array.isArray(savedPanes)) return defaultPanes;
                            return savedPanes.map((pane, idx) => {
                                const defaultPane = defaultPanes[idx] || defaultPanes[0] || DEFAULT_PANES[0];
                                // Handle null/invalid pane in array
                                if (!pane) return defaultPane;

                                return {
                                    portId: pane.portId ?? null,
                                    config: {
                                        ...(defaultPane?.config || DEFAULT_PANES[0].config),
                                        ...(pane.config || {})
                                    },
                                    commandMiniVisible: pane.commandMiniVisible ?? false,
                                    commandMiniCollapsed: pane.commandMiniCollapsed ?? false,
                                    commandMiniHeight: pane.commandMiniHeight ?? 120
                                };
                            });
                        };

                        setConfig(prev => {
                            // MIGRATION: Convert legacy files config to new unified structure
                            const newFilesConfig: FilesConfig = { ...prev.files };

                            if (parsed.files) {
                                // 1. Legacy: files.commands = string (active path)
                                // 2. Intermediate: files.commandFiles = string[] (list)
                                // 3. New: files.commands = { path: string, list: string[] }

                                const pFiles = parsed.files;

                                // Detect if parsed files.commands is string (Legacy)
                                if (typeof pFiles.commands === 'string') {
                                    const activePath = pFiles.commands;
                                    // Use intermediate list if exists, else init with active
                                    const legacyList = Array.isArray(pFiles.commandFiles) ? pFiles.commandFiles : [activePath];

                                    // Ensure active is in list
                                    const finalList = legacyList.includes(activePath) ? legacyList : [...legacyList, activePath];

                                    newFilesConfig.commands = {
                                        path: activePath,
                                        list: finalList
                                    };
                                }
                                // Detect New Structure
                                else if (pFiles.commands && typeof pFiles.commands === 'object' && pFiles.commands.path) {
                                    newFilesConfig.commands = {
                                        ...pFiles.commands,
                                        list: Array.isArray(pFiles.commands.list) ? pFiles.commands.list : [pFiles.commands.path]
                                    };
                                }
                            }

                            // LAYOUT MIGRATION: Convert 'split' to 'split2x2' and adjust pane count
                            let migratedMode = parsed.layout?.mode ?? prev.layout.mode;
                            let migratedPanes = parsed.layout?.splitPanes ?? (prev.layout.splitPanes || DEFAULT_PANES);

                            // Migrate legacy 'split' mode to 'split2x2'
                            if (migratedMode === 'split') {
                                migratedMode = 'split2x2';
                            }

                            // Ensure pane count matches layout mode
                            if (migratedMode === 'split1x2') {
                                // Ensure exactly 2 panes
                                if (migratedPanes.length > 2) {
                                    // Truncate to first 2 panes
                                    migratedPanes = migratedPanes.slice(0, 2);
                                } else if (migratedPanes.length < 2) {
                                    // Pad with default panes
                                    const defaultPanes = prev.layout.splitPanes || DEFAULT_PANES;
                                    while (migratedPanes.length < 2) {
                                        migratedPanes.push(defaultPanes[0]);
                                    }
                                }
                            } else if (migratedMode === 'split2x2') {
                                // Ensure exactly 4 panes
                                if (migratedPanes.length > 4) {
                                    // Truncate to first 4 panes
                                    migratedPanes = migratedPanes.slice(0, 4);
                                } else if (migratedPanes.length < 4) {
                                    // Pad with default panes
                                    const defaultPanes = prev.layout.splitPanes || DEFAULT_PANES;
                                    while (migratedPanes.length < 4) {
                                        migratedPanes.push(defaultPanes[0]);
                                    }
                                }
                            }

                            // Create split1x2 configuration (preserve existing or create from migratedPanes)
                            let split1x2 = parsed.layout?.split1x2;
                            if (!split1x2) {
                                const panes1x2 = migratedPanes.slice(0, 2);
                                if (panes1x2.length < 2) {
                                    const defaultPane = (prev.layout.splitPanes || DEFAULT_PANES)[0];
                                    while (panes1x2.length < 2) {
                                        panes1x2.push({ ...defaultPane });
                                    }
                                }
                                split1x2 = { panes: panes1x2 };
                            }
                            // Apply migration to split1x2 panes
                            split1x2 = {
                                panes: migrateSplitPanes(split1x2.panes, prev.layout.splitPanes || DEFAULT_PANES)
                            };

                            // Create split2x2 configuration (preserve existing or create from migratedPanes)
                            let split2x2 = parsed.layout?.split2x2;
                            if (!split2x2) {
                                const panes2x2 = migratedPanes.slice(0, 4);
                                if (panes2x2.length < 4) {
                                    const defaultPane = (prev.layout.splitPanes || DEFAULT_PANES)[0];
                                    while (panes2x2.length < 4) {
                                        panes2x2.push({ ...defaultPane });
                                    }
                                }
                                split2x2 = { panes: panes2x2 };
                            }
                            // Apply migration to split2x2 panes
                            split2x2 = {
                                panes: migrateSplitPanes(split2x2.panes, prev.layout.splitPanes || DEFAULT_PANES)
                            };

                            console.log('Layout migration:', { split1x2, split2x2 });

                            const merged = {
                                ...prev,
                                ...parsed,
                                serial: { ...prev.serial, ...parsed.serial },
                                terminal: { ...prev.terminal, ...parsed.terminal },
                                send: { ...prev.send, ...parsed.send },
                                ui: { ...prev.ui, ...parsed.ui },
                                files: newFilesConfig,
                                scripts: { ...prev.scripts, ...parsed.scripts },
                                layout: {
                                    ...prev.layout,
                                    ...parsed.layout,
                                    mode: migratedMode,
                                    splitPanes: migratedPanes
                                        ? migrateSplitPanes(migratedPanes, prev.layout.splitPanes || DEFAULT_PANES)
                                        : (prev.layout.splitPanes || DEFAULT_PANES),
                                    split1x2,
                                    split2x2
                                },
                                highlights: {
                                    ...prev.highlights,
                                    ...(parsed.highlights || { rules: [] })
                                }
                            };
                            return merged;
                        });

                    }
                }
            } catch (err) {
                console.error('Failed to load config:', err);
                // 出错时重置为默认配置
                setConfig(DEFAULT_CONFIG);
            } finally {
                setLoaded(true);
            }
        };
        loadConfig();
    }, []);

    // Auto-save
    const debouncedConfig = useDebounce(config, 1000);

    const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'success' | 'error'>('idle');
    const [saveError, setSaveError] = useState<string | null>(null);

    // Track if we should skip the first save after load (to avoid overwriting with defaults)
    const initialLoadRef = useRef(true);

    useEffect(() => {
        if (!loaded) return;

        // Skip the first save after load to let debouncedConfig catch up
        if (initialLoadRef.current) {
            initialLoadRef.current = false;
            return;
        }

        const saveConfig = async () => {
            setSaveStatus('saving');
            setSaveError(null);
            try {
                // Create cleaned config without scrollPosition to avoid frequent writes
                const configToSave = {
                    ...debouncedConfig,
                    terminal: {
                        ...debouncedConfig.terminal,
                        scrollPosition: undefined
                    }
                };
                const yamlString = yaml.dump(configToSave);
                await writeTextFile(CONFIG_FILE, yamlString, { baseDir: BaseDirectory.Resource });
                setSaveStatus('success');
                setTimeout(() => setSaveStatus('idle'), 2000); // Reset after 2s
            } catch (err: any) {
                console.error('Failed to save config:', err);
                setSaveStatus('error');
                setSaveError(err?.toString() || 'Unknown error');
            }
        };
        saveConfig();
    }, [debouncedConfig, loaded]);

    const updateSerialConfig = useCallback((updates: Partial<SerialConfig>) => {
        setConfig(prev => ({
            ...prev,
            serial: { ...prev.serial, ...updates }
        }));
    }, []);

    const updateTerminalConfig = useCallback((updates: Partial<TerminalConfig>) => {
        setConfig(prev => ({
            ...prev,
            terminal: { ...prev.terminal, ...updates }
        }));
    }, []);

    const updateSendConfig = useCallback((updates: Partial<SendConfig>) => {
        setConfig(prev => ({
            ...prev,
            send: { ...prev.send, ...updates }
        }));
    }, []);

    const updateUiConfig = useCallback((updates: Partial<UiConfig>) => {
        setConfig(prev => ({
            ...prev,
            ui: { ...prev.ui, ...updates }
        }));
    }, []);

    const updateFilesConfig = useCallback((updates: Partial<FilesConfig>) => {
        setConfig(prev => ({
            ...prev,
            files: { ...prev.files, ...updates }
        }));
    }, []);

    const updateScriptConfig = useCallback((updates: Partial<ScriptConfig>) => {
        setConfig(prev => ({
            ...prev,
            scripts: { ...prev.scripts, ...updates }
        }));
    }, []);

    const updateHighlightConfig = useCallback((updates: Partial<HighlightConfig>) => {
        setConfig(prev => ({
            ...prev,
            highlights: { ...prev.highlights, ...updates }
        }));
    }, []);

    const updateLayoutConfig = useCallback((updates: Partial<LayoutConfig>) => {
        setConfig(prev => {
            const newLayout = { ...prev.layout, ...updates };

            // 处理模式切换
            if (updates.mode && updates.mode !== prev.layout.mode) {
                // 保存当前模式的配置到对应字段
                const currentMode = prev.layout.mode;
                const currentPanes = getCurrentPanes(prev.layout, currentMode);

                if (currentMode === 'split1x2' && currentPanes) {
                    newLayout.split1x2 = { panes: currentPanes };
                } else if (currentMode === 'split2x2' && currentPanes) {
                    newLayout.split2x2 = { panes: currentPanes };
                }
                // 对于'dashboard'和'focus'模式，不需要保存窗格配置
            }

            // 处理窗格配置更新
            if (updates.splitPanes) {
                // 更新当前活动模式的配置
                const currentMode = updates.mode || prev.layout.mode;
                if (currentMode === 'split1x2') {
                    newLayout.split1x2 = { panes: updates.splitPanes.slice(0, 2) };
                } else if (currentMode === 'split2x2') {
                    newLayout.split2x2 = { panes: updates.splitPanes.slice(0, 4) };
                }
            }

            // 确保 splitPanes 字段向后兼容（使用当前模式的窗格）
            const currentMode = updates.mode || prev.layout.mode;
            if (currentMode === 'split1x2' && newLayout.split1x2) {
                newLayout.splitPanes = newLayout.split1x2.panes;
            } else if (currentMode === 'split2x2' && newLayout.split2x2) {
                newLayout.splitPanes = newLayout.split2x2.panes;
            } else {
                // 对于 dashboard/focus 模式，splitPanes 为空数组
                newLayout.splitPanes = [];
            }

            return {
                ...prev,
                layout: newLayout
            };
        });
    }, []);
    return {
        config,
        updateSerialConfig,
        updateTerminalConfig,
        updateSendConfig,
        updateUiConfig,
        updateFilesConfig,
        updateScriptConfig,
        updateLayoutConfig,
        updateHighlightConfig,
        getPanesForMode,
        loaded,
        saveStatus,
        saveError
    };
}

// Global Context
type AppConfigContextType = ReturnType<typeof useAppConfigState>;
const AppConfigContext = createContext<AppConfigContextType | null>(null);

export function AppConfigProvider({ children }: { children: ReactNode }) {
    const configState = useAppConfigState();
    return (
        <AppConfigContext.Provider value={configState} >
            {children}
        </AppConfigContext.Provider>
    );
}

export function useAppConfig() {
    const context = useContext(AppConfigContext);
    if (!context) {
        throw new Error('useAppConfig must be used within an AppConfigProvider. Make sure to wrap your App in <AppConfigProvider> in main.tsx');
    }
    return context;
}
