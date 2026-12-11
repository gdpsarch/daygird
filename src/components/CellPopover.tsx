import React, { useEffect, useRef, useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { formatWeekdayReadableDate } from '../utils/dateGrid';

interface CellPopoverProps {
  dateKey: string;
  currentValue: number;
  unit: string;
  trackerTitle: string;
  anchorRect: DOMRect;
  onSave: (dateKey: string, value: number) => void;
  onClose: () => void;
}

export const CellPopover: React.FC<CellPopoverProps> = ({
  dateKey,
  currentValue,
  unit,
  trackerTitle,
  anchorRect,
  onSave,
  onClose,
}) => {
  const [inputValue, setInputValue] = useState<string>(currentValue > 0 ? String(currentValue) : '');
  const [error, setError] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [dateKey]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    const handlePointerDown = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handlePointerDown);
    };
  }, [onClose]);

  // Compute viewport-safe position near clicked cell
  const popoverWidth = 264;
  const popoverHeight = 176;
  const margin = 12;

  let left = anchorRect.left + anchorRect.width / 2 - popoverWidth / 2;
  left = Math.max(margin, Math.min(window.innerWidth - popoverWidth - margin, left));

  let top = anchorRect.bottom + 8;
  if (top + popoverHeight > window.innerHeight - margin) {
    top = Math.max(margin, anchorRect.top - popoverHeight - 8);
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputValue.trim();
    if (trimmed === '') {
      onSave(dateKey, 0);
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setError('Enter a non-negative number.');
      return;
    }
    onSave(dateKey, parsed);
  };

  const handleQuickIncrement = () => {
    const current = Number(inputValue) || 0;
    const next = current + 1;
    setInputValue(String(next));
    setError(null);
  };

  return (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label={`Log activity for ${formatWeekdayReadableDate(dateKey)}`}
      style={{ top: `${top}px`, left: `${left}px`, width: `${popoverWidth}px` }}
      className="fixed z-50 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#161b22] shadow-xl p-3.5 text-[#1f2328] dark:text-[#e6edf3]"
    >
      <div className="flex items-start justify-between gap-2 mb-2.5">
        <div className="min-w-0">
          <div className="text-xs font-semibold truncate">{trackerTitle}</div>
          <div className="text-[11px] text-[#656d76] dark:text-[#8b949e] tabular-nums">
            {formatWeekdayReadableDate(dateKey)}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close popover"
          className="p-1 rounded-md text-[#656d76] dark:text-[#8b949e] hover:text-[#1f2328] dark:hover:text-[#e6edf3] hover:bg-[#f3f4f6] dark:hover:bg-[#21262d] transition-colors"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2.5">
        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <input
              ref={inputRef}
              type="number"
              step="any"
              min="0"
              value={inputValue}
              onChange={(e) => {
                setInputValue(e.target.value);
                setError(null);
              }}
              placeholder="0"
              className="w-full rounded-md border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#0d1117] px-2.5 py-1.5 text-sm font-mono tabular-nums text-[#1f2328] dark:text-[#e6edf3] focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500"
            />
            {unit && (
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-[#656d76] dark:text-[#8b949e] max-w-[70px] truncate">
                {unit}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleQuickIncrement}
            title="Increment by 1"
            className="inline-flex items-center justify-center gap-0.5 px-2.5 py-1.5 rounded-md border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#21262d] text-xs font-mono font-medium hover:bg-[#eaeef2] dark:hover:bg-[#30363d] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3 h-3" />
            1
          </button>
        </div>

        {error && (
          <p className="text-[11px] text-red-600 dark:text-red-400">{error}</p>
        )}

        <div className="flex items-center justify-between gap-2 pt-0.5">
          {currentValue > 0 ? (
            <button
              type="button"
              onClick={() => onSave(dateKey, 0)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-[#656d76] dark:text-[#8b949e] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-500/10 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3 h-3" />
              Clear
            </button>
          ) : (
            <span className="text-[11px] text-[#656d76] dark:text-[#8b949e]">Press Enter to save</span>
          )}
          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1 rounded-md text-xs font-medium text-[#656d76] dark:text-[#8b949e] hover:bg-[#f3f4f6] dark:hover:bg-[#21262d] transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3 py-1 rounded-md text-xs font-medium bg-[#1f883d] dark:bg-[#238636] text-white hover:bg-[#1a7f37] dark:hover:bg-[#2ea043] transition-colors whitespace-nowrap shrink-0"
            >
              Save
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
