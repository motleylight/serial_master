import { useState, useEffect, useCallback } from "react";
import { PortSharingService, SharingStatus } from "../services/ipc";
import { Share2, AlertTriangle, X } from "lucide-react";
import { useI18n } from "../i18n/hooks";
import { cn } from "../lib/utils";

interface PortSharingToggleProps {
    /** 点击回调 (打开管理弹窗) */
    onClick: () => void;
    className?: string;
    variant?: 'default' | 'transparent';
}

export function PortSharingToggle({ onClick, className, variant = 'default' }: PortSharingToggleProps) {
    const { t } = useI18n();
    const [status, setStatus] = useState<SharingStatus>({
        enabled: false,
        port_pairs: [],
        physical_port: null
    });
    const [com0comInstalled, setCom0comInstalled] = useState<boolean | null>(null);


    // Check dependencies
    useEffect(() => {
        PortSharingService.isCom0comInstalled().then(setCom0comInstalled);
    }, []);

    // Refresh status periodically or on mount
    const refreshStatus = useCallback(async () => {
        try {
            const s = await PortSharingService.getSharingStatus();
            setStatus(s);
        } catch (e) {
            console.error(e);
        }
    }, []);

    useEffect(() => {
        refreshStatus();
        const interval = setInterval(refreshStatus, 2000); // Simple polling to keep sync
        return () => clearInterval(interval);
    }, [refreshStatus]);

    const handleStopSharing = async () => {
        try {
            await PortSharingService.stopSharing();
            refreshStatus();
        } catch (e) {
            console.error(e);
        }
    };

    // Dependencies warning
    if (com0comInstalled === false) {
        return (
            <button
                onClick={onClick}
                className={cn(
                    "flex items-center gap-1.5 px-2 py-1 h-7 text-xs text-amber-600 bg-amber-50 dark:bg-amber-950/20 rounded border border-amber-200 dark:border-amber-800 hover:bg-amber-100",
                    className
                )}
                title={t('components:PortSharingToggle.componentsMissingTitle')}
            >
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>{t('components:PortSharingToggle.sharedPortSetup')}</span>
            </button>
        )
    }

    if (com0comInstalled === null) return null;

    return (
        <div className={cn("flex items-center gap-2", className)}>
            {!status.enabled ? (
                <button
                    onClick={onClick}
                    className={cn(
                        "h-7 px-3 rounded flex items-center gap-1.5 text-xs font-medium transition-colors",
                        variant === 'default' && "border shadow-sm bg-white hover:bg-gray-50 text-gray-700 border-gray-300",
                        variant === 'transparent' && "bg-transparent text-foreground hover:bg-accent hover:text-accent-foreground w-full justify-start px-2 h-8"
                    )}
                    title={t('components:PortSharingToggle.sharePortTitle')}
                >
                    <Share2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t('components:PortSharingToggle.sharePortLabel')}</span>
                </button>
            ) : (
                <div className="flex items-center h-7 rounded border border-purple-200 bg-purple-50/50 shadow-sm overflow-hidden">
                    {/* Label Part */}
                    <button
                        onClick={onClick}
                        className="h-full px-2 text-xs font-semibold text-purple-700 hover:bg-purple-100/50 transition-colors flex items-center gap-1.5"
                        title={t('components:PortSharingToggle.sharingActiveTitle')}
                    >
                        <Share2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{t('components:PortSharingToggle.sharingLabel')}</span>
                    </button>

                    {/* Divider */}
                    <div className="h-4 w-[1px] bg-purple-200/50" />

                    {/* Ports Display (Stacked like Scripts) */}
                    <div
                        className="flex flex-col justify-center h-full px-1 gap-[1px] min-w-[50px] items-center cursor-pointer hover:bg-purple-100/50"
                        onClick={onClick}
                        title={status.port_pairs.map(p => `${p.port_a} <-> ${p.port_b}`).join('\n')}
                    >
                        {status.port_pairs.length > 0 ? (
                            status.port_pairs.map((p, idx) => (
                                <span
                                    key={idx}
                                    className="text-[9px] font-bold px-1.5 rounded-sm leading-none py-[1px] bg-purple-100 text-purple-700 truncate max-w-[80px]"
                                >
                                    {p.port_a}
                                </span>
                            ))
                        ) : (
                            <span className="text-[9px] text-purple-400 font-medium">{t('components:PortSharingToggle.noPorts')}</span>
                        )}
                    </div>

                    {/* Divider */}
                    <div className="h-4 w-[1px] bg-purple-200/50" />

                    {/* Stop Button */}
                    <button
                        onClick={handleStopSharing}
                        className="h-full px-1.5 hover:bg-red-100 text-purple-400 hover:text-red-500 transition-colors flex items-center justify-center"
                        title="Stop Sharing"
                    >
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}
        </div>
    );
}
