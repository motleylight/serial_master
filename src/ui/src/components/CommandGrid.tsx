import { useState, useEffect, useRef } from 'react';
import { Play, Trash2, Plus, Loader2, Square, ChevronDown, ChevronUp, GripVertical } from 'lucide-react';
import { HexSwitch } from './ui/HexSwitch';
import { useScriptRunner } from '../hooks/useScriptRunner';
import { SerialService } from '../services/ipc';
import { useParsedCommands } from '../hooks/useParsedCommands';
import { SavedCommand } from '../lib/command-utils';
import { cn } from '../lib/utils';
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
    verticalListSortingStrategy,
    useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface CommandGridProps {
    content: string;
    setContent: (val: string) => void;
    onSend: (data: Uint8Array | number[]) => void;
    onLog: (msg: string) => void;
    connected: boolean;
    onAdd?: () => void;
    wordWrap?: 'on' | 'off';
    appendMode?: 'None' | 'CR' | 'LF' | 'CRLF';
}

const SortableCommandItem = ({
    cmd,
    onUpdate,
    onDelete,
    onSend,
    connected,
    wordWrap
}: {
    cmd: SavedCommand;
    onUpdate: (id: string, field: keyof SavedCommand, val: any) => void;
    onDelete: (id: string) => void;
    onSend: (cmd: SavedCommand) => void;
    connected: boolean;
    wordWrap: 'on' | 'off';
}) => {
    const { t } = useI18n();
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

    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const [isExpanded, setIsExpanded] = useState(false);

    const adjustHeight = () => {
        const el = textareaRef.current;
        if (el) {
            el.style.height = 'auto'; // Reset
            el.style.height = el.scrollHeight + 'px';
        }
    };

    // Auto-resize on content change or wrap mode change (only if expanded/rendered)
    useEffect(() => {
        if (isExpanded || !cmd.isScript) {
            adjustHeight();
        }
    }, [cmd.command, wordWrap, isExpanded, cmd.isScript]);

    // Initial Resize on mount
    useEffect(() => {
        if (!cmd.isScript) adjustHeight();
    }, []);

    return (
        <div
            ref={setNodeRef}
            style={style}
            className="group flex flex-row items-stretch border border-border/50 rounded-md hover:bg-muted/20 text-xs transition-colors bg-background overflow-hidden relative shadow-sm"
        >
            {/* Left Control Strip */}
            <div className="flex flex-col items-center w-6 bg-muted/30 border-r border-border/40 py-1.5 shrink-0 select-none gap-1.5">
                {/* Top Slot: Aligns with Header (22px) */}
                <div className="h-[22px] flex items-center justify-center w-full">
                    <div
                        {...attributes}
                        {...listeners}
                        className="cursor-move text-muted-foreground/40 hover:text-foreground active:text-primary transition-colors p-0.5"
                        title={t('components:CommandGrid.tooltips.dragToReorder') as string}
                    >
                        <GripVertical className="w-3.5 h-3.5" />
                    </div>
                </div>

                {/* Bottom Slot: Aligns with Content */}
                <div className="flex-1 flex justify-center w-full pt-1">
                    <button
                        onClick={() => onSend(cmd)}
                        disabled={!connected && !cmd.isScript}
                        className={cn(
                            "p-0.5 rounded-sm transition-all h-fit",
                            !connected && !cmd.isScript
                                ? "opacity-30 cursor-not-allowed"
                                : cmd.isScript
                                    ? "text-blue-600 hover:bg-blue-100/50 hover:text-blue-700 active:scale-95"
                                    : "text-green-600 hover:bg-green-100/50 hover:text-green-700 active:scale-95"
                        )}
                        title={cmd.isScript ? t('components:CommandGrid.tooltips.runScript') as string : t('components:CommandGrid.tooltips.send') as string}
                    >
                        <Play className="w-3.5 h-3.5 fill-current" />
                    </button>
                </div>
            </div>

            {/* Right Content Area */}
            <div className="flex-1 flex flex-col min-w-0 py-1.5 px-2 gap-1.5">
                {/* Header: Name + Actions */}
                <div className="flex items-center justify-between gap-1 min-h-[22px]">
                    <input
                        className="flex-1 bg-transparent font-medium border-none focus:ring-0 p-0 px-1 text-foreground placeholder-muted-foreground/50 transition-colors focus:placeholder-transparent outline-none truncate min-w-0"
                        value={cmd.name}
                        onChange={(e) => onUpdate(cmd.id, 'name', e.target.value)}
                        placeholder={t('components:CommandGrid.placeholders.commandName') as string}
                    />

                    <div className="flex items-center gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200 shrink-0">
                        {/* Type Toggle or Expand */}
                        {cmd.isScript ? (
                            <button
                                onClick={() => setIsExpanded(!isExpanded)}
                                className="p-0.5 text-muted-foreground hover:text-primary rounded-sm transition-colors"
                                title={isExpanded ? t('components:CommandGrid.tooltips.collapse') as string : t('components:CommandGrid.tooltips.expand') as string}
                            >
                                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                        ) : (
                            <HexSwitch
                                checked={cmd.isHex}
                                onChange={(val) => onUpdate(cmd.id, 'isHex', val)}
                                size="xs"
                            />
                        )}

                        {/* Delete */}
                        <button
                            onClick={() => onDelete(cmd.id)}
                            className="p-0.5 text-muted-foreground/60 hover:text-red-500 rounded-sm transition-colors"
                            title={t('components:CommandGrid.tooltips.delete') as string}
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </div>

                {/* Body: Command Content */}
                <div className="w-full relative min-h-0">
                    {(cmd.isScript && !isExpanded) ? (
                        <div
                            className="w-full bg-muted/60 rounded border border-transparent px-1.5 py-1 font-mono text-[10px] text-blue-600 truncate cursor-pointer hover:bg-muted/80 transition-colors select-none"
                            onClick={() => setIsExpanded(true)}
                            title={t('components:CommandGrid.tooltips.clickToExpandScript') as string}
                        >
                            {cmd.command.split('\n')[0] || t('components:CommandGrid.comments.emptyScript') as string}
                            <span className="text-muted-foreground/50 ml-1.5 text-[9px]">
                                {cmd.command.split('\n').filter(l => l.trim()).length > 1 ? `+${cmd.command.split('\n').filter(l => l.trim()).length - 1} lines` : ''}
                            </span>
                        </div>
                    ) : (
                        <textarea
                            ref={textareaRef}
                            className={cn(
                                "w-full bg-muted/60 rounded border border-transparent hover:border-border/60 focus:border-primary/50 focus:bg-background focus:outline-none px-1.5 py-1 font-mono text-[10px] leading-relaxed transition-all resize-none overflow-hidden block",
                                wordWrap === 'on' ? 'whitespace-pre-wrap' : 'whitespace-pre',
                                cmd.isScript && "text-blue-600"
                            )}
                            value={cmd.command}
                            onChange={(e) => {
                                onUpdate(cmd.id, 'command', e.target.value);
                            }}
                            placeholder={cmd.isScript ? t('components:CommandGrid.placeholders.javascriptCode') as string : (cmd.isHex ? t('components:CommandGrid.placeholders.hexData') as string : t('components:CommandGrid.placeholders.textData') as string)}
                            rows={1}
                            style={{ minHeight: '26px' }}
                            spellCheck={false}
                        />
                    )}
                </div>
            </div>
        </div>
    );
};


