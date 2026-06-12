import { useState, useRef, useEffect, KeyboardEvent } from 'react';
import { cn } from '../lib/utils';
import { useI18n } from '../i18n/hooks';

export interface AutocompleteItem {
    id: string;
    text: string;
    type: 'command' | 'history';
    isHex?: boolean;
}

interface CommandInputProps {
    value: string;
    onChange: (value: string) => void;
    onSend: (value: string) => void;
    onSelectSuggestion?: (item: AutocompleteItem | null) => void;
    disabled?: boolean;
    placeholder?: string;
    suggestions: AutocompleteItem[];
    className?: string;
}

export function CommandInput({
    value,
    onChange,
    onSend,
    onSelectSuggestion,
    disabled,
    placeholder = "Send...",
    suggestions,
    className
}: CommandInputProps) {
    const { t } = useI18n();
    const [showDropdown, setShowDropdown] = useState(false);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);

    // Filter suggestions based on input
    const filteredSuggestions = value.trim()
        ? suggestions.filter(s =>
            s.text.toLowerCase().includes(value.toLowerCase())
        )
        : suggestions;

    useEffect(() => {
        setSelectedIndex(0);
    }, [value]);

    useEffect(() => {
        // Scroll selected item into view
        if (dropdownRef.current && showDropdown) {
            const selectedItem = dropdownRef.current.children[selectedIndex] as HTMLElement;
            if (selectedItem) {
                selectedItem.scrollIntoView({ block: 'nearest' });
            }
        }
    }, [selectedIndex, showDropdown]);

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (!showDropdown || filteredSuggestions.length === 0) {
            if (e.key === 'Enter') {
                onSend(value);
                return;
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                setShowDropdown(true);
                e.preventDefault();
                return;
            }
            return;
        }

        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                setSelectedIndex(prev =>
                    prev < filteredSuggestions.length - 1 ? prev + 1 : 0
                );
                break;
            case 'ArrowUp':
                e.preventDefault();
                setSelectedIndex(prev =>
                    prev > 0 ? prev - 1 : filteredSuggestions.length - 1
                );
                break;
            case 'Enter':
                e.preventDefault();
                if (filteredSuggestions[selectedIndex]) {
                    onChange(filteredSuggestions[selectedIndex].text);
                    onSelectSuggestion?.(filteredSuggestions[selectedIndex]);
                    setShowDropdown(false);
                    // Optional: send immediately after selecting
                    // onSend(filteredSuggestions[selectedIndex].text);
                } else {
                    onSend(value);
                }
                break;
            case 'Escape':
                setShowDropdown(false);
                break;
            case 'Tab':
                e.preventDefault();
                if (filteredSuggestions[selectedIndex]) {
                    onChange(filteredSuggestions[selectedIndex].text);
                    onSelectSuggestion?.(filteredSuggestions[selectedIndex]);
                    setShowDropdown(false);
                }
                break;
        }
    };

    const handleFocus = () => {
        if (suggestions.length > 0) {
            setShowDropdown(true);
        }
    };

    const handleBlur = () => {
        // Delay to allow click on dropdown item
        setTimeout(() => setShowDropdown(false), 150);
    };

    const handleSuggestionClick = (item: AutocompleteItem) => {
        onChange(item.text);
        onSelectSuggestion?.(item);
        setShowDropdown(false);
        inputRef.current?.focus();
    };

    return (
        <div className={cn("relative flex-1 min-w-0", className)}>
            <input
                ref={inputRef}
                type="text"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={handleKeyDown}
                onFocus={handleFocus}
                onBlur={handleBlur}
                placeholder={placeholder === "Send..." ? t('components:CommandInput.placeholderDefault') : placeholder}
                disabled={disabled}
                className="w-full h-7 px-2 text-xs border border-border rounded bg-background disabled:opacity-50 disabled:cursor-not-allowed"
            />

            {/* Dropdown */}
            {showDropdown && filteredSuggestions.length > 0 && (
                <div
                    ref={dropdownRef}
                    className="absolute bottom-full left-0 right-0 mb-1 max-h-[200px] overflow-y-auto bg-popover border border-border rounded-md shadow-lg z-50"
                >
                    {filteredSuggestions.map((item, index) => (
                        <div
                            key={item.id}
                            onClick={() => handleSuggestionClick(item)}
                            className={cn(
                                "px-2 py-1.5 text-xs cursor-pointer flex items-center gap-2",
                                index === selectedIndex
                                    ? "bg-accent text-accent-foreground"
                                    : "hover:bg-muted"
                            )}
                        >
                            <span className="flex items-center gap-1 shrink-0">
                                <span className={cn(
                                    "text-[9px] px-1 py-0.5 rounded",
                                    item.type === 'command'
                                        ? "bg-blue-100 text-blue-700"
                                        : "bg-gray-100 text-gray-600"
                                )}>
                                    {item.type === 'command' ? t('components:CommandInput.commandLabel') : t('components:CommandInput.historyLabel')}
                                </span>
                                {item.isHex && (
                                    <span className="text-[9px] px-1 py-0.5 rounded bg-amber-100 text-amber-700 font-mono">
                                        HEX
                                    </span>
                                )}
                            </span>
                            <span className="truncate font-mono">{item.text}</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
