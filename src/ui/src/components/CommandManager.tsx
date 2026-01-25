import { useState, Dispatch, SetStateAction, useRef, useEffect } from 'react';
import { Save, FolderOpen, LayoutGrid, FileText, WrapText, Minimize2, X, ChevronDown, Plus, Check, File } from 'lucide-react';
import { save, open } from '@tauri-apps/plugin-dialog';
import { writeTextFile } from '@tauri-apps/plugin-fs';
import { CommandEditor } from './CommandEditor';
import { CommandGrid } from './CommandGrid';
import { convertToRelativeIfPossible } from '../utils/pathUtils';
import { useI18n } from '../i18n/hooks';

interface CommandManagerProps {
    onSend: (data: Uint8Array | number[]) => void;
    onLog: (msg: string) => void;
    connected: boolean;
    filePath: string;
    onFilePathChange: (path: string) => void;
    content: string;
    setContent: Dispatch<SetStateAction<string>>;
    onMiniToggle?: () => void;
    appendMode: 'None' | 'CR' | 'LF' | 'CRLF';
    setAppendMode: (mode: 'None' | 'CR' | 'LF' | 'CRLF') => void;
    availableFiles?: string[];
    onFileAdded?: (path: string) => void;
    onFileRemoved?: (path: string) => void;
}

