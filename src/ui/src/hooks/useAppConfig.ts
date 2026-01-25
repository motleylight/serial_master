import { useState, useEffect, useCallback, useRef } from 'react';
import { writeTextFile, exists } from '@tauri-apps/plugin-fs';
import { readTextFileWithEncoding } from '../utils/fileUtils';
import { BaseDirectory } from '@tauri-apps/api/path';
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

export type LayoutMode = 'dashboard' | 'focus' | 'split';

export interface SplitPaneConfig {
    portId: string | null;
    config: TerminalConfig;

    commandMiniVisible?: boolean;
    commandMiniCollapsed?: boolean;
    commandMiniHeight?: number;
}

export interface LayoutConfig {
    mode: LayoutMode;
    splitPanes: SplitPaneConfig[]; // Persisted split pane port selections with config
}

export interface AppConfig {
    serial: SerialConfig;
    terminal: TerminalConfig;
    send: SendConfig;
    ui: UiConfig;
    files: FilesConfig;
    scripts: ScriptConfig;
    layout: LayoutConfig;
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
    },
    send: {
        hexMode: false,
        appendMode: 'CRLF'
    },
    ui: {
        sidebarVisible: true,
        sidebarWidth: 288,
        showTimestamp: true,
        inputDraft: '',
        inputHistory: [],

        commandMiniVisible: false,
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
            { portId: null, config: { hexMode: false, autoScroll: true, wordWrap: false, showControlChars: false, showMetadata: true, includeTypeInSearch: false }, commandMiniVisible: false, commandMiniCollapsed: false, commandMiniHeight: 120 },
            { portId: null, config: { hexMode: false, autoScroll: true, wordWrap: false, showControlChars: false, showMetadata: true, includeTypeInSearch: false }, commandMiniVisible: false, commandMiniCollapsed: false, commandMiniHeight: 120 }
        ]
    }
};

export function useAppConfig() {
    const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
    const [loaded, setLoaded] = useState(false);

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
                        const migrateSplitPanes = (savedPanes: any[], defaultPanes: typeof DEFAULT_CONFIG.layout.splitPanes) => {
                            if (!Array.isArray(savedPanes)) return defaultPanes;
                            return savedPanes.map((pane, idx) => {
                                const defaultPane = defaultPanes[idx] || defaultPanes[0];
                                return {
                                    portId: pane.portId ?? null,
                                    config: {
                                        ...defaultPane.config,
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
                            let newFilesConfig: FilesConfig = { ...prev.files };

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
                                else if (typeof pFiles.commands === 'object' && pFiles.commands.path) {
                                    newFilesConfig.commands = {
                                        ...pFiles.commands,
                                        list: Array.isArray(pFiles.commands.list) ? pFiles.commands.list : [pFiles.commands.path]
                                    };
                                }
                            }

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
                                    splitPanes: parsed.layout?.splitPanes
                                        ? migrateSplitPanes(parsed.layout.splitPanes, prev.layout.splitPanes)
                                        : prev.layout.splitPanes
                                }
                            };
                            return merged;
                        });

                    }
                }
            } catch (err) {
                console.error('Failed to load config:', err);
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
                const yamlString = yaml.dump(debouncedConfig);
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

    const updateLayoutConfig = useCallback((updates: Partial<LayoutConfig>) => {
        setConfig(prev => ({
            ...prev,
            layout: { ...prev.layout, ...updates }
        }));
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
        loaded,
        saveStatus,
        saveError
    };
}
