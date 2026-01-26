
/**
 * Utility to convert absolute paths to relative paths if they are within the current working directory.
 * This is useful for portability of configuration files.
 */

// Since we are in browser environment, we can't use node 'path' module directly for everything,
// but for this specific request (handling paths relative to CWD/EXE), we rely on Tauri APIs if available or simple string manipulation.
// However, getting CWD in Tauri (browser side) requires invoking a command usually.
// But the user request implies we should save RELATIVE path "If it is in current exe path".
// We can't easily know "current exe path" in pure JS/UI without backend helper.
// BUT, `commands.md` (default) is a relative path.
// When we select a file via dialog, we get an ABSOLUTE path.
// If that absolute path contains the App Config Dir or Current Dir, we SHOULD make it relative.

// Actually, `path` module is not available in browser. We need to implement a simple relative path calculator or use @tauri-apps/api/path

import { resourceDir, appConfigDir } from '@tauri-apps/api/path';

// Helper to normalize path separators to /
const normalize = (p: string) => p.replace(/\\/g, '/');

export async function convertToRelativeIfPossible(absolutePath: string): Promise<string> {
    try {
        // We can check against Resource Dir (where exe usually is in dev/bundle?) 
        // OR simply check if the user is selecting a file in the SAME directory as the application.
        // But "SAME directory" is ambiguous in dev mode.
        // Let's check against `resourceDir()` and `appConfigDir()`.

        // Note: resourceDir in dev mode might be different. 
        // Let's try to get the Current Working Directory via a custom command if we had one, but we don't.
        // However, standard `commands.md` is treated as relative.

        // HEURISTIC: 
        // If the path starts with the appConfigDir, make it relative to it? 
        // No, `commands.md` by default is in AppConfig.
        // The user request says: "If md file path is current exe path or subpath, save relative path".

        // We can get resourceDir.
        const resDir = await resourceDir();
        const configDir = await appConfigDir();

        const absNormal = normalize(absolutePath);
        const resNormal = normalize(resDir);
        const configNormal = normalize(configDir);

        // Check if inside Resource Dir (EXE dir usually)
        if (absNormal.startsWith(resNormal)) {
            // Remove the prefix
            let rel = absNormal.substring(resNormal.length);
            if (rel.startsWith('/')) rel = rel.substring(1);
            return rel;
        }

        // Check if inside Config Dir (Where commands.md usually lives)
        if (absNormal.startsWith(configNormal)) {
            let rel = absNormal.substring(configNormal.length);
            if (rel.startsWith('/')) rel = rel.substring(1);
            // If it is just "commands.md", return that.
            return rel;
        }

        return absolutePath;
    } catch (e) {
        console.warn("Failed to convert path to relative", e);
        return absolutePath;
    }
}
