import { useMemo, useEffect } from 'react';
import { Maximize2, Loader2 } from 'lucide-react';
import { cn } from '../lib/utils';
import { useScriptRunner } from '../hooks/useScriptRunner';
import { SerialService } from '../services/ipc';

interface SavedCommand {
    id: string;
    name: string;
    command: string;
    isHex: boolean;
    isScript?: boolean;
}

interface CommandMiniProps {
    content: string;
    onSend: (data: Uint8Array | number[]) => void;
    onLog?: (msg: string) => void;
    connected: boolean;
    appendMode?: 'None' | 'CR' | 'LF' | 'CRLF';
    onClose?: () => void;
}

// Parse markdown content to extract commands (same logic as CommandGrid)
function parseCommands(content: string): SavedCommand[] {
    if (!content.trim()) return [];

    const lines = content.split('\n');
    const commands: SavedCommand[] = [];
    let currentName = '';
    let currentCommand = '';
    let currentId = '';
    let isHex = false;
    let isScript = false;
    let inCodeBlock = false;

    for (const line of lines) {
        const trimmed = line.trim();

        // Check for title line (# Title)
        if (trimmed.startsWith('# ')) {
            // Save previous command if exists
            if (currentId && currentCommand.trim()) {
                commands.push({
                    id: currentId,
                    name: currentName,
                    command: currentCommand.trim(),
                    isHex,
                    isScript
                });
            }
            // Start new command
            currentName = trimmed.slice(2).trim();
            currentId = `cmd-${Date.now()}-${commands.length}`;
            currentCommand = '';
            isHex = false;
            isScript = false;
            inCodeBlock = false;
            continue;
        }

        // Check for code block markers
        if (trimmed.startsWith('```')) {
            if (!inCodeBlock) {
                inCodeBlock = true;
                const lang = trimmed.slice(3).toLowerCase();
                if (lang === 'hex') isHex = true;
                if (lang === 'js' || lang === 'javascript') isScript = true;
            } else {
                inCodeBlock = false;
            }
            continue;
        }

        // Accumulate command content
        if (currentId) {
            if (currentCommand) currentCommand += '\n';
            currentCommand += line;
        }
    }

    // Save last command
    if (currentId && currentCommand.trim()) {
        commands.push({
            id: currentId,
            name: currentName,
            command: currentCommand.trim(),
            isHex,
            isScript
        });
    }

    return commands;
}

export function CommandMini({
    content,
    onSend,
    onLog,
    connected,
    appendMode = 'None',
    onClose
}: CommandMiniProps) {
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

    const commands = useMemo(() => parseCommands(content), [content]);

    // No filtering - scripts are allowed now
    const simpleCommands = commands;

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

    if (simpleCommands.length === 0) {
        return (
            <div className="flex items-center gap-2 px-2 py-1">
                <span className="text-xs text-muted-foreground bg-white/80 px-2 py-0.5 rounded shadow-sm">无可用命令</span>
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
            {simpleCommands.map(cmd => (
                <button
                    key={cmd.id}
                    onClick={() => executeCommand(cmd)}
                    disabled={!connected}
                    className={cn(
                        "h-6 px-2.5 rounded-full text-xs font-medium transition-all flex items-center justify-center",
                        "border shadow-sm",
                        connected
                            ? "bg-white hover:bg-zinc-50 border-input text-foreground hover:border-accent-foreground/30 hover:shadow-md active:translate-y-0.5 active:shadow-sm"
                            : "bg-muted/40 border-border/50 text-muted-foreground cursor-not-allowed",
                        cmd.isHex && "font-mono text-[10px]"
                    )}
                    title={cmd.command}
                >
                    {cmd.name || cmd.command.slice(0, 20)}
                </button>
            ))}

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
