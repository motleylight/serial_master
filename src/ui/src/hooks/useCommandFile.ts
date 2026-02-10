import { useState, useEffect, useRef } from 'react';
import { readTextFileWithEncoding } from '../utils/fileUtils';
import { writeTextFile, exists, mkdir } from '@tauri-apps/plugin-fs';
import { BaseDirectory } from '@tauri-apps/plugin-fs';
import yaml from 'js-yaml';
import { useDebounce } from './useDebounce';
import { parseCommandFile, SavedCommand } from '../utils/commandParser';

// Legacy Types for Migration
interface LegacyStoredCommand {
    name: string;
    command: string;
    isHex: boolean;
}

export function useCommandFile(filePath: string) {
    const [content, setContent] = useState('');
    const [loadedPath, setLoadedPath] = useState<string | null>(null);
    const [parsedCommands, setParsedCommands] = useState<SavedCommand[]>([]);

    // Ref to track latest content for flush-saving
    const contentRef = useRef(content);
    const loadedPathRef = useRef<string | null>(null);

    // Update ref in effect to avoid render phase mutation
    useEffect(() => {
      contentRef.current = content;
    }, [content]);

    // 1. Load & Migration Logic
    useEffect(() => {
        const loadCommands = async () => {
            if (!filePath) {
                setContent('');
                setParsedCommands([]);
                setLoadedPath(null);
                loadedPathRef.current = null;
                return;
            }
            // Do not reset content here to avoid flickering, but reset loadedPath to block saves
            setLoadedPath(null);
            loadedPathRef.current = null;

            try {
                let fileContent = '';
                try {
                    fileContent = await readTextFileWithEncoding(filePath);
                } catch {
                    // Fallback for default files
                    if (filePath === 'commands.md' || filePath === 'commands.txt' || (!filePath.includes('/') && !filePath.includes('\\'))) {
                        if (await exists(filePath, { baseDir: BaseDirectory.Resource })) {
                            fileContent = await readTextFileWithEncoding(filePath, { baseDir: BaseDirectory.Resource });
                        } else {
                            // Valid default file path but missing -> Create it
                            try {
                                const defaultContent = `# 发送ASCII\nHELLO\n\n# 发送HEX\n*01 02 03 04*\n\n# 发送全部指令\n\`\`\`js\nfor(let i = 0; i < cmd.length - 1; i++) {\n    log(cmd[i] + "\\r\\n");\n    send(cmd[i] + "\\r\\n"); \n    delay(500); \n}\n\`\`\``;
                                await writeTextFile(filePath, defaultContent, { baseDir: BaseDirectory.Resource });
                                fileContent = defaultContent;
                            } catch (e) {
                                console.warn('Failed to auto-create default command file:', e);
                                fileContent = '';
                            }
                        }
                    } else {
                        // console.error('Failed to read commands file:', e);
                        fileContent = '';
                    }
                }

                // Auto-Migrate Legacy YAML/JSON to Markdown (Logic from CommandManager)
                if (fileContent.trim().startsWith('-') || fileContent.trim().startsWith('[')) {
                    try {
                        const parsed = yaml.load(fileContent) as LegacyStoredCommand[];
                        if (Array.isArray(parsed)) {
                            const migrated = parsed.map(c => {
                                const lines = [];
                                if (c.name && c.name !== 'Cmd') lines.push(`# ${c.name}`);
                                if (c.isHex) {
                                    lines.push(`*${c.command}*`);
                                } else {
                                    lines.push(c.command);
                                }
                                return lines.join('\n');
                            }).join('\n\n');
                            setContent(migrated);
                        } else {
                            setContent(fileContent);
                        }
                    } catch {
                        setContent(fileContent);
                    }
                } else {
                    setContent(fileContent);
                }

                setLoadedPath(filePath);
                loadedPathRef.current = filePath;

            } catch (err) {
                console.error('Failed to load commands:', err);
                setContent('');
            }
        };
        loadCommands();

        return () => {
            // Flush-Save: When switching AWAY from this filePath, save the current content immediately.
            // Only save if the file was successfully loaded (matched loadedPathRef) to avoid saving empty/wrong data on rapid switching.
            if (loadedPathRef.current === filePath && filePath) {
                const textToSave = contentRef.current;
                // Fire and forget save
                (async () => {
                    try {
                        if (filePath === 'commands.md' || filePath === 'commands.txt' || (!filePath.includes('/') && !filePath.includes('\\'))) {
                            try {
                                await mkdir('', { baseDir: BaseDirectory.Resource, recursive: true });
                            } catch { /* ignore */ }
                            await writeTextFile(filePath, textToSave, { baseDir: BaseDirectory.Resource });
                        } else {
                            await writeTextFile(filePath, textToSave);
                        }
                    } catch (e) {
                        console.error('Failed to flush-save commands:', e);
                    }
                })();
            }
        };
    }, [filePath]);

    // 2. Parse Content for usage
    useEffect(() => {
        const commands = parseCommandFile(content);
        setParsedCommands(commands);
    }, [content]);

    // 3. Auto-Save Logic
    const debouncedContent = useDebounce(content, 1000);
    useEffect(() => {
        // CRITICAL FIX: Only save if the currently loaded file path matches the requested file path.
        // This prevents overwriting a new file with old content during a switch.
        if (loadedPath !== filePath || !filePath) return;

        const saveFile = async () => {
            try {
                if (filePath === 'commands.md' || filePath === 'commands.txt' || (!filePath.includes('/') && !filePath.includes('\\'))) {
                    // Try to Create Dir blindly
                    try {
                        await mkdir('', { baseDir: BaseDirectory.Resource, recursive: true });
                    } catch { /* ignore */ }

                    await writeTextFile(filePath, debouncedContent, { baseDir: BaseDirectory.Resource });
                } else {
                    await writeTextFile(filePath, debouncedContent);
                }
            } catch (err) {
                console.error('Failed to auto-save commands:', err);
            }
        };
        saveFile();
    }, [debouncedContent, loadedPath, filePath]);

    return {
        content,
        setContent,
        parsedCommands,
        loaded: loadedPath === filePath
    };
}
