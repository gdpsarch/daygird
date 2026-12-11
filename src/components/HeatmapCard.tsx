import React, { useMemo, useState } from 'react';
import { CalendarPlus, Link2, Pencil, Trash2 } from 'lucide-react';
import { COLOR_THEMES } from '../constants/themes';
import { GridDay, HeatmapGridData, ThemeMode, Tracker, ViewRange } from '../types';
import {
  computeTrackerStats,
  formatNumericValue,
  formatReadableDate,
  getIntensityLevel,
} from '../utils/dateGrid';
import { CellPopover } from './CellPopover';

interface HeatmapCardProps {
  tracker: Tracker;
  gridData: HeatmapGridData;
  viewRange: ViewRange;
  themeMode: ThemeMode;
  activeBindingsCount: number;
  onUpdateEntry: (trackerId: string, dateKey: string, value: number) => void;
  onEditTracker: (tracker: Tracker) => void;
  onDeleteTracker: (tracker: Tracker) => void;
  onOpenLogModal: (trackerId: string) => void;
  onOpenBindingsModal: (trackerId: string) => void;
}

interface TooltipState {
  text: string;
  x: number;
  y: number;
}

interface PopoverState {
  dateKey: string;
  anchorRect: DOMRect;
}

const DAY_LABELS = [
  { row: 0, label: 'Mon' },
  { row: 1, label: '' },
  { row: 2, label: 'Wed' },
  { row: 3, label: '' },
  { row: 4, label: 'Fri' },
  { row: 5, label: '' },
  { row: 6, label: 'Sun' },
];

