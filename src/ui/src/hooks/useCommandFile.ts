import { useState, useEffect } from 'react';
import { readTextFileWithEncoding } from '../utils/fileUtils';
import { writeTextFile, exists, mkdir } from '@tauri-apps/plugin-fs';
import { BaseDirectory } from '@tauri-apps/api/path';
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
    const [loaded, setLoaded] = useState(false);
    const [parsedCommands, setParsedCommands] = useState<SavedCommand[]>([]);

    // 1. Load & Migration Logic
    useEffect(() => {
        const loadCommands = async () => {
            if (!filePath) return;
            setLoaded(false);
            try {
                let fileContent = '';
                try {
                    fileContent = await readTextFileWithEncoding(filePath);
                } catch (e) {
                    // Fallback for default files
                    if (filePath === 'commands.md' || filePath === 'commands.txt' || (!filePath.includes('/') && !filePath.includes('\\'))) {
                        if (await exists(filePath, { baseDir: BaseDirectory.AppConfig })) {
                            fileContent = await readTextFileWithEncoding(filePath, { baseDir: BaseDirectory.AppConfig });
                        } else {
                            // Valid default file path but missing -> Create it
                            try {
                                await writeTextFile(filePath, '', { baseDir: BaseDirectory.AppConfig });
                            } catch (e) {
                                console.warn('Failed to auto-create default command file:', e);
                            }
                            setContent('');
                            setLoaded(true);
                            return;
                        }
                    } else {
                        // console.error('Failed to read commands file:', e);
                        setLoaded(true);
                        return;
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

            } catch (err) {
                console.error('Failed to load commands:', err);
                setContent('');
            } finally {
                setLoaded(true);
            }
        };
        loadCommands();
    }, [filePath]);

    // 2. Parse Content for usage
    useEffect(() => {
        const commands = parseCommandFile(content);
        setParsedCommands(commands);
    }, [content]);

    // 3. Auto-Save Logic
    const debouncedContent = useDebounce(content, 1000);
    useEffect(() => {
        if (!loaded || !filePath) return;

        const saveFile = async () => {
            try {
                if (filePath === 'commands.md' || filePath === 'commands.txt' || (!filePath.includes('/') && !filePath.includes('\\'))) {
                    // Try to Create Dir blindly
                    try {
                        await mkdir('', { baseDir: BaseDirectory.AppConfig, recursive: true });
                    } catch (e) { /* ignore */ }

                    await writeTextFile(filePath, debouncedContent, { baseDir: BaseDirectory.AppConfig });
                } else {
                    await writeTextFile(filePath, debouncedContent);
                }
            } catch (err) {
                console.error('Failed to auto-save commands:', err);
            }
        };
        saveFile();
    }, [debouncedContent, loaded, filePath]);

    return {
        content,
        setContent,
        parsedCommands,
        loaded
    };
}
