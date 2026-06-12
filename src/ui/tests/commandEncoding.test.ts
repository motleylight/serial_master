import { describe, expect, it } from 'vitest';
import { parseCommands, serializeCommands, type SavedCommand } from '../src/lib/command-utils';
import { encodeSavedCommand, encodeScriptSendData, parseHexBytes } from '../src/lib/commandEncoding';

const bytes = (value: Uint8Array) => Array.from(value);

describe('command file hex format', () => {
    it('keeps asterisks at the file boundary and uses isHex internally', () => {
        const parsed = parseCommands('# Query\n*08 05 04*');

        expect(parsed).toHaveLength(1);
        expect(parsed[0]).toMatchObject({
            name: 'Query',
            command: '08 05 04',
            isHex: true,
            isScript: false
        });
        expect(serializeCommands(parsed)).toContain('*08 05 04*');
    });
});

describe('command encoding', () => {
    it('encodes structured hex commands without requiring asterisks', () => {
        const command: SavedCommand = {
            id: 'cmd-1',
            name: 'Query',
            command: '08 05 04',
            isHex: true,
            isScript: false
        };

        expect(bytes(encodeSavedCommand(command))).toEqual([0x08, 0x05, 0x04]);
    });

    it('encodes structured text commands with append mode', () => {
        const command: SavedCommand = {
            id: 'cmd-2',
            name: 'AT',
            command: 'AT+OK',
            isHex: false,
            isScript: false
        };

        expect(bytes(encodeSavedCommand(command, 'CRLF'))).toEqual([65, 84, 43, 79, 75, 13, 10]);
    });

    it('encodes script command objects with isHex metadata', () => {
        expect(bytes(encodeScriptSendData({ command: 'AA BB', isHex: true }))).toEqual([0xaa, 0xbb]);
        expect(bytes(encodeScriptSendData({ command: 'AT', isHex: false }))).toEqual([65, 84]);
    });

    it('rejects ambiguous hex instead of deleting arbitrary characters', () => {
        expect(() => parseHexBytes('0x08 05')).toThrow();
        expect(() => parseHexBytes('8 05')).toThrow();
    });
});