export function CommandGrid({ content, setContent, onSend, onLog, connected, onAdd, wordWrap = 'off', appendMode = 'None' }: CommandGridProps) {
    const { t } = useI18n();
    const { commands, updateCommands } = useParsedCommands(content, setContent);

    // --- DnD Sensors ---
    const sensors = useSensors(
        useSensor(PointerSensor, {
            activationConstraint: {
                distance: 5, // Require 5px movement to start drag (prevents accidental drag on click)
            },
        }),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;

        if (active.id !== over?.id) {
            const oldIndex = commands.findIndex((c) => c.id === active.id);
            const newIndex = commands.findIndex((c) => c.id === over?.id);

            if (oldIndex !== -1 && newIndex !== -1) {
                const newItems = arrayMove(commands, oldIndex, newIndex);
                updateCommands(newItems);
            }
        }
    };

    // --- Script Runner ---
    const { run: runScript, terminate: stopScript, feedData, status: scriptStatus } = useScriptRunner({
        onSend: (data) => {
            if (connected) onSend(data);
        },
        onLog: (msg) => onLog(msg),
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


    const updateCommand = (id: string, field: keyof SavedCommand, value: any) => {
        const newCommands = commands.map(c =>
            c.id === id ? { ...c, [field]: value } : c
        );
        updateCommands(newCommands);
    };

    const handleDelete = (id: string) => {
        const newCommands = commands.filter(c => c.id !== id);
        updateCommands(newCommands);
    };

    const executeCommand = (cmd: SavedCommand) => {
        if (cmd.isScript) {
            runScript(cmd.command, commands.map(c => c.isHex ? `*${c.command}*` : c.command));
            return;
        }

        if (!connected) return;
        try {
            let data: Uint8Array;
            if (cmd.isHex) {
                const cleanHex = cmd.command.replace(/[^0-9A-Fa-f]/g, '');
                const bytes = new Uint8Array(cleanHex.length / 2);
                for (let i = 0; i < cleanHex.length; i += 2) {
                    bytes[i / 2] = parseInt(cleanHex.substring(i, i + 2), 16);
                }
                data = bytes;
            } else {
                let textToSend = cmd.command;
                if (appendMode === 'CR') textToSend += '\r';
                else if (appendMode === 'LF') textToSend += '\n';
                else if (appendMode === 'CRLF') textToSend += '\r\n';
                data = new TextEncoder().encode(textToSend);
            }
            onSend(data);
        } catch (e) {
            console.error("Command Execution Error", e);
        }
    };

    return (
        <div className="h-full overflow-y-auto p-2 space-y-1">
            {/* Global status indicator for scripts */}
            {scriptStatus === 'running' && (
                <div className="flex items-center justify-between bg-blue-50 px-2 py-1 rounded text-xs text-blue-700 mb-2 border border-blue-200">
                    <div className="flex items-center gap-2">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        <span>{t('components:CommandGrid.status.scriptRunning') as string}</span>
                    </div>
                    <button onClick={stopScript} className="p-0.5 hover:bg-blue-100 rounded">
                        <Square className="w-3 h-3 fill-current" />
                    </button>
                </div>
            )}

            <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
            >
                <SortableContext
                    items={commands.map(c => c.id)}
                    strategy={verticalListSortingStrategy}
                >
                    {commands.map(cmd => (
                        <SortableCommandItem
                            key={cmd.id}
                            cmd={cmd}
                            onUpdate={updateCommand}
                            onDelete={handleDelete}
                            onSend={executeCommand}
                            connected={connected}
                            wordWrap={wordWrap}
                        />
                    ))}
                </SortableContext>
            </DndContext>

            <div className="pt-2 pb-8">
                <button
                    onClick={onAdd}
                    className="flex items-center justify-center w-full py-2 border-2 border-dashed border-border/60 hover:border-primary/50 rounded-md text-muted-foreground hover:text-primary transition-colors gap-2"
                >
                    <Plus className="w-4 h-4" />
                    <span className="text-xs font-medium">{t('components:CommandGrid.buttons.addCommand') as string}</span>
                </button>
            </div>
        </div>
    );
}
