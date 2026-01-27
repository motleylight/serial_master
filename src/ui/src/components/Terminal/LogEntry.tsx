import React from 'react';
import { cn } from '../../lib/utils';

export type ViewMode = 'ASCII' | 'HEX' | 'MIXED';

export interface LogData {
    id: number;
    timestamp: number;
    type: 'RX' | 'TX' | 'SYS' | 'ERR' | 'SEP';
    data: Uint8Array | string;
}

export interface HighlightRange {
    start: number;
    end: number;
    color?: string; // Hex color for background
    textColor?: string; // Optional text color
    type?: 'search' | 'keyword';
}

interface LogEntryProps {
    entry: LogData;
    mode: ViewMode;
    style: React.CSSProperties;
    index: number;
    highlights?: HighlightRange[];
    typeHighlights?: HighlightRange[];
    isCurrentMatch?: boolean;
    wordWrap?: boolean;
    showMetadata?: boolean;
    showControlChars?: boolean;
}

export const formatHex = (data: Uint8Array): string => {
    return Array.from(data)
        .map(b => b.toString(16).padStart(2, '0').toUpperCase())
        .join(' ');
};

const formatAscii = (data: Uint8Array, showControlChars: boolean): string => {
    return Array.from(data)
        .map(b => {
            if (b >= 32 && b <= 126) {
                return String.fromCharCode(b);
            }
            if (showControlChars) {
                if (b === 13) return '␍'; // CR
                if (b === 10) return '␊'; // LF
                return '.';
            } else {
                if (b === 13 || b === 10) return ' '; // Replace newline with space for cleaner look
                return '.';
            }
        })
        .join('');
};

export const formatLogLine = (entry: LogData, showMetadata: boolean, mode: ViewMode, showControlChars: boolean = true): string => {
    if (entry.type === 'SEP') {
        return '---';
    }

    const date = new Date(entry.timestamp);
    const timeStr = date.toLocaleTimeString('en-GB', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }) + `.${date.getMilliseconds().toString().padStart(3, '0')}`;

    let content = '';
    if (typeof entry.data === 'string') {
        content = entry.data;
    } else {
        if (mode === 'HEX') {
            content = formatHex(entry.data);
        } else if (mode === 'ASCII') {
            content = formatAscii(entry.data, showControlChars);
        } else {
            content = `${formatHex(entry.data)}  |  ${formatAscii(entry.data, showControlChars)}`;
        }
    }

    if (!showMetadata) {
        return content;
    }

    return `[${timeStr}] [${entry.type}] ${content}`;
};

// 渲染带高亮的文本
const renderHighlightedText = (text: string, highlights?: HighlightRange[], isCurrentMatch?: boolean): React.ReactNode => {
    if (!highlights || highlights.length === 0) {
        return text;
    }

    // 按起始位置排序
    const sortedHighlights = [...highlights].sort((a, b) => a.start - b.start);
    const result: React.ReactNode[] = [];
    let lastEnd = 0;

    sortedHighlights.forEach((hl, idx) => {
        // 添加高亮前的普通文本
        if (hl.start > lastEnd) {
            result.push(text.slice(lastEnd, hl.start));
        }
        // 添加高亮文本
        const highlightedText = text.slice(hl.start, hl.end);

        // Determine styles
        const style: React.CSSProperties = {};
        let className = "px-0.5 rounded-sm text-inherit bg-transparent font-bold";

        if (hl.color) {
            style.backgroundColor = hl.color;
        }
        if (hl.textColor) {
            style.color = hl.textColor;
        }

        // Apply default search highlight only if explicitly a search match
        if (hl.type === 'search' && !hl.color) {
            className = cn(className, "bg-yellow-200/50");
        }

        if (isCurrentMatch && idx === 0) { // Only first one if multiple ranges? 
            // Actually currently logic assumes search match is passed as 'highlights'
            // If we merge keyword highlights, isCurrentMatch might apply to search match.
            // We'll handle precedence in merging.
            className = cn(className, "ring-1 ring-orange-400 bg-orange-200/60");
        }

        result.push(
            <mark
                key={idx}
                className={className}
                style={style}
            >
                {highlightedText}
            </mark>
        );
        lastEnd = hl.end;
    });

    // 添加最后的普通文本
    if (lastEnd < text.length) {
        result.push(text.slice(lastEnd));
    }

    return result;
};

export const LogEntry = React.memo(({ entry, mode, style, index, highlights, typeHighlights, isCurrentMatch, wordWrap = false, showMetadata = true, showControlChars = false }: LogEntryProps) => {
    const date = new Date(entry.timestamp);
    const timeStr = date.toLocaleTimeString('en-GB', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }) + `.${date.getMilliseconds().toString().padStart(3, '0')}`;

    if (entry.type === 'SEP') {
        return (
            <div style={style} className="flex items-center justify-center bg-gray-50/50">
                <div className="w-full h-[1px] bg-dashed border-t border-gray-300 mx-4 relative">
                    <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-gray-50 px-2 text-[10px] text-gray-400">---</span>
                </div>
            </div>
        );
    }

    let content = '';

    if (typeof entry.data === 'string') {
        content = entry.data;
    } else {
        if (mode === 'HEX') {
            content = formatHex(entry.data);
        } else if (mode === 'ASCII') {
            content = formatAscii(entry.data, showControlChars);
        } else {
            content = `${formatHex(entry.data)}  |  ${formatAscii(entry.data, showControlChars)}`;
        }
    }

    const typeColor = {
        'RX': 'text-green-500',
        'TX': 'text-blue-500',
        'SYS': 'text-yellow-500',
        'ERR': 'text-red-500 font-bold',
        'SEP': 'text-gray-300'
    }[entry.type];

    // 渲染内容（带高亮或普通）
    const renderedContent = renderHighlightedText(content, highlights, isCurrentMatch);

    // 渲染类型（带高亮或普通）
    const renderedType = entry.type && typeHighlights && typeHighlights.length > 0
        ? renderHighlightedText(entry.type, typeHighlights, isCurrentMatch)
        : entry.type;

    return (
        <div style={style} className={cn(
            "flex gap-2 px-2 hover:bg-black/10 font-mono text-xs text-gray-800 overflow-hidden",
            wordWrap ? "items-start py-1" : "items-center",
            index % 2 === 0 ? "bg-gray-50" : "bg-white",
            isCurrentMatch && "bg-orange-50"
        )}>
            {showMetadata && (
                <>
                    <span className="text-gray-500 opacity-70 select-none shrink-0">[{timeStr}]</span>
                    <span className={cn("font-bold w-8 shrink-0", typeColor)}>{renderedType}</span>
                </>
            )}
            <span className={cn(
                "flex-1 min-w-0",
                wordWrap ? "whitespace-pre-wrap break-all leading-[18px]" : "truncate"
            )}>{renderedContent}</span>
        </div>
    );
});
