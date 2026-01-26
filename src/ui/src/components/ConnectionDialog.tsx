import { useState, useEffect } from 'react';
import { X, RefreshCw, Plus, Link } from 'lucide-react';
import { cn } from '../lib/utils';
import { SerialService, SerialPortInfo, SerialConfig } from '../services/ipc';
import { PortSelect } from './ui/PortSelect';
import { useI18n } from '../i18n/hooks';

interface ConnectionDialogProps {
    isOpen: boolean;
    onClose: () => void;
    onConnect: (config: SerialConfig) => void;
    defaultConfig: SerialConfig;
}

export function ConnectionDialog({ isOpen, onClose, onConnect, defaultConfig }: ConnectionDialogProps) {
    const { t } = useI18n();
    const [ports, setPorts] = useState<SerialPortInfo[]>([]);
    const [loading, setLoading] = useState(false);

    // Local config state
    const [config, setConfig] = useState<SerialConfig>(defaultConfig);

    const refreshPorts = async () => {
        setLoading(true);
        try {
            const availablePorts = await SerialService.getPorts();
            setPorts(availablePorts);
            // If current selected port is not in list, and we have ports, select the first one?
            // Or just leave it as is.
            if (availablePorts.length > 0 && !config.port_name) {
                setConfig(prev => ({ ...prev, port_name: availablePorts[0].port_name }));
            }
        } catch (error) {
            console.error("Failed to list ports:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (isOpen) {
            refreshPorts();
            setConfig(defaultConfig); // Reset to default on open
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handleConnect = () => {
        if (!config.port_name) return;
        onConnect(config);
        onClose();
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <div className="bg-white dark:bg-zinc-900 rounded-lg shadow-xl border border-border w-[400px] overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between p-3 border-b border-border bg-muted/20">
                    <h3 className="font-semibold text-sm flex items-center gap-2">
                        <Link className="w-4 h-4" /> {t('dialogs.connection.title')}
                    </h3>
                    <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Content */}
                <div className="p-4 flex flex-col gap-4">

                    {/* Port Selection */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">{t('labels.port')}</label>
                        <div className="flex items-center gap-2">
                            <PortSelect
                                value={config.port_name}
                                onChange={(val) => setConfig(prev => ({ ...prev, port_name: val }))}
                                ports={ports}
                            />
                            <button
                                onClick={refreshPorts}
                                className="h-9 w-9 inline-flex items-center justify-center rounded border border-border bg-background hover:bg-accent disabled:opacity-50 flex-shrink-0"
                                title={t('buttons.refreshPorts')}
                            >
                                <RefreshCw className={cn("h-4 w-4", loading && "animate-spin")} />
                            </button>
                        </div>
                    </div>

                    {/* Baud Rate */}
                    <div className="space-y-1.5">
                        <label className="text-xs font-medium text-muted-foreground">{t('labels.baudRate')}</label>
                        <select
                            className="h-9 w-full rounded border border-input bg-background px-2 text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                            value={config.baud_rate}
                            onChange={(e) => setConfig(prev => ({ ...prev, baud_rate: parseInt(e.target.value) }))}
                        >
                            {[9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600].map((rate) => (
                                <option key={rate} value={rate}>{rate}</option>
                            ))}
                        </select>
                    </div>

                    {/* Basic Settings (Collapsible or just standard) */}
                    <div className="grid grid-cols-3 gap-2">
                        <div className="space-y-1">
                            <label className="text-[10px] font-medium text-muted-foreground">{t('labels.dataBits')}</label>
                            <select
                                className="h-7 w-full rounded border border-input bg-background px-1 text-xs"
                                value={config.data_bits}
                                onChange={(e) => setConfig(prev => ({ ...prev, data_bits: parseInt(e.target.value) }))}
                            >
                                {[5, 6, 7, 8].map(b => <option key={b} value={b}>{b}</option>)}
                            </select>
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-medium text-muted-foreground">{t('labels.parity')}</label>
                            <select
                                className="h-7 w-full rounded border border-input bg-background px-1 text-xs"
                                value={config.parity}
                                onChange={(e) => setConfig(prev => ({ ...prev, parity: e.target.value }))}
                            >
                                <option value="None">None</option>
                                <option value="Odd">Odd</option>
                                <option value="Even">Even</option>
                            </select>
                        </div>
                        <div className="space-y-1">
                            <label className="text-[10px] font-medium text-muted-foreground">{t('labels.stopBits')}</label>
                            <select
                                className="h-7 w-full rounded border border-input bg-background px-1 text-xs"
                                value={config.stop_bits}
                                onChange={(e) => setConfig(prev => ({ ...prev, stop_bits: parseInt(e.target.value) }))}
                            >
                                <option value={1}>1</option>
                                <option value={2}>2</option>
                            </select>
                        </div>
                    </div>

                </div>

                {/* Footer */}
                <div className="p-3 border-t border-border bg-muted/20 flex justify-end gap-2">
                    <button
                        onClick={onClose}
                        className="px-3 py-1.5 text-xs font-medium hover:bg-black/5 rounded"
                    >
                        {t('buttons.cancel')}
                    </button>
                    <button
                        onClick={handleConnect}
                        disabled={!config.port_name}
                        className="px-3 py-1.5 bg-primary text-primary-foreground text-xs font-medium rounded shadow hover:bg-primary/90 disabled:opacity-50 flex items-center gap-1.5"
                    >
                        <Plus className="w-3.5 h-3.5" /> {t('buttons.addConnection')}
                    </button>
                </div>
            </div>
        </div>
    );
}
