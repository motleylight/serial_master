import { PortState } from '../store/serialStore';
import { MiniTerminal } from './MiniTerminal';
import { PlusCircle } from 'lucide-react';
import { useI18n } from '../i18n/hooks';

interface DashboardViewProps {
    ports: Record<string, PortState>;
    onSelectPort: (id: string) => void;
    onAddPort: () => void;
    onRemovePort?: (id: string) => void;
}

export function DashboardView({ ports, onSelectPort, onAddPort, onRemovePort }: DashboardViewProps) {
    const { t } = useI18n();
    const portList = Object.values(ports);

    return (
        <div className="flex-1 p-4 overflow-y-auto bg-gray-50/50">
            <h2 className="text-lg font-semibold mb-4 text-gray-800">{t('components:DashboardView.title')}</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 auto-rows-[200px]">
                {portList.map(port => (
                    <MiniTerminal
                        key={port.id}
                        port={port}
                        onClick={() => onSelectPort(port.id)}
                        onClose={() => onRemovePort?.(port.id)}
                    />
                ))}

                {/* Add New Card */}
                <button
                    onClick={onAddPort}
                    className="flex flex-col items-center justify-center border-2 border-dashed border-border rounded-md hover:border-primary hover:bg-primary/5 transition-colors text-muted-foreground hover:text-primary gap-2 h-full min-h-[200px]"
                >
                    <PlusCircle className="w-8 h-8" />
                    <span className="font-medium">{t('components:DashboardView.addConnection')}</span>
                </button>
            </div>
        </div>
    );
}
