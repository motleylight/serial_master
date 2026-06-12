import type { SavedCommand } from './command-utils';

export type AppendMode = 'None' | 'CR' | 'LF' | 'CRLF';

export interface ScriptCommandPayload {
    id?: string;
    name?: string;
    command: string;
    isHex?: boolean;
    isScript?: boolean;
}

export function parseHexBytes(input: string): Uint8Array {
    const trimmed = input.trim();
    if (!trimmed) return new Uint8Array(0);

    const usesSeparators = /[\s,;]/.test(trimmed);
    const tokens = usesSeparators
        ? trimmed.split(/[\s,;]+/).filter(Boolean)
        : trimmed.match(/.{1,2}/g) || [];

    if (!usesSeparators && trimmed.length % 2 !== 0) {
        throw new Error('Invalid hex string length');
    }

    const bytes = tokens.map((token) => {
        if (!/^[0-9a-fA-F]{2}$/.test(token)) {
            throw new Error(`Invalid hex byte: ${token}`);
        }
        return parseInt(token, 16);
    });

    return new Uint8Array(bytes);
}

export function getWrappedHexContent(input: string): string | null {
    const trimmed = input.trim();
    if (trimmed.startsWith('*') && trimmed.endsWith('*') && trimmed.length > 1) {
        return trimmed.slice(1, -1).trim();
    }
    return null;
}

export function appendLineEnding(text: string, appendMode: AppendMode = 'None'): string {
    if (appendMode === 'CR') return `${text}\r`;
    if (appendMode === 'LF') return `${text}\n`;
    if (appendMode === 'CRLF') return `${text}\r\n`;
    return text;
}

export function encodeTextPayload(text: string, appendMode: AppendMode = 'None'): Uint8Array {
    return new TextEncoder().encode(appendLineEnding(text, appendMode));
}

export function encodeManualInput(text: string, isHex: boolean, appendMode: AppendMode = 'None'): Uint8Array {
    return isHex ? parseHexBytes(text) : encodeTextPayload(text, appendMode);
}

export function encodeSavedCommand(command: Pick<SavedCommand, 'command' | 'isHex'>, appendMode: AppendMode = 'None'): Uint8Array {
    return command.isHex ? parseHexBytes(command.command) : encodeTextPayload(command.command, appendMode);
}

function isScriptCommandPayload(value: unknown): value is ScriptCommandPayload {
    return typeof value === 'object'
        && value !== null
        && 'command' in value
        && typeof (value as { command?: unknown }).command === 'string';
}

export function encodeScriptSendData(data: unknown): Uint8Array {
    if (isScriptCommandPayload(data)) {
        return data.isHex ? parseHexBytes(data.command) : encodeTextPayload(data.command);
    }

    if (typeof data === 'string') {
        const wrappedHex = getWrappedHexContent(data);
        return wrappedHex !== null ? parseHexBytes(wrappedHex) : encodeTextPayload(data);
    }

    if (Array.isArray(data)) {
        return new Uint8Array(data);
    }

    return new Uint8Array(data as ArrayBufferLike);
}