export const HeatmapCard: React.FC<HeatmapCardProps> = ({
  tracker,
  gridData,
  viewRange,
  themeMode,
  activeBindingsCount,
  onUpdateEntry,
  onEditTracker,
  onDeleteTracker,
  onOpenLogModal,
  onOpenBindingsModal,
}) => {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [activePopover, setActivePopover] = useState<PopoverState | null>(null);

  const colorConfig = COLOR_THEMES[tracker.color] ?? COLOR_THEMES.green;
  const palette = themeMode === 'dark' ? colorConfig.dark : colorConfig.light;

  const stats = useMemo(
    () => computeTrackerStats(tracker, gridData.rangeStartKey, gridData.rangeEndKey),
    [tracker, gridData.rangeStartKey, gridData.rangeEndKey]
  );

  const timeframeLabel = viewRange === 'rolling' ? 'in the last year' : `in ${viewRange}`;
  const formattedTotal = formatNumericValue(stats.totalInView);
  const unitLabel = tracker.unit
    ? tracker.unit
    : stats.totalInView === 1
      ? 'entry'
      : 'entries';

  const formatCellTooltip = (day: GridDay, val: number): string => {
    const dateStr = formatReadableDate(day.dateKey);
    if (!val || val <= 0) {
      return `No activity on ${dateStr}`;
    }
    const valStr = formatNumericValue(val);
    if (tracker.unit) {
      return `${valStr} ${tracker.unit} on ${dateStr}`;
    }
    return `${valStr} logged on ${dateStr}`;
  };

  const getLegendTitle = (level: 0 | 1 | 2 | 3 | 4): string => {
    if (level === 0) return 'No activity (0)';
    const unitSuffix = tracker.unit ? ` ${tracker.unit}` : '';
    if (tracker.thresholds && tracker.thresholds.length === 4) {
      const t = tracker.thresholds;
      if (level === 4) return `${formatNumericValue(t[3])}+${unitSuffix}`;
      return `${formatNumericValue(t[level - 1])}–${formatNumericValue(t[level] - 1)}${unitSuffix}`;
    }
    if (stats.maxOverall <= 0) return `Level ${level}`;
    const minRatio = (level - 1) * 0.25;
    const maxRatio = level * 0.25;
    const minVal = level === 1 ? 1 : Math.ceil(stats.maxOverall * minRatio);
    const maxVal = Math.floor(stats.maxOverall * maxRatio);
    if (stats.maxOverall < 4) {
      return `Level ${level} (${Math.round(minRatio * 100 + 1)}–${Math.round(maxRatio * 100)}% of max)`;
    }
    return minVal >= maxVal
      ? `${formatNumericValue(maxVal)}${unitSuffix}`
      : `${formatNumericValue(minVal)}–${formatNumericValue(maxVal)}${unitSuffix}`;
  };

  const handleCellEnter = (e: React.MouseEvent<HTMLButtonElement> | React.FocusEvent<HTMLButtonElement>, day: GridDay, val: number) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltip({
      text: formatCellTooltip(day, val),
      x: rect.left + rect.width / 2,
      y: rect.top,
    });
  };

  const handleCellClick = (e: React.MouseEvent<HTMLButtonElement>, day: GridDay) => {
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltip(null);
    setActivePopover({
      dateKey: day.dateKey,
      anchorRect: rect,
    });
  };

  const weekCount = gridData.weeks.length;
  // Each column is 13px wide + 3px gap = 16px pitch
  const pitch = 16;

  return (
    <section
      aria-label={`${tracker.title} contribution heatmap`}
      className="rounded-xl border border-[#d0d7de] dark:border-[#30363d] bg-white dark:bg-[#0d1117] p-5 sm:p-6 transition-colors"
    >
      {/* Card Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 mb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <span
              className="w-3 h-3 rounded-[3px] shrink-0 border border-black/10 dark:border-white/10"
              style={{ backgroundColor: palette[3] }}
              aria-hidden="true"
            />
            <h2 className="text-base sm:text-lg font-semibold tracking-tight text-[#1f2328] dark:text-[#e6edf3] truncate">
              {tracker.title}
            </h2>
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-[#656d76] dark:text-[#8b949e]">
            <span className="font-medium text-[#1f2328] dark:text-[#e6edf3] tabular-nums">
              {formattedTotal} {unitLabel} {timeframeLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {stats.activeDaysInView} active {stats.activeDaysInView === 1 ? 'day' : 'days'}
            </span>
            {stats.maxInView > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  Peak {formatNumericValue(stats.maxInView)}
                  {tracker.unit ? ` ${tracker.unit}` : ''}
                </span>
              </>
            )}
            {stats.currentStreak > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {stats.currentStreak}-day streak
                </span>
              </>
            )}
            {activeBindingsCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {activeBindingsCount} {activeBindingsCount === 1 ? 'source bound' : 'sources bound'}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Card Action Buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenLogModal(tracker.id)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#161b22] text-xs font-medium text-[#1f2328] dark:text-[#e6edf3] hover:bg-[#eaeef2] dark:hover:bg-[#21262d] transition-colors whitespace-nowrap shrink-0"
          >
            <CalendarPlus className="w-3.5 h-3.5 text-[#656d76] dark:text-[#8b949e]" />
            Log
          </button>
          <button
            type="button"
            onClick={() => onOpenBindingsModal(tracker.id)}
            aria-label={`Manage bindings for ${tracker.title}`}
            title="Manage bindings & ingestion"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#d0d7de] dark:border-[#30363d] bg-[#f6f8fa] dark:bg-[#161b22] text-xs font-medium text-[#1f2328] dark:text-[#e6edf3] hover:bg-[#eaeef2] dark:hover:bg-[#21262d] transition-colors whitespace-nowrap shrink-0"
          >
            <Link2 className="w-3.5 h-3.5 text-[#656d76] dark:text-[#8b949e]" />
            Bind
          </button>
          <button
            type="button"
            onClick={() => onEditTracker(tracker)}
            aria-label={`Edit ${tracker.title}`}
            title="Edit tracker"
            className="inline-flex items-center justify-center p-1.5 rounded-lg border border-transparent text-[#656d76] dark:text-[#8b949e] hover:text-[#1f2328] dark:hover:text-[#e6edf3] hover:bg-[#f3f4f6] dark:hover:bg-[#21262d] transition-colors"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteTracker(tracker)}
            aria-label={`Delete ${tracker.title}`}
            title="Delete tracker"
            className="inline-flex items-center justify-center p-1.5 rounded-lg border border-transparent text-[#656d76] dark:text-[#8b949e] hover:text-[#cf222e] dark:hover:text-[#f85149] hover:bg-red-500/10 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Heatmap Matrix Container */}
      <div className="heatmap-scroll overflow-x-auto pb-1">
        <div
          className="inline-block min-w-max select-none"
          style={{ width: `${36 + weekCount * pitch - 3}px` }}
        >
          {/* Top Month Axis */}
          <div className="relative h-5 ml-9 mb-1">
            {gridData.monthLabels.map((m) => (
              <span
                key={`${m.label}-${m.weekIndex}`}
                style={{ left: `${m.weekIndex * pitch}px` }}
                className="absolute top-0 text-[11px] leading-4 font-medium text-[#656d76] dark:text-[#8b949e] whitespace-nowrap"
              >
                {m.label}
              </span>
            ))}
          </div>

          {/* Main Grid Row: Left Day Axis (Mon-Sun) + 52/53 Week Columns */}
          <div className="flex items-start">
            {/* Left Day Axis: Strictly Monday-first (Row 0 = Mon, Row 6 = Sun) */}
            <div className="w-9 pr-2 flex flex-col gap-[3px] shrink-0">
              {DAY_LABELS.map((item) => (
                <div
                  key={item.row}
                  className="h-[13px] flex items-center justify-end text-[11px] leading-none text-[#656d76] dark:text-[#8b949e]"
                >
                  {item.label}
                </div>
              ))}
            </div>

            {/* Weeks Columns */}
            <div className="flex gap-[3px]" role="grid" aria-label={`${tracker.title} weekly grid`}>
              {gridData.weeks.map((week, wIdx) => (
                <div key={wIdx} className="flex flex-col gap-[3px]" role="row">
                  {week.map((day) => {
                    if (!day.inRange) {
                      return (
                        <div
                          key={day.dateKey}
                          className="w-[13px] h-[13px] pointer-events-none opacity-0"
                          aria-hidden="true"
                        />
                      );
                    }

                    const val = tracker.entries[day.dateKey] ?? 0;
                    const level = getIntensityLevel(val, stats.maxOverall, tracker.thresholds);
                    const cellBg = palette[level];
                    const isSelected = activePopover?.dateKey === day.dateKey;

                    return (
                      <button
                        key={day.dateKey}
                        type="button"
                        role="gridcell"
                        aria-label={formatCellTooltip(day, val)}
                        onClick={(e) => handleCellClick(e, day)}
                        onMouseEnter={(e) => handleCellEnter(e, day, val)}
                        onMouseLeave={() => setTooltip(null)}
                        onFocus={(e) => handleCellEnter(e, day, val)}
                        onBlur={() => setTooltip(null)}
                        style={{ backgroundColor: cellBg }}
                        className={`w-[13px] h-[13px] rounded-[2.5px] transition-transform duration-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:z-10 hover:scale-125 hover:z-10 ${
                          level === 0
                            ? 'border border-[#1f2328]/8 dark:border-white/[0.04]'
                            : 'border border-black/10 dark:border-white/10'
                        } ${day.isToday ? 'ring-1 ring-[#1f2328]/50 dark:ring-white/60 ring-offset-1 ring-offset-white dark:ring-offset-[#0d1117]' : ''} ${
                          isSelected ? 'ring-2 ring-emerald-400 scale-125 z-10' : ''
                        }`}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Legend Bar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#656d76] dark:text-[#8b949e]">
        <span>Click any square to log or edit a day</span>

        <div className="flex items-center gap-1.5 ml-auto" aria-label="Color intensity scale">
          <span>Less</span>
          <div className="flex items-center gap-[3px]">
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                title={getLegendTitle(lvl)}
                style={{ backgroundColor: palette[lvl] }}
                className={`w-[12px] h-[12px] rounded-[2.5px] ${
                  lvl === 0
                    ? 'border border-[#1f2328]/8 dark:border-white/[0.04]'
                    : 'border border-black/10 dark:border-white/10'
                }`}
              />
            ))}
          </div>
          <span>More</span>
        </div>
      </div>

      {/* Floating Tooltip */}
      {tooltip && !activePopover && (
        <div
          role="tooltip"
          style={{
            left: `${Math.max(110, Math.min(window.innerWidth - 110, tooltip.x))}px`,
            top: `${tooltip.y - 8}px`,
          }}
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full px-2.5 py-1.5 rounded-md bg-[#24292f] dark:bg-[#21262d] text-white border border-black/10 dark:border-[#30363d] text-xs font-medium whitespace-nowrap shadow-lg"
        >
          {tooltip.text}
        </div>
      )}

      {/* Inline Cell Popover */}
      {activePopover && (
        <CellPopover
          dateKey={activePopover.dateKey}
          currentValue={tracker.entries[activePopover.dateKey] ?? 0}
          unit={tracker.unit}
          trackerTitle={tracker.title}
          anchorRect={activePopover.anchorRect}
          onSave={(dateKey, value) => {
            onUpdateEntry(tracker.id, dateKey, value);
            setActivePopover(null);
          }}
          onClose={() => setActivePopover(null)}
        />
      )}
    </section>
  );
};