export function CommandManager({ onSend, onLog, connected, filePath, onFilePathChange, content, setContent, onMiniToggle, appendMode, setAppendMode, availableFiles = [], onFileAdded, onFileRemoved }: CommandManagerProps) {
    const { t } = useI18n();
    const [viewMode, setViewMode] = useState<'editor' | 'grid'>('grid');
    const [wordWrap, setWordWrap] = useState<'on' | 'off'>('off');
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setIsDropdownOpen(false);
            }
        };

        if (isDropdownOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [isDropdownOpen]);




    // --- Handlers ---
    const handleAdd = () => {
        setContent(prev => {
            const prefix = prev.trim() ? '\n\n' : '';
            return prev + prefix + '# New Command\ncommand_here';
        });
    };

    const handleCreateNew = async () => {
        try {
            const path = await save({
                title: t('components:CommandManager.createNewCommandFile'),
                filters: [{ name: t('components:CommandManager.markdownFile'), extensions: ['md'] }],
                defaultPath: 'new_commands.md'
            });

            if (path) {
                await writeTextFile(path, '');
                const relPath = await convertToRelativeIfPossible(path);
                if (onFileAdded) {
                    onFileAdded(relPath);
                } else {
                    onFilePathChange(relPath);
                }
            }
        } catch (err) {
            console.error('Failed to create file:', err);
        }
    };

    const handleOpen = async () => {
        try {
            const selected = await open({
                multiple: false,
                filters: [{
                    name: t('components:CommandManager.commandFiles'),
                    extensions: ['md', 'txt', 'yaml', 'yml', 'log']
                }]
            });
            if (selected && typeof selected === 'string') {
                const relPath = await convertToRelativeIfPossible(selected);
                if (onFileAdded) {
                    onFileAdded(relPath);
                } else {
                    onFilePathChange(relPath);
                }
            }
        } catch (err) {
            console.error('Failed to open file:', err);
        }
    };

    const handleSaveAs = async () => {
        try {
            const path = await save({
                filters: [{
                    name: 'Markdown File',
                    extensions: ['md']
                }, {
                    name: 'Text File',
                    extensions: ['txt']
                }],
                defaultPath: filePath.replace(/\.(yaml|yml|txt)$/, '.md') || 'commands.md'
            });

            if (!path) return;

            await writeTextFile(path, content);
            const relPath = await convertToRelativeIfPossible(path);
            if (onFileAdded) {
                onFileAdded(relPath);
            } else {
                onFilePathChange(relPath);
            }
        } catch (err) {
            console.error('Failed to save as:', err);
        }
    };



    return (
        <div className="flex flex-col h-full border border-border/40 rounded-md bg-white shadow-sm overflow-hidden">
            {/* Header (Two Rows) */}
            <div className="flex flex-col bg-muted/30 border-b border-border">
                {/* Row 1: File Info & File Actions */}
                <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/40 relative z-10">
                    <div className="flex flex-col min-w-0 flex-1 mr-2">
                        <div className="flex items-center gap-2 relative" ref={dropdownRef}>
                            <span className="text-xs font-semibold text-foreground shrink-0 select-none">{t('components:CommandManager.title')}</span>

                            {/* Dropdown Trigger */}
                            <button
                                onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                                className="flex items-center gap-1.5 text-[10px] text-muted-foreground bg-muted/30 hover:bg-muted/60 border border-border/30 hover:border-border/60 rounded px-2 py-0.5 max-w-[220px] transition-all outline-none"
                                title={t('components:CommandManager.switchCommandFile')}
                            >
                                <span className="truncate flex-1 font-medium">
                                    {filePath ? filePath.split(/[/\\]/).pop() : t('components:CommandManager.selectFile')}
                                </span>
                                <ChevronDown className={`w-3 h-3 transition-transform duration-200 ${isDropdownOpen ? 'rotate-180' : ''}`} />
                            </button>

                            {/* Dropdown Menu */}
                            {isDropdownOpen && (
                                <div className="absolute top-full left-0 mt-1 w-64 bg-popover/95 backdrop-blur-sm border border-border rounded-md shadow-lg flex flex-col p-1 z-50 animate-in fade-in zoom-in-95 duration-100 origin-top-left">
                                    <div className="flex flex-col gap-0.5 max-h-[300px] overflow-y-auto custom-scrollbar">
                                        <div className="px-2 py-1 text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
                                            {t('components:CommandManager.openFiles')}
                                        </div>
                                        {availableFiles.map(f => (
                                            <div
                                                key={f}
                                                className={`flex items-center justify-between px-2 py-1.5 rounded-sm cursor-pointer group ${f === filePath ? 'bg-primary/10 text-primary' : 'hover:bg-accent text-foreground'}`}
                                                onClick={() => {
                                                    if (f !== filePath) onFilePathChange(f);
                                                    setIsDropdownOpen(false);
                                                }}
                                            >
                                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                                    <File className="w-3.5 h-3.5 opacity-70" />
                                                    <span className="text-xs truncate">{f.split(/[/\\]/).pop()}</span>
                                                </div>
                                                {(onFileRemoved) && (
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onFileRemoved(f);
                                                        }}
                                                        className="p-1 rounded hover:bg-red-100 hover:text-red-500 text-muted-foreground/30 opacity-0 group-hover:opacity-100 transition-all"
                                                        title={t('components:CommandManager.closeFile')}
                                                    >
                                                        <X className="w-3 h-3" />
                                                    </button>
                                                )}
                                                {f === filePath && <Check className="w-3 h-3 ml-1 opacity-50" />}
                                            </div>
                                        ))}
                                        {availableFiles.length === 0 && (
                                            <div className="px-2 py-1 text-xs text-muted-foreground italic">{t('components:CommandManager.noOpenFiles')}</div>
                                        )}
                                    </div>

                                    <div className="h-[1px] bg-border/50 my-1 mx-1" />

                                    <button
                                        onClick={() => {
                                            handleOpen();
                                            setIsDropdownOpen(false);
                                        }}
                                        className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-xs hover:bg-accent text-foreground transition-colors text-left"
                                    >
                                        <FolderOpen className="w-3.5 h-3.5 text-blue-500" />
                                        <span>{t('components:CommandManager.openFile')}</span>
                                    </button>
                                    <button
                                        onClick={() => {
                                            handleCreateNew();
                                            setIsDropdownOpen(false);
                                        }}
                                        className="flex items-center gap-2 px-2 py-1.5 rounded-sm text-xs hover:bg-accent text-foreground transition-colors text-left"
                                    >
                                        <Plus className="w-3.5 h-3.5 text-green-500" />
                                        <span>{t('components:CommandManager.newBlankFile')}</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex gap-0.5 shrink-0">
                        {/* Short access to Save As (User request 3 calls for Save As logic for Save) */}
                        <button onClick={handleSaveAs} className="p-1 hover:bg-accent/50 rounded border border-transparent hover:border-border text-muted-foreground hover:text-foreground transition-colors" title={t('components:CommandManager.saveAs')}>
                            <Save className="w-3.5 h-3.5" />
                        </button>
                        {onMiniToggle && (
                            <button
                                onClick={onMiniToggle}
                                className="p-1 rounded border transition-colors ml-1 hover:bg-accent/50 border-transparent hover:border-border text-muted-foreground hover:text-foreground"
                                title={t('components:CommandManager.minimizeToBannerMode')}
                            >
                                <Minimize2 className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>
                </div>

                {/* Row 2: View Controls & Settings */}
                <div className="flex items-center justify-between px-2 py-1.5 gap-2 bg-muted/20">
                    {/* Left: View Switcher */}
                    <div className="flex bg-muted rounded p-0.5 border border-border/50 shadow-sm">
                        <button
                            onClick={() => setViewMode('grid')}
                            className={`px-2 py-0.5 rounded-[3px] text-[10px] flex items-center gap-1.5 transition-all ${viewMode === 'grid' ? 'bg-white shadow text-primary font-medium' : 'text-muted-foreground hover:text-foreground hover:bg-black/5'}`}
                            title={t('components:CommandManager.gridView')}
                        >
                            <LayoutGrid className="w-3 h-3" />
                            {t('components:CommandManager.grid')}
                        </button>
                        <button
                            onClick={() => setViewMode('editor')}
                            className={`px-2 py-0.5 rounded-[3px] text-[10px] flex items-center gap-1.5 transition-all ${viewMode === 'editor' ? 'bg-white shadow text-primary font-medium' : 'text-muted-foreground hover:text-foreground hover:bg-black/5'}`}
                            title={t('components:CommandManager.editorView')}
                        >
                            <FileText className="w-3 h-3" />
                            {t('components:CommandManager.editor')}
                        </button>
                    </div>

                    {/* Right: Options */}
                    <div className="flex items-center gap-2">
                        {/* Word Wrap */}
                        <button
                            onClick={() => setWordWrap(w => w === 'on' ? 'off' : 'on')}
                            className={`p-1 rounded border transition-colors ${wordWrap === 'on' ? 'bg-primary/10 border-primary/20 text-primary' : 'border-transparent text-muted-foreground hover:bg-accent hover:text-foreground'}`}
                            title={t('components:CommandManager.toggleWordWrap')}
                        >
                            <WrapText className="w-3.5 h-3.5" />
                        </button>

                        <div className="w-[1px] h-3.5 bg-border" />

                        {/* Line Ending Config */}
                        <div className="flex items-center gap-1.5 bg-background border border-border/60 rounded px-1.5 py-0.5 shadow-sm">
                            <span className="text-[9px] font-semibold text-muted-foreground uppercase tracking-wider">{t('components:CommandManager.end')}</span>
                            <select
                                value={appendMode}
                                onChange={(e) => setAppendMode(e.target.value as any)}
                                className="h-4 text-[10px] bg-transparent border-none text-foreground focus:ring-0 cursor-pointer p-0 font-mono w-[52px] outline-none"
                                title={t('components:CommandManager.lineEndingToAppend')}
                            >
                                <option value="None">None</option>
                                <option value="LF">LF</option>
                                <option value="CR">CR</option>
                                <option value="CRLF">CRLF</option>
                            </select>
                        </div>
                    </div>
                </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 min-h-0 relative">
                {viewMode === 'editor' ? (
                    <CommandEditor
                        content={content}
                        setContent={setContent}
                        onSend={onSend}
                        onLog={onLog}
                        connected={connected}
                        wordWrap={wordWrap}
                        appendMode={appendMode}
                    />
                ) : (
                    <CommandGrid
                        content={content}
                        setContent={setContent}
                        onSend={onSend}
                        onLog={onLog}
                        connected={connected}
                        onAdd={handleAdd}
                        wordWrap={wordWrap}
                        appendMode={appendMode}
                    />
                )}
            </div>
        </div>
    );
}
