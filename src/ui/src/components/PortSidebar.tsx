import { LayoutGrid, Maximize, Columns, Plus, Boxes } from 'lucide-react';
import { cn } from '../lib/utils';
import { PortState, LayoutMode } from '../store/serialStore';
import { useI18n } from '../i18n/hooks';

interface PortSidebarProps {
    ports: Record<string, PortState>;
    activePortId: string | null;
    onSelectPort: (id: string) => void;
    layoutMode: LayoutMode;
    onChangeLayout: (mode: LayoutMode) => void;
    onAddPort: () => void;
}

export function PortSidebar({
    ports,
    activePortId,
    onSelectPort,
    layoutMode,
    onChangeLayout,
    onAddPort
}: PortSidebarProps) {
    const { t } = useI18n();
    const portList = Object.values(ports);

    return (
        <div className="w-[72px] flex flex-col items-center py-2 bg-muted/40 border-r border-border gap-4">
            {/* View Modes */}
            <div className="flex flex-col gap-2 w-full px-2">
                <button
                    onClick={() => onChangeLayout('focus')}
                    className={cn(
                        "p-2 rounded hover:bg-accent hover:text-accent-foreground transition-colors flex justify-center",
                        layoutMode === 'focus' && "bg-accent text-accent-foreground"
                    )}
                    title={t('components:PortSidebar.focusView')}
                >
                    <Maximize className="w-5 h-5" />
                </button>
                <button
                    onClick={() => onChangeLayout('split1x2')}
                    className={cn(
                        "p-2 rounded hover:bg-accent hover:text-accent-foreground transition-colors flex justify-center",
                        (layoutMode === 'split1x2') && "bg-accent text-accent-foreground"
                    )}
                    title={t('components:PortSidebar.split1x2View')}
                >
                    <Columns className="w-5 h-5" />
                </button>
                <button
                    onClick={() => onChangeLayout('split2x2')}
                    className={cn(
                        "p-2 rounded hover:bg-accent hover:text-accent-foreground transition-colors flex justify-center",
                        (layoutMode === 'split2x2') && "bg-accent text-accent-foreground"
                    )}
                    title={t('components:PortSidebar.split2x2View')}
                >
                    <LayoutGrid className="w-5 h-5" />
                </button>
                <button
                    onClick={() => onChangeLayout('dashboard')}
                    className={cn(
                        "p-2 rounded hover:bg-accent hover:text-accent-foreground transition-colors flex justify-center",
                        layoutMode === 'dashboard' && "bg-accent text-accent-foreground"
                    )}
                    title={t('components:PortSidebar.dashboardView')}
                >
                    <Boxes className="w-5 h-5" />
                </button>
            </div>

            <div className="w-8 h-[1px] bg-border" />

            {/* Ports List */}
            <div className="flex-1 w-full px-2 flex flex-col gap-2 overflow-y-auto">
                {portList.map(port => (
                    <button
                        key={port.id}
                        onClick={() => {
                            if (layoutMode !== 'focus') onChangeLayout('focus');
                            onSelectPort(port.id);
                        }}
                        className={cn(
                            "w-full aspect-square rounded flex items-center justify-center text-[10px] font-mono border transition-all",
                            activePortId === port.id && layoutMode === 'focus'
                                ? "border-primary bg-primary/10 text-primary"
                                : "border-transparent hover:bg-accent hover:text-accent-foreground text-muted-foreground",
                            port.connected ? "border-l-4 border-l-green-500" : ""
                        )}
                        title={`${port.id} (${port.config.baud_rate})`}
                    >
                        {port.id}
                    </button>
                ))}
            </div>

            <div className="w-8 h-[1px] bg-border" />

            {/* Add Port */}
            <button
                onClick={onAddPort}
                className="p-2 rounded hover:bg-accent hover:text-accent-foreground transition-colors text-muted-foreground"
                title={t('components:PortSidebar.addPort')}
            >
                <Plus className="w-5 h-5" />
            </button>
        </div>
    );
}
