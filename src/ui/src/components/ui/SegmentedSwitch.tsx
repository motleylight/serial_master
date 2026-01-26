import { cn } from '../../lib/utils';
import { useI18n } from '../../i18n/hooks';

interface SegmentedSwitchProps {
    value: 'ASCII' | 'HEX';
    onChange: (value: 'ASCII' | 'HEX') => void;
    className?: string;
    size?: 'sm' | 'md' | 'xs';
}

export function SegmentedSwitch({ value, onChange, className, size = 'sm' }: SegmentedSwitchProps) {
    const { t } = useI18n();

    return (
        <div
            className={cn(
                "inline-flex bg-muted p-0.5 rounded-lg select-none border border-border/50",
                size === 'xs' ? "h-5 text-[9px] p-[1px] rounded" : size === 'sm' ? "h-6 text-[10px]" : "h-8 text-xs",
                className
            )}
        >
            <button
                type="button"
                onClick={() => onChange('ASCII')}
                className={cn(
                    "flex items-center justify-center rounded-md font-medium transition-all focus:outline-none px-2",
                    value === 'ASCII'
                        ? "bg-white text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                )}
            >
                {t('common:ascii') as string}
            </button>
            <button
                type="button"
                onClick={() => onChange('HEX')}
                className={cn(
                    "flex items-center justify-center rounded-md font-medium transition-all focus:outline-none px-2",
                    value === 'HEX'
                        ? "bg-white text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                )}
            >
                {t('common:hex') as string}
            </button>
        </div>
    );
}
