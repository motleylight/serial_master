import { useRef, useEffect, useState, useMemo, useCallback } from 'react';
import { type LogData, type HighlightRange, LogEntry, type ViewMode, formatLogLine, formatHex } from './LogEntry';
import { cn } from '../../lib/utils';
import { Trash2, Save as SaveIcon, Search, WrapText, FolderOpen, Pilcrow } from 'lucide-react';
import { save, open } from '@tauri-apps/plugin-dialog';
import { writeTextFile, readTextFile } from '@tauri-apps/plugin-fs';
import { useDebounce } from '../../hooks/useDebounce';
import { List, type ListImperativeAPI, type RowComponentProps } from 'react-window';
import { AutoSizer } from 'react-virtualized-auto-sizer';
import { TerminalConfig, HighlightRule } from '../../hooks/useAppConfig';
import { SearchOverlay } from './SearchOverlay';
import { useI18n } from '../../i18n/hooks';

interface TerminalContainerProps {
    logs: LogData[];
    setLogs?: (logs: LogData[]) => void;
    onClear: () => void;
    config: TerminalConfig;
    onConfigChange: (config: Partial<TerminalConfig>) => void;
    highlightRules?: HighlightRule[];
}

const ROW_HEIGHT = 24;
const MAX_CROSS_LINES = 5;

// 动态行高估算参数
const CHAR_WIDTH = 6.55; // text-xs 12px 字体修正 (Refined)
const LINE_HEIGHT = 18; // 多行模式下每行高度（text-xs 12px * 1.5 行高）
const METADATA_WIDTH = 155; // 时间戳 + 类型 + gap 占用的宽度
const CONTENT_PADDING = 18; // 左右 padding + 滚动条预留

const textDecoder = new TextDecoder();

type SearchMode = 'search' | 'filter';

interface MatchResult {
    logIndex: number;
    highlights: HighlightRange[];
}

const getLogText = (log: LogData, viewMode: ViewMode, includeType: boolean = false): string => {
    let content = '';
    if (typeof log.data === 'string') {
        content = log.data;
    } else {
        if (viewMode === 'HEX') {
            content = formatHex(log.data);
        } else {
            content = textDecoder.decode(log.data);
        }
    }

    if (includeType) {
        return `${log.type} ${content}`;
    }
    return content;
};



// ... (keep matching functions as they are, assume context remains) ...
// Actually replace_file_content needs context matches. I'm replacing top part.
// I will not replace the helper functions, so I should be careful to target correctly.
// I'll skip re-declaring helpers in ReplacementContent if I can target specific block.
// But I need to update TerminalContainer implementation which is further down.
// I will split into two edits if needed, or target the component definition.

// Strategy: Import first. Then Component definition.


// 普通字符串匹配
const findSimpleMatches = (
    logs: LogData[],
    searchStr: string,
    caseSensitive: boolean,
    includeType: boolean,
    viewMode: ViewMode
): Map<number, MatchResult> => {
    const results = new Map<number, MatchResult>();
    const needle = caseSensitive ? searchStr : searchStr.toLowerCase();

    for (let i = 0; i < logs.length; i++) {
        const text = getLogText(logs[i], viewMode, includeType);
        const haystack = caseSensitive ? text : text.toLowerCase();
        const highlights: HighlightRange[] = [];

        let pos = 0;
        while ((pos = haystack.indexOf(needle, pos)) !== -1) {
            highlights.push({
                start: pos,
                end: pos + searchStr.length,
                type: 'search'
            });
            pos += searchStr.length || 1;
        }

        if (highlights.length > 0) {
            results.set(i, { logIndex: i, highlights });
        }
    }

    return results;
};

// 关键字匹配辅助函数
const findKeywordMatches = (
    text: string,
    rules: HighlightRule[]
): HighlightRange[] => {
    const matches: HighlightRange[] = [];

    rules.forEach(rule => {
        if (!rule.active) return;

        let needle = rule.keyword;
        if (!needle) return;

        // Try regex
        if (rule.isRegex) {
            try {
                const flags = rule.caseSensitive ? 'g' : 'gi';
                const regex = new RegExp(needle, flags);
                let match;
                const isBg = rule.isBackground ?? true;
                while ((match = regex.exec(text)) !== null) {
                    matches.push({
                        start: match.index,
                        end: match.index + match[0].length,
                        color: isBg ? rule.color : undefined,
                        textColor: isBg ? '#000000' : rule.color,
                        type: 'keyword'
                    });
                    if (match[0].length === 0) regex.lastIndex++;
                }
            } catch (e) {
                // Invalid regex, ignore
            }
        } else {
            // Simple string match
            const haystack = rule.caseSensitive ? text : text.toLowerCase();
            if (!rule.caseSensitive) needle = needle.toLowerCase();

            const isBg = rule.isBackground ?? true;
            let pos = 0;
            while ((pos = haystack.indexOf(needle, pos)) !== -1) {
                matches.push({
                    start: pos,
                    end: pos + needle.length,
                    color: isBg ? rule.color : undefined,
                    textColor: isBg ? '#000000' : rule.color,
                    type: 'keyword'
                });
                pos += needle.length || 1;
            }
        }
    });

    return matches;
};

