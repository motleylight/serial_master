export interface SavedCommand {
    id: string;
    name: string;
    command: string;
    isHex: boolean;
    isScript?: boolean;
}

export function parseCommands(content: string): SavedCommand[] {
    if (!content.trim()) return [];

    const lines = content.split('\n');
    const commands: SavedCommand[] = [];
    let currentName = '';
    let currentCommand = '';
    let currentId = '';
    let isHex = false;
    let isScript = false;
    let inCodeBlock = false;
    let inHexBlock = false; // specific tracking for ```hex

    const saveCommand = () => {
        if (!currentId || !currentCommand.trim()) return;

        let cmdText = currentCommand.trim();
        let cmdIsHex = isHex;

        // Special handling for legacy *...* Hex format if NOT in a code block and NOT a script
        if (!isScript && !inHexBlock && !isHex) {
            const trimmed = cmdText;
            if (trimmed.startsWith('*') && trimmed.endsWith('*') && trimmed.length > 1) {
                cmdIsHex = true;
                cmdText = trimmed.slice(1, -1).trim();
            } else if (trimmed.toLowerCase().startsWith('hex:')) {
                cmdIsHex = true;
                cmdText = trimmed.slice(4).trim();
            }
        }

        commands.push({
            id: currentId,
            name: currentName,
            command: cmdText,
            isHex: cmdIsHex,
            isScript
        });
    };

    for (const line of lines) {
        const trimmed = line.trim();

        // Check for title line (# Title)
        if (typeof line === 'string' && trimmed.startsWith('# ')) {
            saveCommand();

            // Start new command
            currentName = trimmed.slice(2).trim();
            currentId = `cmd-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
            currentCommand = '';
            isHex = false;
            isScript = false;
            inCodeBlock = false;
            inHexBlock = false;
            continue;
        }

        // Check for code block markers
        if (line.trim().startsWith('```')) {
            if (!inCodeBlock) {
                inCodeBlock = true;
                const lang = line.trim().slice(3).toLowerCase();
                if (lang === 'hex') {
                    isHex = true;
                    inHexBlock = true;
                }
                if (lang === 'js' || lang === 'javascript') isScript = true;
            } else {
                inCodeBlock = false;
            }
            continue;
        }

        // Accumulate command content
        if (currentId) {
            // We must preserve newlines inside the command
            if (currentCommand) currentCommand += '\n';
            currentCommand += line;
        } else if (trimmed) {
            currentName = 'Cmd';
            currentId = `cmd-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
            currentCommand = line;
            saveCommand();
            currentName = '';
            currentId = '';
            currentCommand = '';
            isHex = false;
            isScript = false;
            inCodeBlock = false;
            inHexBlock = false;
        }
    }

    saveCommand();

    return commands;
}

export function serializeCommands(commands: SavedCommand[]): string {
    return commands.map(c => {
        const parts = [];

        // Always include name
        parts.push(`# ${c.name}`);

        if (c.isScript) {
            // If it's a script, wrap in ```js
            parts.push('```js');
            parts.push(c.command);
            parts.push('```');
        } else if (c.isHex) {
            // If it's hex, use *AA BB* format or ```hex depending on preference.
            // Existing logic uses *...* for hex sometimes, or hex: prefix.
            // But CommandGrid `updateContent` uses:
            // if (isScript) ```js ... ```
            // else if (isHex) *...*
            // else ...
            // Let's stick to *...* for simple hex, but wait, `CommandUtil` logic above supports ```hex too.
            // Let's use `*...*` for consistency with `CommandGrid` legacy.
            // Actually `CommandGrid`'s `updateContent` was:
            // `parts.push('*' + c.command + '*')`
            parts.push(`*${c.command}*`);
        } else {
            parts.push(c.command);
        }
        return parts.join('\n');
    }).join('\n\n');
}
