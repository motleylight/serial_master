import { useState, useEffect, useCallback, useRef } from 'react';
import { SavedCommand, parseCommands, serializeCommands } from '../lib/command-utils';

export function useParsedCommands(content: string, setContent: (val: string) => void) {
    const [commands, setCommands] = useState<SavedCommand[]>([]);
    const commandsRef = useRef(commands);

    // Keep the ref always up-to-date with the latest commands state
    useEffect(() => {
        commandsRef.current = commands;
    }, [commands]);

    useEffect(() => {
        const newItems = parseCommands(content);

        // Check if anything effectively changed to avoid unnecessary updates
        // We compare the serialized versions or deep check
        // Ideally we just check if the resulting objects (ignoring ID) are different

        // We need to preserve IDs from 'commands' if the content matches.
        // We shouldn't depend on index order because an external reorder (or our own reorder loop) 
        // would cause index mismatch, leading to ID regeneration, which kills DOM state (focus, selection).

        const currentCommands = commandsRef.current; // Use the ref to get the latest commands

        const preservedItems = newItems.map((newItem) => {
            // Find a matching item in the current 'commands' state
            // We search for the first match that hasn't been "claimed" yet? 
            // For simplicity, just find the first match. If duplicates exist, it might be tricky, 
            // but usually commands are distinct enough or duplicate commands don't matter as much.
            // To be precise for duplicates, we should track consumed indices, but let's keep it simple for now.
            const match = currentCommands.find(c =>
                c.name === newItem.name &&
                c.command === newItem.command &&
                c.isHex === newItem.isHex &&
                c.isScript === newItem.isScript
            );

            return match ? { ...newItem, id: match.id } : newItem;
            // Note: If we have 2 identical commands, they might both map to the same old ID?
            // No, the map returns a new object. But if they grab the SAME ID string, React keys will duplicate.
            // We should ensure distinct IDs.
        });

        // Dedup IDs if multiple identical commands grabbed the same ID
        const idMap = new Set<string>();
        const finalItems = preservedItems.map(item => {
            if (idMap.has(item.id)) {
                // ID collision (likely due to duplicate command content matching same old item)
                // Generate a new ID
                return { ...item, id: `cmd-${Date.now()}-${Math.random().toString(36).substr(2, 9)}` };
            }
            idMap.add(item.id);
            return item;
        });

        // Finally, check if state actually changed to prevent loops
        const signaturesOld = currentCommands.map(c => `${c.id}|${c.name}|${c.command}|${c.isHex}|${c.isScript}`).join(';;');
        const signaturesNew = finalItems.map(c => `${c.id}|${c.name}|${c.command}|${c.isHex}|${c.isScript}`).join(';;');

        if (signaturesOld !== signaturesNew) {
            setCommands(finalItems);
        }
    }, [content]); // commands dependency removed to avoid cyclic dep, but we access it inside. 
    // Actually we need 'commands' in dependency or use functional update?
    // If we use commands in dep, every setCommands triggers effect.
    // So we should probably use a ref for the 'prev' commands or be careful.
    // Using functional update for setCommands doesn't help with the 'map' logic which needs access to current commands.
    // We can put 'commands' in a Ref that updates on every render.

    // Better: split the parsing effect.
    // But 'content' change drives the update.

    // Let's use a ref for 'currentCommands' to avoid effect dependency loops.


    const updateCommands = useCallback((newCommands: SavedCommand[]) => {
        // Optimistically update local state
        setCommands(newCommands);
        // Serialize and update parent
        const text = serializeCommands(newCommands);
        setContent(text);
    }, [setContent]);

    return { commands, updateCommands };
}