// 合并高亮区域 (简单的非重叠处理，优先级：后面的覆盖前面的)
const mergeHighlights = (ranges: HighlightRange[]): HighlightRange[] => {
    if (ranges.length === 0) return [];

    // Sort by start, then by precedence (implicit by order in array? No, simpler to just sort by start)
    // If we want detailed priority, we need priority field.
    // For now, let's just sort by start.
    const sorted = [...ranges].sort((a, b) => a.start - b.start);

    const merged: HighlightRange[] = [];
    let current = sorted[0];

    for (let i = 1; i < sorted.length; i++) {
        const next = sorted[i];

        if (next.start < current.end) {
            // Overlap!
            // Strategy: Keep 'current' until 'next' starts. Then 'next' wins? 
            // Or 'current' wins?
            // Let's make Search (usually yellow) win. Search ranges usually come 
            // from 'searchHighlights' which we can put LAST in the list passed to this function? 
            // Or FIRST?
            // If we assume processed list has priority.

            // Simpler strategy: Flatten to non-overlapping segments.
            // If overlap, use the color of the one that starts later (nested?)
            // This is complex.
            // fallback: just ignore 'next' if it is inside 'current'.
            // If 'next' extends 'current', just extend?

            // Let's use: Combine if same color? No.

            // Let's just output non-overlapping.
            // If next starts before current ends:
            // 1. Truncate current at next.start
            // 2. Add current
            // 3. current = next

            if (next.start > current.start) {
                merged.push({ ...current, end: next.start });
            }
            // If next starts at current.start, current is fully obscured (assuming next has priority or just obscures)
            // But we don't know priority here.

            // Let's trust renderHighlightedText to handle SOME overlap? 
            // No, my check of renderHighlightedText showed it does not.

            // Let's just push unique ranges.
            if (next.start >= current.end) {
                merged.push(current);
                current = next;
            } else {
                // Ignore overlaps for now to prevent bugs, favor the one that started first
                // This effectively means "first match wins".
                // If we want "search wins", ensure search matches come FIRST in the array and are sorted first.
                if (next.end > current.end) {
                    // current is basically inside next? No, current started first.
                    // overlapping part.
                    // Just ignoring next overlap part.
                }
            }
        } else {
            merged.push(current);
            current = next;
        }
    }
    merged.push(current);
    return merged;
};

// 单行正则匹配
const findSingleLineMatches = (
    logs: LogData[],
    pattern: RegExp,
    includeType: boolean,
    viewMode: ViewMode
): Map<number, MatchResult> => {
    const results = new Map<number, MatchResult>();

    for (let i = 0; i < logs.length; i++) {
        const text = getLogText(logs[i], viewMode, includeType);
        const highlights: HighlightRange[] = [];

        pattern.lastIndex = 0;
        let match;
        while ((match = pattern.exec(text)) !== null) {
            highlights.push({
                start: match.index,
                end: match.index + match[0].length,
                type: 'search'
            });
            if (match[0].length === 0) pattern.lastIndex++;
        }

        if (highlights.length > 0) {
            results.set(i, { logIndex: i, highlights });
        }
    }

    return results;
};

// 跨行正则匹配
const findCrossLineMatches = (
    logs: LogData[],
    pattern: RegExp,
    includeType: boolean,
    viewMode: ViewMode
): Map<number, MatchResult> => {
    const results = new Map<number, MatchResult>();
    const addedHighlights = new Map<number, Set<string>>();

    for (let start = 0; start < logs.length; start++) {
        let windowText = '';
        const lineRanges: { logIdx: number; start: number; end: number }[] = [];

        for (let i = start; i < Math.min(start + MAX_CROSS_LINES, logs.length); i++) {
            const lineStart = windowText.length;
            const text = getLogText(logs[i], viewMode, includeType);
            windowText += text;
            const lineEnd = windowText.length;
            lineRanges.push({ logIdx: i, start: lineStart, end: lineEnd });

            if (!text.endsWith('\n')) {
                windowText += '\n';
            }
        }

        pattern.lastIndex = 0;
        let match;
        while ((match = pattern.exec(windowText)) !== null) {
            const matchStart = match.index;
            const matchEnd = match.index + match[0].length;

            for (const range of lineRanges) {
                const overlapStart = Math.max(matchStart, range.start);
                const overlapEnd = Math.min(matchEnd, range.end);

                if (overlapStart < overlapEnd) {
                    const highlight: HighlightRange = {
                        start: overlapStart - range.start,
                        end: overlapEnd - range.start,
                        type: 'search'
                    };

                    const highlightKey = `${highlight.start}-${highlight.end}`;
                    if (!addedHighlights.has(range.logIdx)) {
                        addedHighlights.set(range.logIdx, new Set());
                    }
                    const lineHighlights = addedHighlights.get(range.logIdx)!;

                    if (!lineHighlights.has(highlightKey)) {
                        lineHighlights.add(highlightKey);

                        if (results.has(range.logIdx)) {
                            results.get(range.logIdx)!.highlights.push(highlight);
                        } else {
                            results.set(range.logIdx, {
                                logIndex: range.logIdx,
                                highlights: [highlight]
                            });
                        }
                    }
                }
            }

            if (match[0].length === 0) pattern.lastIndex++;
        }
    }

    return results;
};

interface LogRowProps {
    logs: LogData[];
    viewMode: ViewMode;
    matchResults: Map<number, MatchResult>;
    currentMatchIndex: number;
    matchedLogIndices: number[];
    wordWrap: boolean;
    showMetadata: boolean;
    showControlChars: boolean;
    includeTypeInSearch: boolean;
    highlightRules?: HighlightRule[];
}

