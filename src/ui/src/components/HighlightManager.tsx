import React, { useState, useEffect } from 'react';
import { useAppConfig, HighlightRule } from '../hooks/useAppConfig';
import { SerialService, SerialPortInfo } from '../services/ipc';
import {
    X, Plus, Trash2, Check,
    Highlighter, Monitor, Globe,
    Palette
} from "lucide-react";
import { useI18n } from '../i18n/hooks';
import { cn } from '../lib/utils';
// uuid removed

const PRESET_COLORS = [
    '#EF4444', // Red
    '#F97316', // Orange
    '#F59E0B', // Amber
    '#22C55E', // Green
    '#06B6D4', // Cyan
    '#3B82F6', // Blue
    '#A855F7', // Purple
    '#EC4899', // Pink
];

interface HighlightManagerProps {
    isOpen: boolean;
    onClose: () => void;
}

export const HighlightManager: React.FC<HighlightManagerProps> = ({
    isOpen,
    onClose
}) => {
    const { t } = useI18n();
    const { config, updateHighlightConfig } = useAppConfig();
    const [rules, setRules] = useState<HighlightRule[]>([]);
    const [ports, setPorts] = useState<SerialPortInfo[]>([]);

    useEffect(() => {
        if (isOpen) {
            setRules(config.highlights?.rules || []);
            loadPorts();
        }
    }, [isOpen, config.highlights]);

    const loadPorts = async () => {
        try {
            const list = await SerialService.getPorts();
            setPorts(list);
        } catch (e) {
            console.error(e);
        }
    };

    const handleSave = () => {
        updateHighlightConfig({ rules });
        onClose();
    };

    const handleAddRule = () => {
        const newRule: HighlightRule = {
            id: window.crypto.randomUUID(),
            keyword: '',
            color: PRESET_COLORS[0],
            active: true,
            isRegex: false,
            caseSensitive: false,
            scope: 'global',
            isBackground: false
        };
        // Add to top
        setRules([newRule, ...rules]);
    };

    const handleRemoveRule = (id: string) => {
        setRules(rules.filter(r => r.id !== id));
    };

    const updateRule = (id: string, updates: Partial<HighlightRule>) => {
        setRules(rules.map(r => r.id === id ? { ...r, ...updates } : r));
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-[2px]">
            <div className="bg-background border border-border shadow-2xl rounded-xl w-[800px] max-w-[95vw] h-[600px] max-h-[90vh] flex flex-col text-foreground animate-in fade-in zoom-in-95 duration-200">

                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-border">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-primary/10 rounded-full">
                            <Highlighter className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                            <h3 className="font-semibold text-lg leading-none">{t('components:HighlightManager.title')}</h3>
                            <p className="text-xs text-muted-foreground mt-1">{t('components:HighlightManager.description')}</p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-muted rounded-full text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-hidden relative flex flex-col">
                    {/* Toolbar */}
                    <div className="p-4 border-b border-border bg-muted/20 flex justify-between items-center">
                        <button
                            onClick={handleAddRule}
                            className="text-sm flex items-center gap-1 text-primary hover:text-primary/80 font-medium px-3 py-1.5 bg-primary/10 hover:bg-primary/20 rounded-md transition-colors"
                        >
                            <Plus className="w-4 h-4" />
                            {t('components:HighlightManager.addRule')}
                        </button>
                        <div className="text-xs text-muted-foreground flex items-center gap-2">
                            <span>{rules.length} {t('components:HighlightManager.rules')}</span>
                        </div>
                    </div>

                    {/* Rules List */}
                    <div className="flex-1 overflow-y-auto p-4 space-y-2">
                        {rules.length === 0 && (
                            <div className="flex flex-col items-center justify-center h-full text-muted-foreground opacity-50 gap-2">
                                <Highlighter className="w-12 h-12" />
                                <span>{t('components:HighlightManager.noRules')}</span>
                            </div>
                        )}
                        {rules.map((rule) => (
                            <div key={rule.id} className="flex items-center gap-3 p-3 border border-border rounded-md bg-card hover:border-primary/50 transition-colors group">
                                {/* Active Toggle */}
                                <input
                                    type="checkbox"
                                    className="h-4 w-4 rounded border-input text-primary focus:ring-primary cursor-pointer shrink-0"
                                    checked={rule.active}
                                    onChange={(e) => updateRule(rule.id, { active: e.target.checked })}
                                />

                                {/* Color Picker */}
                                {/* Color Picker (Foreground Only) */}
                                <div className="relative shrink-0">
                                    <details className="group/details relative" onBlur={(e) => {
                                        // Close on blur (click outside)
                                        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                                            e.currentTarget.removeAttribute('open');
                                        }
                                    }}>
                                        <summary className="list-none cursor-pointer outline-none">
                                            <div
                                                className="w-10 h-8 rounded border border-input flex items-center justify-center transition-colors hover:border-primary/50 relative overflow-hidden bg-background"
                                                title={t('components:HighlightManager.colors')}
                                            >
                                                <span className="text-lg font-bold" style={{ color: rule.color }}>A</span>
                                            </div>
                                        </summary>

                                        <div className="absolute top-full left-0 z-50 mt-2 w-64 p-4 rounded-lg border border-border bg-popover shadow-xl animate-in fade-in zoom-in-95 duration-200">
                                            {/* Presets */}
                                            <div className="mb-4">
                                                <label className="text-xs font-medium text-muted-foreground block mb-2">{t('components:HighlightManager.colors')}</label>
                                                <div className="grid grid-cols-4 gap-2">
                                                    {PRESET_COLORS.map(c => (
                                                        <button
                                                            key={c}
                                                            onClick={() => updateRule(rule.id, { color: c, isBackground: false })}
                                                            className={cn(
                                                                "w-full h-8 rounded-md border border-border/50 hover:border-primary/50 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/20",
                                                                rule.color.toLowerCase() === c.toLowerCase() && "ring-2 ring-primary border-primary"
                                                            )}
                                                            style={{ backgroundColor: c }}
                                                        />
                                                    ))}
                                                </div>
                                            </div>

                                            {/* Custom */}
                                            <div className="relative">
                                                <input
                                                    type="color"
                                                    value={rule.color}
                                                    onChange={(e) => updateRule(rule.id, { color: e.target.value, isBackground: false })}
                                                    className="w-full h-8 opacity-0 cursor-pointer absolute inset-0 z-10"
                                                />
                                                <div className="w-full h-8 rounded-md border border-input bg-background hover:bg-accent flex items-center justify-center text-xs gap-2">
                                                    <Palette className="w-3.5 h-3.5" />
                                                    <span className="uppercase">{rule.color}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </details>
                                </div>

                                {/* Keyword Input */}
                                <div className="flex-1 min-w-0">
                                    <input
                                        type="text"
                                        placeholder={t('components:HighlightManager.keywordPlaceholder')}
                                        value={rule.keyword}
                                        onChange={(e) => updateRule(rule.id, { keyword: e.target.value })}
                                        className="w-full h-8 px-3 rounded border border-input bg-background/50 text-sm focus:outline-none focus:border-primary font-mono"
                                    />
                                </div>

                                {/* Options */}
                                <div className="flex items-center gap-1 shrink-0">
                                    <button
                                        onClick={() => updateRule(rule.id, { isRegex: !rule.isRegex })}
                                        className={cn(
                                            "w-8 h-8 flex items-center justify-center rounded border transition-colors text-xs font-mono font-bold",
                                            rule.isRegex ? "border-primary bg-primary/10 text-primary" : "border-transparent text-muted-foreground hover:bg-muted"
                                        )}
                                        title={t('components:HighlightManager.regex')}
                                    >
                                        .*
                                    </button>
                                    <button
                                        onClick={() => updateRule(rule.id, { caseSensitive: !rule.caseSensitive })}
                                        className={cn(
                                            "w-8 h-8 flex items-center justify-center rounded border transition-colors text-xs font-bold",
                                            rule.caseSensitive ? "border-primary bg-primary/10 text-primary" : "border-transparent text-muted-foreground hover:bg-muted"
                                        )}
                                        title={t('components:HighlightManager.caseSensitive')}
                                    >
                                        Aa
                                    </button>
                                </div>

                                {/* Scope */}
                                <div className="w-32 shrink-0">
                                    <div className="relative">
                                        <select
                                            value={rule.scope}
                                            onChange={(e) => updateRule(rule.id, { scope: e.target.value })}
                                            className="w-full h-8 pl-8 pr-2 rounded border border-input bg-background/50 text-xs focus:outline-none focus:border-primary appearance-none cursor-pointer"
                                        >
                                            <option value="global">{t('components:HighlightManager.scopeGlobal')}</option>
                                            {ports.map(p => (
                                                <option key={p.port_name} value={p.port_name}>{p.port_name}</option>
                                            ))}
                                            {/* If scope is set to a port that is not currently connected, keep it in option list */}
                                            {rule.scope !== 'global' && !ports.find(p => p.port_name === rule.scope) && (
                                                <option value={rule.scope}>{rule.scope} ({t('components:HighlightManager.offline')})</option>
                                            )}
                                        </select>
                                        <div className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none">
                                            {rule.scope === 'global' ?
                                                <Globe className="w-3.5 h-3.5" /> :
                                                <Monitor className="w-3.5 h-3.5" />
                                            }
                                        </div>
                                    </div>
                                </div>

                                {/* Delete */}
                                <button
                                    onClick={() => handleRemoveRule(rule.id)}
                                    className="p-2 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded transition-colors shrink-0"
                                    title={t('components:HighlightManager.delete')}
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        ))}
                    </div>

                    {/* Footer Actions */}
                    <div className="p-4 border-t border-border flex justify-end gap-3 bg-muted/10">
                        <button
                            onClick={handleSave}
                            className="h-9 px-4 bg-primary text-primary-foreground hover:bg-primary/90 rounded-md flex items-center gap-2 text-sm font-medium shadow-sm transition-colors"
                        >
                            <Check className="w-4 h-4" />
                            {t('common:confirm')}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};
