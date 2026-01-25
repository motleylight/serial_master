import { create } from 'zustand';
import { SerialConfig } from '../hooks/useAppConfig';
import { LogData } from '../components/Terminal/LogEntry';

export type LayoutMode = 'dashboard' | 'focus' | 'split1x2' | 'split2x2';

export interface PortState {
    id: string; // e.g. "COM1"
    config: SerialConfig;
    connected: boolean;
    logs: LogData[];
    // Per-port UI state
    viewMode: 'ASCII' | 'HEX';
    autoScroll: boolean;
    showMetadata: boolean;
}

export interface SerialStoreState {
    ports: Record<string, PortState>; // Keyed by port_name (id)
    activePortId: string | null; // Focused port in Focus/Split view
    layoutMode: LayoutMode;

    // Actions
    initPort: (config: SerialConfig) => void;
    removePort: (id: string) => void;
    updatePortConfig: (id: string, updates: Partial<SerialConfig>) => void;
    updatePortUi: (id: string, updates: Partial<PortState>) => void;
    setConnected: (id: string, connected: boolean) => void;

    // Log Actions
    addLogs: (id: string, newLogs: LogData[]) => void;
    clearLogs: (id: string) => void;

    // Global UI
    setLayoutMode: (mode: LayoutMode) => void;
    setActivePortId: (id: string | null) => void;
}

export const useSerialStore = create<SerialStoreState>((set) => ({
    ports: {},
    activePortId: null,
    layoutMode: 'dashboard',

    initPort: (config) => set((state) => {
        if (state.ports[config.port_name]) return state; // Already exists
        return {
            ports: {
                ...state.ports,
                [config.port_name]: {
                    id: config.port_name,
                    config,
                    connected: false,
                    logs: [],
                    viewMode: 'ASCII',
                    autoScroll: true,
                    showMetadata: true
                }
            },
            // Auto-select if first port
            activePortId: state.activePortId || config.port_name
        };
    }),

    removePort: (id) => set((state) => {
        const { [id]: removed, ...rest } = state.ports;
        // If active port is removed, pick another or null
        let nextActive = state.activePortId;
        if (state.activePortId === id) {
            nextActive = Object.keys(rest)[0] || null;
        }
        return { ports: rest, activePortId: nextActive };
    }),

    updatePortConfig: (id, updates) => set((state) => ({
        ports: {
            ...state.ports,
            [id]: { ...state.ports[id], config: { ...state.ports[id].config, ...updates } }
        }
    })),

    updatePortUi: (id, updates) => set((state) => ({
        ports: {
            ...state.ports,
            [id]: { ...state.ports[id], ...updates }
        }
    })),

    setConnected: (id, connected) => set((state) => ({
        ports: {
            ...state.ports,
            [id]: { ...state.ports[id], connected }
        }
    })),

    addLogs: (id, newLogs) => set((state) => {
        const port = state.ports[id];
        if (!port) return state;

        const updatedLogs = [...port.logs, ...newLogs];
        // Limit log size (e.g. 10k)
        const MAX_LOGS = 10000;
        const finalLogs = updatedLogs.length > MAX_LOGS
            ? updatedLogs.slice(updatedLogs.length - MAX_LOGS)
            : updatedLogs;

        return {
            ports: {
                ...state.ports,
                [id]: { ...port, logs: finalLogs }
            }
        };
    }),

    clearLogs: (id) => set((state) => ({
        ports: {
            ...state.ports,
            [id]: { ...state.ports[id], logs: [] }
        }
    })),

    setLayoutMode: (mode) => set({ layoutMode: mode }),
    setActivePortId: (id) => set({ activePortId: id }),
}));