const LogRow = ({ index, style, logs, viewMode, matchResults, currentMatchIndex, matchedLogIndices, wordWrap, showMetadata, showControlChars, includeTypeInSearch, highlightRules }: RowComponentProps<LogRowProps>) => {
    const log = logs[index];
    if (!log) return null;

    const matchResult = matchResults.get(index);
    const isCurrentMatch = matchedLogIndices[currentMatchIndex] === index;

    let displayHighlights = matchResult?.highlights;
    let typeHighlights: HighlightRange[] | undefined;

    if (includeTypeInSearch && displayHighlights && log.type) {
        // "TYPE " + CONTENT
        const offset = log.type.length + 1;
        const contentHighlights: HighlightRange[] = [];
        const tHighlights: HighlightRange[] = [];

        displayHighlights.forEach(h => {
            // Check overlap with Type [0, offset - 1)
            // Space is at offset - 1. We usually don't highlight the space in 'type' rendering but in search it matches based on string.
            // If we highlight 'RX' from 'RX ' search, range is [0, 3]. 'RX' length is 2.
            // We only care about [0, typeLength).
            if (h.start < offset - 1) {
                tHighlights.push({
                    start: Math.max(0, h.start),
                    end: Math.min(h.end, offset - 1)
                });
            }

            // Check overlap with Content [offset, infinity)
            if (h.end > offset) {
                contentHighlights.push({
                    start: Math.max(0, h.start - offset),
                    end: h.end - offset
                });
            }
        });

        displayHighlights = contentHighlights;
        typeHighlights = tHighlights;
    }

    // Keyword Highlights Logic
    if (highlightRules && highlightRules.length > 0) {
        const text = getLogText(log, viewMode, includeTypeInSearch);
        const keywordHighlights = findKeywordMatches(text, highlightRules);

        if (keywordHighlights.length > 0) {
            // Merge: Search matches (displayHighlights) should take precedence?
            // Actually let's just concat and sort. LogEntry renderer might need fixing if we want perfect overlap handling.
            // But for now, if I pass multiple ranges, LogEntry sorts them by start.
            // If they overlap, it produces garbage.
            // So we MUST merge or filter.
            // Let's just concat.
            const allHighlights = [...(displayHighlights || []), ...keywordHighlights];
            // Use mergeHighlights to clean up overlaps if implemented
            displayHighlights = mergeHighlights(allHighlights);
        }
    }

    return (
        <LogEntry
            key={log.id}
            index={index}
            entry={log}
            style={style}
            mode={viewMode}
            highlights={displayHighlights}
            typeHighlights={typeHighlights}
            isCurrentMatch={isCurrentMatch}
            wordWrap={wordWrap}
            showMetadata={showMetadata}
            showControlChars={showControlChars}
        />
    );
};

