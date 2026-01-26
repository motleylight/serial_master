import { PortState } from '../store/serialStore';
import { cn } from '../lib/utils';
import { Activity, Power, PowerOff, X } from 'lucide-react';
import { useI18n } from '../i18n/hooks';

interface MiniTerminalProps {
    port: PortState;
    onClick: () => void;
    onClose?: () => void;
}

const decoder = new TextDecoder('utf-8', { fatal: false });

function formatLogContent(data: Uint8Array | string): string {
    if (typeof data === 'string') {
        return data.trim();
    }
    // Decode Uint8Array to string for display
    return decoder.decode(data).trim();
}

export function MiniTerminal({ port, onClick, onClose }: MiniTerminalProps) {
    const { t } = useI18n();
    // Get last 8 logs
    const recentLogs = port.logs.slice(-8);

    return (
        <div
            onClick={onClick}
            className="flex flex-col border border-border rounded-md bg-card overflow-hidden cursor-pointer hover:border-primary/50 transition-colors shadow-sm h-full group relative"
        >
            {/* Header */}
            <div className="flex items-center justify-between p-2 border-b border-muted bg-muted/20">
                <div className="flex items-center gap-2">
                    <div className={cn(
                        "w-2 h-2 rounded-full",
                        port.connected ? "bg-green-500 shadow-[0_0_4px_rgba(34,197,94,0.5)]" : "bg-red-400"
                    )} />
                    <span className="font-medium text-sm">{port.id}</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>{port.config.baud_rate}</span>
                    {port.connected ? <Power className="w-3 h-3 text-green-600" /> : <PowerOff className="w-3 h-3" />}

                    {onClose && (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                onClose();
                            }}
                            className="ml-1 p-0.5 rounded-sm text-muted-foreground hover:bg-red-100 hover:text-red-500 transition-colors"
                            title={t('removePort') as string}
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    )}
                </div>
            </div>

            {/* Terminal Content Snapshot */}
            <div className="flex-1 bg-black p-2 font-mono text-[10px] text-green-400 leading-tight overflow-hidden relative">
                {recentLogs.length === 0 ? (
                    <div className="absolute inset-0 flex items-center justify-center text-gray-700">
                        <Activity className="w-6 h-6 opacity-20" />
                    </div>
                ) : (
                    recentLogs.map((log) => (
                        <div key={log.id} className="whitespace-pre-wrap break-all opacity-90">
                            <span className="text-gray-500 mr-1">[{new Date(log.timestamp).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })}]</span>
                            {log.type === 'TX' && <span className="text-yellow-500">TX{'>'} </span>}
                            {log.type === 'SYS' && <span className="text-blue-400">SYS{'>'} </span>}
                            {log.type === 'ERR' && <span className="text-red-500">ERR{'>'} </span>}
                            {formatLogContent(log.data)}
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}

