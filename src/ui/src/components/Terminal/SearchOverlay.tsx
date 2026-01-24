import { useRef, useEffect, useCallback } from 'react';
import { cn } from '../../lib/utils';
import { Search, X, ChevronUp, ChevronDown } from 'lucide-react';
import { ViewMode } from './LogEntry';

interface SearchOverlayProps {
    isOpen: boolean;
    onClose: () => void;
    searchText: string;
    onSearchChange: (text: string) => void;
    isRegex: boolean;
    onRegexChange: (value: boolean) => void;
    caseSensitive: boolean;
    onCaseSensitiveChange: (value: boolean) => void;
    enableCrossLine: boolean;
    onCrossLineChange: (value: boolean) => void;
    includeTypeInSearch: boolean;
    onIncludeTypeChange: (value: boolean) => void;
    isRegexValid: boolean;
    totalMatches: number;
    currentMatchIndex: number;
    onNext: () => void;
    onPrev: () => void;
    viewMode: ViewMode;
}

export const SearchOverlay = ({
    isOpen,
    onClose,
    searchText,
    onSearchChange,
    isRegex,
    onRegexChange,
    caseSensitive,
    onCaseSensitiveChange,
    enableCrossLine,
    onCrossLineChange,
    includeTypeInSearch,
    onIncludeTypeChange,
    isRegexValid,
    totalMatches,
    currentMatchIndex,
    onNext,
    onPrev,
    viewMode
}: SearchOverlayProps) => {
    const inputRef = useRef<HTMLInputElement>(null);

    // Auto-focus input when opened
    useEffect(() => {
        if (isOpen && inputRef.current) {
            inputRef.current.focus();
            inputRef.current.select();
        }
    }, [isOpen]);

    // Keyboard shortcuts
    const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
        if (e.key === 'Escape') {
            onClose();
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (e.shiftKey) {
                onPrev();
            } else {
                onNext();
            }
        } else if (e.key === 'F3') {
            e.preventDefault();
            if (e.shiftKey) {
                onPrev();
            } else {
                onNext();
            }
        }
    }, [onClose, onNext, onPrev]);

    if (!isOpen) return null;

    // Adjust padding based on visible buttons
    // Base padding (search icon + gap): 28px
    // Approx width per button: 24px + 2px gap = 26px
    // Buttons: @ (Type), .* (Regex), Aa (Case), \n (CrossLine)
    // HEX mode: @, .* (2 buttons) -> ~52px + cushion -> ~80px?
    // ASCII mode: 4 buttons -> ~104px + cushion -> ~115px
    const paddingRight = viewMode === 'HEX' ? 'pr-[80px]' : 'pr-[115px]';

    return (
        <div
            className="absolute top-2 right-4 z-50 bg-background border border-border rounded-lg shadow-lg p-2 flex items-center gap-2"
            onKeyDown={handleKeyDown}
        >
            {/* Search Input */}
            <div className="relative">
                <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                    ref={inputRef}
                    type="text"
                    placeholder={includeTypeInSearch ? "Search (RX/TX...)..." : "Search..."}
                    className={cn(
                        "w-48 h-7 pl-7 text-xs rounded border bg-background focus:outline-none focus:ring-1 focus:ring-ring",
                        paddingRight,
                        !isRegexValid ? "border-red-500 focus:ring-red-500" : "border-input"
                    )}
                    value={searchText}
                    onChange={e => onSearchChange(e.target.value)}
                />

                {/* Option Buttons (Inside Input) */}
                <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                    <button
                        onClick={() => onIncludeTypeChange(!includeTypeInSearch)}
                        className={cn(
                            "w-6 h-6 flex items-center justify-center rounded text-[10px] font-bold transition-colors",
                            includeTypeInSearch ? "bg-primary/20 text-primary" : "text-muted-foreground hover:bg-black/5"
                        )}
                        title={includeTypeInSearch ? "Search includes type (RX/TX/SYS/ERR)" : "Search content only"}
                    >
                        @
                    </button>
                    <button
                        onClick={() => onRegexChange(!isRegex)}
                        className={cn(
                            "w-6 h-6 flex items-center justify-center rounded text-xs font-mono font-bold transition-colors",
                            isRegex ? "bg-primary/20 text-primary" : "text-muted-foreground hover:bg-black/5"
                        )}
                        title={isRegex ? "Regex mode" : "Plain text mode"}
                    >
                        .*
                    </button>
                    {viewMode !== 'HEX' && (
                        <>
                            <button
                                onClick={() => onCaseSensitiveChange(!caseSensitive)}
                                className={cn(
                                    "w-6 h-6 flex items-center justify-center rounded text-xs font-bold transition-colors",
                                    caseSensitive ? "bg-primary/20 text-primary" : "text-muted-foreground hover:bg-black/5"
                                )}
                                title={caseSensitive ? "Case sensitive" : "Case insensitive"}
                            >
                                Aa
                            </button>
                            <button
                                onClick={() => onCrossLineChange(!enableCrossLine)}
                                className={cn(
                                    "w-6 h-6 flex items-center justify-center rounded transition-colors",
                                    enableCrossLine ? "bg-primary/20 text-primary" : "text-muted-foreground hover:bg-black/5"
                                )}
                                title={enableCrossLine ? "Cross-line allowed" : "Enable cross-line"}
                            >
                                <span className="font-mono text-xs font-bold">\n</span>
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Match Count */}
            <span className={cn(
                "text-[10px] text-muted-foreground bg-black/5 px-2 py-1 rounded whitespace-nowrap text-center min-w-[3em]",
            )}>
                {totalMatches > 0 ? `${currentMatchIndex + 1}/${totalMatches}` : 'No results'}
            </span>

            {/* Navigation Buttons */}
            <div className="flex items-center gap-0.5">
                <button
                    onClick={onPrev}
                    disabled={totalMatches === 0}
                    className="p-1 hover:bg-black/10 rounded disabled:opacity-30"
                    title="Previous Match (Shift+Enter)"
                >
                    <ChevronUp className="w-4 h-4 text-muted-foreground" />
                </button>
                <button
                    onClick={onNext}
                    disabled={totalMatches === 0}
                    className="p-1 hover:bg-black/10 rounded disabled:opacity-30"
                    title="Next Match (Enter)"
                >
                    <ChevronDown className="w-4 h-4 text-muted-foreground" />
                </button>
            </div>

            {/* Close Button */}
            <button
                onClick={onClose}
                className="p-1 hover:bg-black/10 rounded"
                title="Close (Escape)"
            >
                <X className="w-4 h-4 text-muted-foreground" />
            </button>
        </div>
    );
};