export const TerminalContainer = ({ logs, setLogs, onClear, config, onConfigChange, highlightRules }: TerminalContainerProps) => {
    // Local state initialized from config, kept in sync via useEffect
    const { t } = useI18n();
    const [autoScroll, setAutoScroll] = useState(config.autoScroll);
    const [viewMode, setViewMode] = useState<ViewMode>(config.hexMode ? 'HEX' : 'ASCII');
    const [wordWrap, setWordWrap] = useState(config.wordWrap);
    const [showMetadata, setShowMetadata] = useState(config.showMetadata);
    const [showControlChars, setShowControlChars] = useState(config.showControlChars);
    const [includeTypeInSearch, setIncludeTypeInSearch] = useState(config.includeTypeInSearch ?? false);

    // Search overlay state (for Ctrl+F search mode)
    const [searchOverlayOpen, setSearchOverlayOpen] = useState(false);
    // Current mode: 'filter' is default (toolbar), 'search' is overlay
    const [activeSearchMode, setActiveSearchMode] = useState<SearchMode>('filter');

    // Sync from config (External updates)
    useEffect(() => {
        setAutoScroll(config.autoScroll);
    }, [config.autoScroll]);

    useEffect(() => {
        setViewMode(config.hexMode ? 'HEX' : 'ASCII');
    }, [config.hexMode]);

    useEffect(() => {
        setWordWrap(config.wordWrap);
    }, [config.wordWrap]);

    useEffect(() => {
        setShowMetadata(config.showMetadata);
    }, [config.showMetadata]);

    useEffect(() => {
        setShowControlChars(config.showControlChars);
    }, [config.showControlChars]);

    useEffect(() => {
        setIncludeTypeInSearch(config.includeTypeInSearch ?? false);
    }, [config.includeTypeInSearch]);

    // Helper to update both local and config
    const updateAutoScroll = useCallback((val: boolean) => {
        setAutoScroll(val);
        onConfigChange({ autoScroll: val });
    }, [onConfigChange]);

    // Ref to access current autoScroll value in callbacks without stale closure
    const autoScrollRef = useRef(autoScroll);
    useEffect(() => {
        autoScrollRef.current = autoScroll;
    }, [autoScroll]);



    const updateWordWrap = (val: boolean) => {
        setWordWrap(val);
        onConfigChange({ wordWrap: val });
    };

    const updateShowMetadata = useCallback((val: boolean) => {
        setShowMetadata(val);
        onConfigChange({ showMetadata: val });
    }, [onConfigChange]);

    const updateShowControlChars = useCallback((val: boolean) => {
        setShowControlChars(val);
        onConfigChange({ showControlChars: val });
    }, [onConfigChange]);

    const updateIncludeTypeInSearch = useCallback((val: boolean) => {
        setIncludeTypeInSearch(val);
        onConfigChange({ includeTypeInSearch: val });
    }, [onConfigChange]);

    const [searchText, setSearchText] = useState('');
    const [filterText, setFilterText] = useState('');
    const [contextLines, setContextLines] = useState(0);
    const [currentMatchIndex, setCurrentMatchIndex] = useState(0);

    // 匹配选项
    const [isRegex, setIsRegex] = useState(true);
    const [caseSensitive, setCaseSensitive] = useState(false);
    const [enableCrossLine, setEnableCrossLine] = useState(false);
    const [invertFilter, setInvertFilter] = useState(false);

    // ... useDebounce hooks
    const debouncedSearchText = useDebounce(searchText, 300);
    const debouncedFilterText = useDebounce(filterText, 300);
    const debouncedContextLines = useDebounce(contextLines, 300);

    const [isRegexValid, setIsRegexValid] = useState(true);

    const listRef = useRef<ListImperativeAPI>(null);
    const listContainerRef = useRef<HTMLDivElement>(null);
    const isProgrammaticScrollRef = useRef(false);
    // 用户手动切换 autoScroll 后的冷却时间，防止 handleRowsRendered 覆盖用户选择
    const userManualOverrideRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    // 滚动位置更新的防抖定时器
    const debouncedScrollUpdate = useRef<ReturnType<typeof setTimeout> | null>(null);

    // 清理防抖定时器
    useEffect(() => {
        return () => {
            if (debouncedScrollUpdate.current) {
                clearTimeout(debouncedScrollUpdate.current);
            }
        };
    }, []);


    // 动态行高缓存系统
    // key = `${logId}-${containerWidth}`, value = estimated height
    const heightCacheRef = useRef<Map<string, number>>(new Map());
    const [containerWidth, setContainerWidth] = useState(0);
    const lastContainerWidthRef = useRef(0);
    // 用于强制刷新 List 的 key
    const [listKey, setListKey] = useState(0);

    const highlightRulesHash = useMemo(() => {
        return highlightRules ? JSON.stringify(highlightRules) : '';
    }, [highlightRules]);


    const [initialScrollDone, setInitialScrollDone] = useState(false);

    // 当容器宽度变化时清空缓存
    useEffect(() => {
        if (containerWidth !== lastContainerWidthRef.current && containerWidth > 0) {
            heightCacheRef.current.clear();
            lastContainerWidthRef.current = containerWidth;
            // 强制刷新 List
            setListKey(k => k + 1);
        }
    }, [containerWidth]);

    // 当 wordWrap 或 showMetadata 或 viewMode 或 highlightRules 切换时清空缓存
    useEffect(() => {
        heightCacheRef.current.clear();
        setListKey(k => k + 1);
    }, [wordWrap, showMetadata, viewMode, highlightRulesHash]);

    // 估算单行内容需要的高度
    const estimateRowHeight = useCallback((log: LogData, width: number): number => {
        if (!wordWrap || width <= 0) {
            return ROW_HEIGHT;
        }

        let textLength = 0;
        if (typeof log.data === 'string') {
            textLength = log.data.length;
        } else {
            if (viewMode === 'HEX') {
                textLength = log.data.length * 3;
            } else if (viewMode === 'MIXED') {
                textLength = log.data.length * 4 + 5;
            } else {
                textLength = log.data.length;
            }
        }

        // 计算可用内容宽度
        const availableWidth = width - (showMetadata ? METADATA_WIDTH : 0) - CONTENT_PADDING;
        if (availableWidth <= 0) {
            return ROW_HEIGHT;
        }

        // 估算每行可容纳的字符数
        const charsPerLine = Math.floor(availableWidth / CHAR_WIDTH);
        if (charsPerLine <= 0) {
            return ROW_HEIGHT;
        }

        // 估算需要的行数，使用更精确的行高
        const lines = Math.ceil(textLength / charsPerLine);
        // 多行时使用 LINE_HEIGHT，加上 8px 的上下 padding
        return Math.max(ROW_HEIGHT, lines * LINE_HEIGHT + 8);
    }, [wordWrap, showMetadata, viewMode]);

    // User interaction handlers for autoscroll disconnect
    // 1. Click on terminal content = user wants to inspect specific content
    // 2. Mousedown on scrollbar = user wants to manually control scroll position
    const handleTerminalClick = useCallback(() => {
        if (autoScrollRef.current) {
            updateAutoScroll(false);
        }
    }, [updateAutoScroll]);

    const handleTerminalMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
        if (!autoScrollRef.current) return;

        const container = e.currentTarget;
        const rect = container.getBoundingClientRect();
        // Scrollbar is typically ~17px wide on Windows, use 20px threshold
        const scrollbarWidth = 20;
        const clickX = e.clientX - rect.left;
        const isScrollbarArea = clickX > rect.width - scrollbarWidth;

        if (isScrollbarArea) {
            updateAutoScroll(false);
        }
    }, [updateAutoScroll]);

    // Validating regex
    useEffect(() => {
        if (isRegex && debouncedSearchText) {
            try {
                new RegExp(debouncedSearchText, caseSensitive ? 'g' : 'gi');
                setIsRegexValid(true);
            } catch {
                setIsRegexValid(false);
            }
        } else {
            setIsRegexValid(true);
        }
    }, [debouncedSearchText, isRegex, caseSensitive]);

    // Filter logs based on metadata visibility
    const visibleLogs = useMemo(() => {
        if (showMetadata) return logs;
        return logs.filter(log => log.type !== 'SYS');
    }, [logs, showMetadata]);

    // Determine which search text to use based on active mode
    const activeSearchText = activeSearchMode === 'filter' ? debouncedFilterText : debouncedSearchText;

    const matchResults = useMemo((): Map<number, MatchResult> => {
        if (!activeSearchText) {
            return new Map();
        }

        if (!isRegex) {
            return findSimpleMatches(visibleLogs, activeSearchText, caseSensitive, includeTypeInSearch, viewMode);
        }

        if (!isRegexValid) {
            return new Map();
        }

        try {
            const flags = caseSensitive ? 'g' : 'gi';
            const regex = new RegExp(activeSearchText, flags);
            return enableCrossLine
                ? findCrossLineMatches(visibleLogs, regex, includeTypeInSearch, viewMode)
                : findSingleLineMatches(visibleLogs, regex, includeTypeInSearch, viewMode);
        } catch {
            return new Map();
        }
    }, [visibleLogs, activeSearchText, isRegex, isRegexValid, caseSensitive, viewMode, enableCrossLine, includeTypeInSearch]);

    const matchedLogIndices = useMemo(() => {
        return Array.from(matchResults.keys()).sort((a, b) => a - b);
    }, [matchResults]);

    useEffect(() => {
        setCurrentMatchIndex(0);
    }, [matchedLogIndices.length]);

    const { filterResult, filterIndexMap } = useMemo(() => {
        if (!activeSearchText) {
            return { filterResult: visibleLogs, filterIndexMap: null };
        }

        const matchIndices = new Set(matchResults.keys());

        // 取反模式：排除匹配行
        if (invertFilter) {
            const result: LogData[] = [];
            const indexMap = new Map<number, number>();

            visibleLogs.forEach((log, idx) => {
                if (!matchIndices.has(idx)) {
                    indexMap.set(idx, result.length);
                    result.push(log);
                }
            });

            return { filterResult: result, filterIndexMap: indexMap };
        }

        // 正常模式：仅显示匹配行
        if (matchIndices.size === 0) {
            return { filterResult: [] as LogData[], filterIndexMap: new Map<number, number>() };
        }

        const linesToShow = new Set<number>();
        const ctx = Math.max(0, debouncedContextLines);

        matchIndices.forEach(idx => {
            const start = Math.max(0, idx - ctx);
            const end = Math.min(visibleLogs.length - 1, idx + ctx);
            for (let i = start; i <= end; i++) {
                linesToShow.add(i);
            }
        });

        const sortedIndices = Array.from(linesToShow).sort((a, b) => a - b);
        const result: LogData[] = [];
        const indexMap = new Map<number, number>();
        let prevIdx = -1;

        sortedIndices.forEach(idx => {
            if (ctx > 0 && prevIdx !== -1 && idx > prevIdx + 1) {
                result.push({
                    id: -Math.random(),
                    timestamp: 0,
                    type: 'SEP',
                    data: ''
                });
            }
            prevIdx = idx;

            const log = visibleLogs[idx];
            const modifiedLog = log;

            indexMap.set(idx, result.length);
            result.push(modifiedLog);
        });

        return { filterResult: result, filterIndexMap: indexMap };
    }, [visibleLogs, debouncedFilterText, debouncedContextLines, matchResults, isRegex, isRegexValid, caseSensitive, invertFilter]);

    // activeSearchMode: 'filter' = toolbar filter (default), 'search' = overlay search
    const displayLogs = activeSearchMode === 'filter' ? filterResult : visibleLogs;

    // 获取指定行的高度（带缓存）
    const getRowHeight = useCallback((index: number): number => {
        if (!wordWrap) {
            return ROW_HEIGHT;
        }

        const log = displayLogs[index];
        if (!log) {
            return ROW_HEIGHT;
        }

        const cacheKey = `${log.id}-${containerWidth}`;
        const cached = heightCacheRef.current.get(cacheKey);
        if (cached !== undefined) {
            return cached;
        }

        const height = estimateRowHeight(log, containerWidth);
        heightCacheRef.current.set(cacheKey, height);
        return height;
    }, [wordWrap, displayLogs, containerWidth, estimateRowHeight]);

    const displayMatchResults = useMemo((): Map<number, MatchResult> => {
        if (activeSearchMode !== 'filter' || !filterIndexMap) {
            return matchResults;
        }

        const newResults = new Map<number, MatchResult>();
        matchResults.forEach((result, origIdx) => {
            const newIdx = filterIndexMap.get(origIdx);
            if (newIdx !== undefined) {
                newResults.set(newIdx, {
                    ...result,
                    logIndex: newIdx
                });
            }
        });

        return newResults;
    }, [activeSearchMode, filterIndexMap, matchResults]);

    const displayMatchedLogIndices = useMemo(() => {
        return Array.from(displayMatchResults.keys()).sort((a, b) => a - b);
    }, [displayMatchResults]);

    const goToNextMatch = useCallback(() => {
        const indices = displayMatchedLogIndices;
        if (indices.length === 0) return;

        const newIndex = (currentMatchIndex + 1) % indices.length;
        setCurrentMatchIndex(newIndex);

        if (listRef.current) {
            isProgrammaticScrollRef.current = true;
            listRef.current.scrollToRow({
                index: indices[newIndex],
                align: 'center',
                behavior: 'smooth'
            });
            // 清除程序性滚动标志
            isProgrammaticScrollRef.current = false;
        }
    }, [currentMatchIndex, displayMatchedLogIndices]);

    const goToPrevMatch = useCallback(() => {
        const indices = displayMatchedLogIndices;
        if (indices.length === 0) return;

        const newIndex = (currentMatchIndex - 1 + indices.length) % indices.length;
        setCurrentMatchIndex(newIndex);

        if (listRef.current) {
            isProgrammaticScrollRef.current = true;
            listRef.current.scrollToRow({
                index: indices[newIndex],
                align: 'center',
                behavior: 'smooth'
            });
            // 清除程序性滚动标志
            isProgrammaticScrollRef.current = false;
        }
    }, [currentMatchIndex, displayMatchedLogIndices]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            // Ctrl+F to open search overlay
            if (e.ctrlKey && e.key === 'f') {
                e.preventDefault();
                setSearchOverlayOpen(true);
                setActiveSearchMode('search');
                return;
            }

            if (e.key === 'F3' || (e.key === 'Enter' && document.activeElement?.tagName === 'INPUT')) {
                e.preventDefault();
                if (e.shiftKey) {
                    goToPrevMatch();
                } else {
                    goToNextMatch();
                }
            } else if (e.key === 'Escape') {
                if (searchOverlayOpen) {
                    setSearchOverlayOpen(false);
                    setActiveSearchMode('filter');
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [goToNextMatch, goToPrevMatch, searchOverlayOpen]);

    useEffect(() => {
        // Scroll when logs update
        if (!initialScrollDone) return; // 等待初始滚动恢复完成
        if (autoScroll && listRef.current && displayLogs.length > 0) {
            isProgrammaticScrollRef.current = true;
            listRef.current.scrollToRow({
                index: displayLogs.length - 1,
                align: 'end',
                behavior: 'auto'
            });
            // 清除程序性滚动标志
            isProgrammaticScrollRef.current = false;
        }
    }, [displayLogs.length, autoScroll, initialScrollDone]);

    // Handle Container Resize (e.g. Mini Window Toggle)
    useEffect(() => {
        const container = listContainerRef.current;
        if (!container) return;

        const observer = new ResizeObserver(() => {
            if (!initialScrollDone) return; // 等待初始滚动恢复完成
            if (autoScroll && listRef.current && displayLogs.length > 0) {
                isProgrammaticScrollRef.current = true;
                requestAnimationFrame(() => {
                    if (listRef.current) {
                        listRef.current.scrollToRow({
                            index: displayLogs.length - 1,
                            align: 'end',
                            behavior: 'auto'
                        });
                    }
                    isProgrammaticScrollRef.current = false;
                });
            }
        });

        observer.observe(container);
        return () => observer.disconnect();
    }, [autoScroll, displayLogs.length, initialScrollDone]);

    const handleScroll = useCallback((event: React.UIEvent<HTMLDivElement>) => {
        if (!isProgrammaticScrollRef.current) {
            const scrollOffset = event.currentTarget.scrollTop;
            if (scrollOffset !== config.scrollPosition) {
                // 防抖处理，避免频繁触发配置更新
                if (debouncedScrollUpdate.current) {
                    clearTimeout(debouncedScrollUpdate.current);
                }
                debouncedScrollUpdate.current = setTimeout(() => {
                    onConfigChange({ scrollPosition: scrollOffset });
                }, 150); // 150ms防抖，平衡响应性和性能
            }
        }
    }, [onConfigChange, config.scrollPosition]);

    // 重置initialScrollDone当config变化（布局切换）
    useEffect(() => {
        setInitialScrollDone(false);
    }, [config.autoScroll, config.scrollPosition]);

    // 简单直接的滚动恢复逻辑
    useEffect(() => {
        // 如果已经完成初始滚动，或者没有日志数据，直接返回
        if (initialScrollDone || displayLogs.length === 0) {
            return;
        }

        // 检查列表引用是否有效
        if (!listRef.current) {
            // 如果列表引用无效，等待一段时间后重试
            const timer = setTimeout(() => {
                setInitialScrollDone(false); // 触发重试
            }, 100);
            return () => clearTimeout(timer);
        }

        // 设置程序性滚动标志
        isProgrammaticScrollRef.current = true;

        if (config.autoScroll) {
            // 自动滚动开启：滚动到底部
            // 使用requestAnimationFrame确保在下一帧执行
            requestAnimationFrame(() => {
                if (listRef.current) {
                    listRef.current.scrollToRow({
                        index: displayLogs.length - 1,
                        align: 'end',
                        behavior: 'auto'
                    });
                }
                // 标记为已完成
                setInitialScrollDone(true);
                // 清除程序性滚动标志
                isProgrammaticScrollRef.current = false;
            });
        } else if (config.scrollPosition !== undefined) {
            // 自动滚动关闭：恢复保存的位置
            const scrollPosition = config.scrollPosition;
            // 使用requestAnimationFrame确保在下一帧执行
            requestAnimationFrame(() => {
                if (listRef.current && listRef.current.element) {
                    // 直接设置滚动位置
                    listRef.current.element.scrollTop = scrollPosition;
                }
                // 标记为已完成
                setInitialScrollDone(true);
                // 清除程序性滚动标志
                isProgrammaticScrollRef.current = false;
            });
        } else {
            // 没有保存的滚动位置，直接标记为完成
            setInitialScrollDone(true);
        }
    }, [displayLogs.length, config.autoScroll, config.scrollPosition, initialScrollDone]);

    const handleRowsRendered = useCallback((
        _visibleRows: { startIndex: number; stopIndex: number },
        _allRows: { startIndex: number; stopIndex: number }
    ) => {
        // Position-based disconnect removed.
        // Autoscroll disconnect is now triggered by explicit user actions:
        // - Click on terminal content (handleTerminalClick)
        // - Mousedown on scrollbar area (handleTerminalMouseDown)
    }, []);

    const handleSaveLog = async () => {
        try {
            const path = await save({
                filters: [{
                    name: 'Log Files',
                    extensions: ['txt', 'log', 'json']
                }]
            });

            if (!path) return;

            let content = '';
            // Save what is currently visible (including filtered out SYS?) 
            // The requirement "WYSIWYG" implies we save visibleLogs.
            // If SYS is hidden via Info=Off, it should not be in the file?
            // "if this button off, sys entire message disappear" -> "WYSIWYG" -> save should exclude it.
            // Using displayLogs (which is based on visibleLogs) ensures we save what we see.
            // BUT, displayLogs is ALSO affected by SEARCH FILTER.
            // Usually SAVE saves everything. 
            // However, the rule "hide SYS entire message" suggests it's a view filter effectively cleaning the data stream view.
            // Let's assume we save `visibleLogs` (all logs minus hidden SYS), but ignoring Search filters.

            // Wait, standard Save usually saves everything. But if I hide SYS, maybe I don't want to save SYS.
            // Let's stick to the prompt: "ensure current displayed and saved are consistent".
            // If I search filter, I usually still want to save the "full" (but maybe metadata-less) log?
            // Actually, if I am in filter mode, I see only filtered lines. Should I save only filtered lines?
            // Usually "Save Log" implies saving the session.
            // But "WYSIWYG" implies saving what I see.
            // Let's use `visibleLogs` (which respects Info toggle) but NOT `displayLogs` (which respects Search).
            // This is a safe middle ground: Info toggle acts as a global view setting (like a channel filter), while Search is temporary.
            // So I will iterate `visibleLogs`.

            visibleLogs.forEach(log => {
                content += formatLogLine(log, showMetadata, viewMode) + '\n';
            });

            await writeTextFile(path, content);
        } catch (err) {
            console.error('Failed to save log:', err);
        }
    };

    const handleLoadLog = async () => {
        if (!setLogs) return;

        try {
            const path = await open({
                filters: [{
                    name: 'Log Files',
                    extensions: ['txt', 'log']
                }]
            });

            if (!path || Array.isArray(path)) return;

            const content = await readTextFile(path);
            const lines = content.split(/\r?\n/);

            const newLogs: LogData[] = [];
            const now = Date.now();
            const logRegex = /^\[(\d{2}:\d{2}:\d{2}\.\d{3})\] \[(\w+)\] (.*)$/;

            let metadataMatchCount = 0;
            let validLineCount = 0;

            lines.forEach((line, index) => {
                if (!line.trim()) return;
                validLineCount++;

                const match = line.match(logRegex);
                if (match) {
                    metadataMatchCount++;
                    const [, _timeStr, typeStr, dataStr] = match;
                    newLogs.push({
                        id: now + index,
                        timestamp: now,
                        type: typeStr as any,
                        data: dataStr
                    });
                } else {
                    // Fallback to RX so it is visible even if Info is off
                    newLogs.push({
                        id: now + index,
                        timestamp: now,
                        type: 'RX',
                        data: line
                    });
                }
            });

            setLogs(newLogs);

            // Auto-detect metadata
            // If more than 50% of lines have metadata, show it. Otherwise hide it.
            if (validLineCount > 0 && (metadataMatchCount / validLineCount) > 0.5) {
                setShowMetadata(true);
            } else {
                setShowMetadata(false);
            }

        } catch (err) {
            console.error('Failed to load log:', err);
        }
    };



    const rowProps = useMemo<LogRowProps>(() => ({
        logs: displayLogs,
        viewMode,
        matchResults: displayMatchResults,
        currentMatchIndex,
        matchedLogIndices: displayMatchedLogIndices,
        wordWrap: wordWrap,
        showMetadata,
        showControlChars,
        includeTypeInSearch,
        highlightRules
    }), [displayLogs, viewMode, displayMatchResults, currentMatchIndex, displayMatchedLogIndices, wordWrap, showMetadata, showControlChars, includeTypeInSearch, highlightRules]);

    const totalMatches = displayMatchedLogIndices.length;

    return (
        <div className="flex flex-col h-full w-full">
            {/* Toolbar - Simplified Single Row Layout */}
            <div className="border-b border-border bg-muted">
                <div className="flex items-center px-2 py-1 gap-2">
                    {/* LEFT CONTROLS: Clear, Load, Save, Info */}
                    <div className="flex items-center gap-1 shrink-0">
                        <button onClick={onClear} className="shrink-0 p-1 hover:bg-black/10 rounded" title={t('components:TerminalContainer.tooltips.clearOutput') as string}>
                            <Trash2 className="w-4 h-4 text-muted-foreground" />
                        </button>
                        {setLogs && (
                            <button onClick={handleLoadLog} className="shrink-0 p-1 hover:bg-black/10 rounded" title={t('components:TerminalContainer.tooltips.loadLog') as string}>
                                <FolderOpen className="w-4 h-4 text-muted-foreground" />
                            </button>
                        )}
                        <button onClick={handleSaveLog} className="shrink-0 p-1 hover:bg-black/10 rounded" title={t('components:TerminalContainer.tooltips.saveLog') as string}>
                            <SaveIcon className="w-4 h-4 text-muted-foreground" />
                        </button>

                        <div className="shrink-0 h-4 w-[1px] bg-border mx-1" />

                        <button
                            onClick={() => updateShowMetadata(!showMetadata)}
                            className={cn(
                                "shrink-0 px-2 py-0.5 rounded text-[10px] font-medium border border-transparent transition-colors whitespace-nowrap",
                                showMetadata ? "bg-primary/10 text-primary border-primary/20" : "text-muted-foreground hover:bg-black/5"
                            )}
                            title={t('components:TerminalContainer.tooltips.toggleTimestampInfoSys') as string}
                        >
                            {t('components:TerminalContainer.labels.info') as string}
                        </button>

                        <div className="shrink-0 h-4 w-[1px] bg-border mx-1" />
                    </div>

                    {/* FILTER INPUT (Flex 1) */}
                    <div className="relative flex-1 min-w-[200px]">
                        <Search className={cn(
                            "w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground",
                        )} />

                        <input
                            type="text"
                            placeholder={includeTypeInSearch ? t('components:TerminalContainer.placeholders.filterRxTx') as string : (isRegex ? t('components:TerminalContainer.placeholders.filterRegex') as string : t('components:TerminalContainer.placeholders.filter') as string)}
                            title={t('components:TerminalContainer.tooltips.ctrlFForSearchMode') as string}
                            className={cn(
                                "w-full h-7 pl-7 pr-[140px] text-xs rounded border bg-background focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50 disabled:cursor-not-allowed",
                                !isRegexValid ? "border-red-500 focus:ring-red-500" : "border-input"
                            )}
                            value={filterText}
                            onChange={e => setFilterText(e.target.value)}
                        />

                        {/* Option Buttons (Inside Input) */}
                        <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                            <button
                                onClick={() => setInvertFilter(!invertFilter)}
                                className={cn(
                                    "w-6 h-6 flex items-center justify-center rounded text-xs font-mono font-bold transition-colors",
                                    "disabled:opacity-50 disabled:cursor-not-allowed",
                                    invertFilter ? "bg-red-500/20 text-red-500" : "text-muted-foreground hover:bg-black/5"
                                )}
                                title={invertFilter ? t('components:TerminalContainer.tooltips.invertFilterOff') as string : t('components:TerminalContainer.tooltips.invertFilterOn') as string}
                            >
                                !
                            </button>
                            <button
                                onClick={() => setIsRegex(!isRegex)}
                                className={cn(
                                    "w-6 h-6 flex items-center justify-center rounded text-xs font-mono font-bold transition-colors",
                                    "disabled:opacity-50 disabled:cursor-not-allowed",
                                    isRegex ? "bg-primary/20 text-primary" : "text-muted-foreground hover:bg-black/5"
                                )}
                                title={isRegex ? t('components:TerminalContainer.tooltips.plainTextMode') as string : t('components:TerminalContainer.tooltips.regexMode') as string}
                            >
                                .*
                            </button>
                            {viewMode !== 'HEX' && (
                                <>
                                    <button
                                        onClick={() => setCaseSensitive(!caseSensitive)}
                                        className={cn(
                                            "w-6 h-6 flex items-center justify-center rounded text-xs font-bold transition-colors",
                                            "disabled:opacity-50 disabled:cursor-not-allowed",
                                            caseSensitive ? "bg-primary/20 text-primary" : "text-muted-foreground hover:bg-black/5"
                                        )}
                                        title={caseSensitive ? t('components:TerminalContainer.tooltips.caseInsensitive') as string : t('components:TerminalContainer.tooltips.caseSensitive') as string}
                                    >
                                        Aa
                                    </button>
                                    <button
                                        onClick={() => setEnableCrossLine(!enableCrossLine)}
                                        className={cn(
                                            "w-6 h-6 flex items-center justify-center rounded transition-colors",
                                            "disabled:opacity-50 disabled:cursor-not-allowed",
                                            enableCrossLine ? "bg-primary/20 text-primary" : "text-muted-foreground hover:bg-black/5"
                                        )}
                                        title={enableCrossLine ? t('components:TerminalContainer.tooltips.enableCrossLine') as string : t('components:TerminalContainer.tooltips.crossLineAllowed') as string}
                                    >
                                        <span className="font-mono text-xs font-bold">\n</span>
                                    </button>
                                </>
                            )}
                            <button
                                onClick={() => updateIncludeTypeInSearch(!includeTypeInSearch)}
                                className={cn(
                                    "w-6 h-6 flex items-center justify-center rounded text-[10px] font-bold transition-colors",
                                    "disabled:opacity-50 disabled:cursor-not-allowed",
                                    includeTypeInSearch ? "bg-primary/20 text-primary" : "text-muted-foreground hover:bg-black/5"
                                )}
                                title={includeTypeInSearch ? t('components:TerminalContainer.tooltips.searchContentOnly') as string : t('components:TerminalContainer.tooltips.searchIncludesType') as string}
                            >
                                @
                            </button>
                        </div>
                    </div>

                    {/* CTX Input (Always visible) */}
                    <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[10px] font-medium text-muted-foreground" title={t('components:TerminalContainer.tooltips.contextLines') as string}>{t('components:TerminalContainer.labels.ctx') as string}</span>
                        <input
                            type="number"
                            min="0"
                            max="50"
                            className="w-10 h-7 px-1 text-xs text-center rounded border border-input bg-background focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50 disabled:cursor-not-allowed"
                            value={contextLines || ''}
                            onChange={e => setContextLines(parseInt(e.target.value) || 0)}
                            title="Number of context lines around matches"
                        />
                    </div>

                    {/* Match Count */}
                    {filterText && (
                        <span className={cn(
                            "text-[10px] text-muted-foreground bg-black/5 px-2 py-1 rounded whitespace-nowrap text-center min-w-[3em] shrink-0",
                        )}>
                            {totalMatches} {t('results') as string}
                        </span>
                    )}

                    {/* RIGHT CONTROLS */}
                    <div className="flex items-center gap-1 shrink-0">
                        <div className="h-4 w-[1px] bg-border mx-1" />
                        <button
                            onClick={() => updateShowControlChars(!showControlChars)}
                            className={cn(
                                "p-1 rounded transition-colors",
                                showControlChars ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-black/5"
                            )}
                            title={showControlChars ? t('hideControlChars') as string : t('showControlChars') as string}
                        >
                            <Pilcrow className="w-4 h-4" />
                        </button>
                        <button
                            onClick={() => updateWordWrap(!wordWrap)}
                            className={cn(
                                "p-1 rounded transition-colors",
                                wordWrap ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-black/5"
                            )}
                            title={wordWrap ? t('wordWrapOff') as string : t('wordWrapOn') as string}
                        >
                            <WrapText className="w-4 h-4" />
                        </button>
                        <button
                            onClick={() => {
                                updateAutoScroll(!autoScroll);
                                // Set temporary override to ignore scroll events
                                if (userManualOverrideRef.current) {
                                    clearTimeout(userManualOverrideRef.current);
                                }
                                userManualOverrideRef.current = setTimeout(() => {
                                    userManualOverrideRef.current = null;
                                }, 1000);
                            }}
                            className={cn(
                                "px-1.5 py-0.5 rounded text-[9px] font-medium border border-transparent transition-colors flex flex-col items-center leading-tight",
                                autoScroll ? "bg-primary/10 text-primary border-primary/20" : "text-muted-foreground hover:bg-black/5"
                            )}
                            title={autoScroll ? t('autoScrollOff') as string : t('autoScrollOn') as string}
                        >
                            <span>{t('auto') as string}</span>
                            <span>{t('scroll') as string}</span>
                        </button>

                    </div>
                </div>
            </div>

            {/* Virtualized List */}
            <div
                ref={listContainerRef}
                className="flex-1 min-h-0 bg-white border-t border-border relative"
                onClick={handleTerminalClick}
                onMouseDown={handleTerminalMouseDown}
            >
                {/* Search Overlay (Ctrl+F) */}
                {searchOverlayOpen && (
                    <SearchOverlay
                        isOpen={searchOverlayOpen}
                        onClose={() => {
                            setSearchOverlayOpen(false);
                            setActiveSearchMode('filter');
                        }}
                        searchText={searchText}
                        onSearchChange={setSearchText}
                        isRegex={isRegex}
                        onRegexChange={setIsRegex}
                        caseSensitive={caseSensitive}
                        onCaseSensitiveChange={setCaseSensitive}
                        enableCrossLine={enableCrossLine}
                        onCrossLineChange={setEnableCrossLine}
                        includeTypeInSearch={includeTypeInSearch}
                        onIncludeTypeChange={updateIncludeTypeInSearch}
                        isRegexValid={isRegexValid}
                        totalMatches={totalMatches}
                        currentMatchIndex={currentMatchIndex}
                        onNext={goToNextMatch}
                        onPrev={goToPrevMatch}
                        viewMode={viewMode}
                    />
                )}
                <AutoSizer
                    renderProp={({ height, width }) => {
                        if (height === undefined || width === undefined) {
                            return null;
                        }
                        // 更新容器宽度以供高度计算使用
                        if (width !== containerWidth) {
                            // 使用 setTimeout 避免在 render 中直接 setState
                            setTimeout(() => setContainerWidth(width), 0);
                        }
                        return (
                            <List
                                key={listKey}
                                listRef={listRef}
                                rowComponent={LogRow}
                                rowProps={rowProps}
                                rowCount={displayLogs.length}
                                rowHeight={wordWrap ? getRowHeight : ROW_HEIGHT}
                                className="font-mono text-xs"
                                overscanCount={10}
                                style={{ height, width }}
                                onRowsRendered={handleRowsRendered}
                                onScroll={handleScroll}
                            />
                        );
                    }}
                />
            </div>
        </div >
    );
};
