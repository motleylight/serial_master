
export interface SavedCommand {
    id: string;
    name: string;
    command: string; // The raw text (e.g. "AA BB" or "console.log()")
    isHex: boolean;
    isScript: boolean;
}

export function parseCommandFile(content: string): SavedCommand[] {
    const lines = content.split('\n');
    const items: SavedCommand[] = [];

    let currentName = 'Cmd';
    let currentScript: string[] = [];
    let inScriptBlock = false;

    const flushScript = () => {
        if (currentScript.length > 0) {
            items.push({
                id: Math.random().toString(36).substr(2, 9),
                name: currentName,
                command: currentScript.join('\n'),
                isHex: false,
                isScript: true
            });
            currentScript = [];
            currentName = 'Cmd';
        }
    };

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const trimmed = line.trim();

        // Check for Code Block Start/End
        if (trimmed.startsWith('```')) {
            if (inScriptBlock) {
                // End of block
                inScriptBlock = false;
                flushScript();
            } else {
                // Start of block
                inScriptBlock = true;
            }
            continue; // Skip the delimiter line
        }

        if (inScriptBlock) {
            currentScript.push(line); // Preserve whitespace inside code block
            continue;
        }

        if (!trimmed) continue;

        if (trimmed.startsWith('#')) {
            currentName = trimmed.replace(/^#+\s*/, '').trim();
        } else {
            let isHex = false;
            let cmdText = trimmed;

            if (trimmed.startsWith('*') && trimmed.endsWith('*') && trimmed.length > 1) {
                isHex = true;
                cmdText = trimmed.substring(1, trimmed.length - 1).trim();
            } else if (trimmed.toLowerCase().startsWith('hex:')) {
                // Legacy fallback
                isHex = true;
                cmdText = trimmed.substring(4).trim();
            }

            items.push({
                id: Math.random().toString(36).substr(2, 9),
                name: currentName,
                command: cmdText,
                isHex,
                isScript: false
            });
            currentName = 'Cmd';
        }
    }

    return items;
}
