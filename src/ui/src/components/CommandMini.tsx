import { Maximize2, Loader2, Check, Folder } from 'lucide-react';
import { useRef, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../lib/utils';
import { useScriptRunner } from '../hooks/useScriptRunner';
import { SerialService } from '../services/ipc';
import { useParsedCommands } from '../hooks/useParsedCommands';
import { SavedCommand } from '../lib/command-utils';
import { useI18n } from '../i18n/hooks';

import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    DragEndEvent
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    rectSortingStrategy,
    useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface CommandMiniProps {
    content: string;
    // Optional because some consumers might not support editing/reordering yet (though we will fix them)
    setContent?: (val: string) => void;
    onSend: (data: Uint8Array | number[]) => void;
    onLog?: (msg: string) => void;
    connected: boolean;
    appendMode?: 'None' | 'CR' | 'LF' | 'CRLF';
    onClose?: () => void;

    // File Switching
    filePath?: string;
    availableFiles?: string[];
    onFileChange?: (path: string) => void;
}

const SortableMiniItem = ({
    cmd,
    onClick,
    disabled,
    isHex
}: {
    cmd: SavedCommand;
    onClick: () => void;
    disabled: boolean;
    isHex: boolean;
}) => {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging
    } = useSortable({ id: cmd.id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 10 : 1,
        opacity: isDragging ? 0.5 : 1
    };

    return (
        <button
            ref={setNodeRef}
            style={style}
            {...attributes}
            {...listeners}
            onClick={onClick}
            disabled={disabled}
            className={cn(
                "h-6 px-2.5 rounded-full text-xs font-medium transition-all flex items-center justify-center relative touch-none select-none", // select-none and touch-none for DnD
                "border",
                !disabled
                    ? (cmd.isScript
                        ? "bg-slate-50 hover:bg-slate-100 border-blue-200 hover:border-blue-300 text-slate-600 hover:text-slate-900 hover:shadow active:translate-y-0.5 active:shadow-sm"
                        : "bg-slate-50 hover:bg-slate-100 border-slate-200 hover:border-slate-300 text-slate-600 hover:text-slate-900 hover:shadow active:translate-y-0.5 active:shadow-sm")
                    : "bg-white border-zinc-200 text-zinc-500 cursor-not-allowed",
                isHex && "font-mono"
            )}
            title={cmd.command}
        >
            {cmd.name || cmd.command.slice(0, 20)}
        </button>
    );
};

export function CommandMini({
    content,
    setContent,
    onSend,
    onLog,
    connected,
    appendMode = 'None',
    onClose,
    filePath,
    availableFiles,
    onFileChange
}: CommandMiniProps) {
    const { t } = useI18n();
    // Only enable parsing hook if setContent is provided, effectively enabling DnD logic.
    // If not provided (legacy usage), we should fallback? 
    // Actually useParsedCommands works fine even if we don't call updateCommands (read-only).
    // So we pass a dummy setter if undefined.
    const noop = () => { };
    const { commands, updateCommands } = useParsedCommands(content, setContent || noop);

    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [dropdownPos, setDropdownPos] = useState({ bottom: 0, left: 0 });
    const triggerRef = useRef<HTMLButtonElement>(null);

    const toggleDropdown = () => {
        if (!isDropdownOpen && triggerRef.current) {
            const rect = triggerRef.current.getBoundingClientRect();
            // Position above the button (bottom-up)
            setDropdownPos({
                bottom: window.innerHeight - rect.top + 5, // 5px gap
                left: rect.left
            });
            setIsDropdownOpen(true);
        } else {
            setIsDropdownOpen(false);
        }
    };

    // Close on click outside (check portal logic)
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (isDropdownOpen && triggerRef.current && !triggerRef.current.contains(event.target as Node)) {
                // We also need to check if click is inside the portal content.
                // Since portal is in document.body, a simple ref check on trigger isn't enough?
                // Actually, if we use a ref for the dropdown content, we can check that.
                // But the content is in a Portal.
                const target = event.target as HTMLElement;
                if (!target.closest('[data-command-mini-dropdown]')) {
                    setIsDropdownOpen(false);
                }
            }
        };

        if (isDropdownOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isDropdownOpen]);

    // --- Script Runner ---
    const { run: runScript, terminate: stopScript, feedData, status: scriptStatus } = useScriptRunner({
        onSend: (data) => {
            if (connected) onSend(data);
        },
        onLog: (msg) => onLog?.(msg),
        onError: (err) => console.error("Script Error:", err)
    });

    // Listen to incoming data for 'recv'
    useEffect(() => {
        let unlisten: any = null;
        const setup = async () => {
            unlisten = await SerialService.listen((_portId, data) => {
                feedData(data);
            });
        };
        setup();
        return () => {
            if (unlisten) unlisten();
        };
    }, [feedData]);

    // DnD Sensors
    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 5, // 5px drag threshold to differentiate from click
            },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        if (!setContent) return; // Read-only mode

        if (active.id !== over?.id) {
            const oldIndex = commands.findIndex((c) => c.id === active.id);
            const newIndex = commands.findIndex((c) => c.id === over?.id);

            if (oldIndex !== -1 && newIndex !== -1) {
                const newItems = arrayMove(commands, oldIndex, newIndex);
                updateCommands(newItems);
            }
        }
    };

    const executeCommand = (cmd: SavedCommand) => {
        // Scripts: Run via runner
        if (cmd.isScript) {
            runScript(cmd.command, commands.map(c => c.isHex ? `*${c.command}*` : c.command));
            return;
        }

        if (!connected) return;

        try {
            let data: Uint8Array;
            let isHexCommand = cmd.isHex;
            let commandText = cmd.command;

            // Auto-detect *AA BB* hex format if not explicitly hex
            if (!isHexCommand && commandText.trim().startsWith('*') && commandText.trim().endsWith('*') && commandText.length > 2) {
                isHexCommand = true;
                commandText = commandText.trim().slice(1, -1);
            }

            if (isHexCommand) {
                // Parse hex string
                const cleanHex = commandText.replace(/[^0-9A-Fa-f]/g, '');
                if (cleanHex.length % 2 !== 0) {
                    console.error('Invalid hex string');
                    return;
                }
                const bytes = new Uint8Array(cleanHex.length / 2);
                for (let i = 0; i < cleanHex.length; i += 2) {
                    bytes[i / 2] = parseInt(cleanHex.substring(i, i + 2), 16);
                }
                data = bytes;
            } else {
                // Text command with append mode
                let textToSend = cmd.command; // Use original text for normal commands
                if (appendMode === 'CR') textToSend += '\r';
                if (appendMode === 'LF') textToSend += '\n';
                if (appendMode === 'CRLF') textToSend += '\r\n';
                data = new TextEncoder().encode(textToSend);
            }

            onSend(data);
        } catch (error) {
            console.error('Failed to execute command:', error);
        }
    };

    if (commands.length === 0) {
        return (
            <div className="flex items-center gap-2 px-2 py-1">
                <span className="text-xs text-muted-foreground bg-white/80 px-2 py-0.5 rounded shadow-sm">{t('components:CommandManager.noCommands') as string}</span>
                {onClose && (
                    <button
                        onClick={onClose}
                        className="p-1 rounded text-muted-foreground/60 hover:text-muted-foreground hover:bg-black/5 transition-colors"
                        title="Restore Sidebar"
                    >
                        <Maximize2 className="w-3.5 h-3.5" />
                    </button>
                )}
            </div>
        );
    }

    return (
        <div className="flex items-center gap-1 px-2 py-1 flex-wrap">
            {/* File Switcher */}
            {availableFiles && availableFiles.length > 0 && onFileChange && (
                <div className="relative group mr-1">
                    <button
                        ref={triggerRef}
                        onClick={toggleDropdown}
                        className="h-6 w-7 rounded-full border border-border/50 bg-white/50 hover:bg-white hover:border-border hover:text-foreground text-muted-foreground shadow-sm flex items-center justify-center transition-all outline-none shrink-0"
                        title={`Switch command file (${filePath?.split(/[/\\]/).pop()})`}
                    >
                        <Folder className="w-3.5 h-3.5" />
                    </button>

                    {isDropdownOpen && createPortal(
                        <div
                            data-command-mini-dropdown
                            style={{ bottom: dropdownPos.bottom, left: dropdownPos.left }}
                            className="fixed z-[9999] mb-1 w-48 bg-popover/95 backdrop-blur-sm border border-border rounded-md shadow-lg flex flex-col p-1 animate-in fade-in zoom-in-95 duration-100 origin-bottom-left"
                        >
                            {availableFiles.map(f => (
                                <button
                                    key={f}
                                    className={`flex items-center justify-between px-2 py-1.5 rounded-sm text-xs cursor-pointer w-full text-left transition-colors group ${f === filePath ? 'bg-primary/10 text-primary' : 'hover:bg-accent text-foreground'}`}
                                    onClick={() => {
                                        onFileChange(f);
                                        setIsDropdownOpen(false);
                                    }}
                                >
                                    <span className="truncate flex-1">{f.split(/[/\\]/).pop()}</span>
                                    {f === filePath && <Check className="w-3 h-3 ml-1 opacity-50" />}
                                </button>
                            ))}
                        </div>,
                        document.body
                    )}
                </div>
            )}

            <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
            >
                <SortableContext
                    items={commands.map(c => c.id)}
                    strategy={rectSortingStrategy}
                >
                    {commands.map(cmd => (
                        <SortableMiniItem
                            key={cmd.id}
                            cmd={cmd}
                            onClick={() => executeCommand(cmd)}
                            disabled={!connected}
                            isHex={cmd.isHex}
                        />
                    ))}
                </SortableContext>
            </DndContext>

            {/* Script Status Indicator / Stop Button */}
            {scriptStatus === 'running' && (
                <button
                    onClick={stopScript}
                    className={cn(
                        "h-6 px-2.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5",
                        "border shadow-sm",
                        "bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 hover:border-blue-300"
                    )}
                    title="Stop Script"
                >
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Stop
                </button>
            )}

            {/* Restore/Maximize Button - Redesigned */}
            {onClose && (
                <button
                    onClick={onClose}
                    className={cn(
                        "h-6 px-2.5 rounded-full text-xs font-medium transition-all flex items-center gap-1.5 ml-auto",
                        "text-muted-foreground hover:text-foreground hover:bg-muted/60"
                    )}
                    title="Expand Sidebar"
                >
                    <Maximize2 className="w-3.5 h-3.5" />
                </button>
            )}
        </div>
    );
}
