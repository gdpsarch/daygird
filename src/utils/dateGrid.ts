import { GridDay, HeatmapGridData, MonthLabel, Tracker, TrackerStats, ViewRange } from '../types';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Formats a local Date into YYYY-MM-DD without UTC drift.
 */
export function formatDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD string into a local Date at midnight.
 */
export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0);
}

export function getTodayKey(): string {
  return formatDateKey(new Date());
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/**
 * Returns 0 for Monday, 1 for Tuesday, ..., 6 for Sunday.
 */
export function getMondayFirstIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

export function getMondayOfWeek(date: Date): Date {
  const offset = getMondayFirstIndex(date);
  return addDays(date, -offset);
}

export function getSundayOfWeek(date: Date): Date {
  const offset = 6 - getMondayFirstIndex(date);
  return addDays(date, offset);
}

/**
 * Formats a YYYY-MM-DD key into e.g. "Dec 9, 2026".
 */
export function formatReadableDate(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Formats a YYYY-MM-DD key into e.g. "Wed, Dec 9, 2026".
 */
export function formatWeekdayReadableDate(dateKey: string): string {
  const date = parseDateKey(dateKey);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Generates a Monday-first 52/53-week calendar grid for either:
 * - 'rolling': Last 365 days ending today
 * - number: Full calendar year (Jan 1 to Dec 31)
 */
export function generateHeatmapGrid(viewRange: ViewRange): HeatmapGridData {
  const todayKey = getTodayKey();
  const todayDate = parseDateKey(todayKey);

  let rangeStartDate: Date;
  let rangeEndDate: Date;

  if (viewRange === 'rolling') {
    rangeEndDate = todayDate;
    rangeStartDate = addDays(todayDate, -364);
  } else {
    rangeStartDate = new Date(viewRange, 0, 1, 0, 0, 0, 0);
    rangeEndDate = new Date(viewRange, 11, 31, 0, 0, 0, 0);
  }

  const rangeStartKey = formatDateKey(rangeStartDate);
  const rangeEndKey = formatDateKey(rangeEndDate);

  const gridStartDate = getMondayOfWeek(rangeStartDate);
  const gridEndDate = getSundayOfWeek(rangeEndDate);

  const weeks: GridDay[][] = [];
  let cursor = new Date(gridStartDate);

  while (cursor <= gridEndDate) {
    const week: GridDay[] = [];
    for (let row = 0; row < 7; row++) {
      const dateKey = formatDateKey(cursor);
      const inRange = dateKey >= rangeStartKey && dateKey <= rangeEndKey;
      week.push({
        dateKey,
        date: new Date(cursor),
        inRange,
        isToday: dateKey === todayKey,
        isFuture: dateKey > todayKey,
        dayOfWeekIndex: row, // 0 = Mon ... 6 = Sun
      });
      cursor = addDays(cursor, 1);
    }
    weeks.push(week);
  }

  // Build non-overlapping month labels aligned to the column where each month begins
  const monthLabels: MonthLabel[] = [];
  let lastPlacedWeek = -99;

  for (let w = 0; w < weeks.length; w++) {
    const week = weeks[w];
    const inRangeDays = week.filter((d) => d.inRange);
    if (inRangeDays.length === 0) continue;

    // Check if the 1st of any month falls inside this week's in-range days
    const firstOfMonthDay = inRangeDays.find((d) => d.date.getDate() === 1);

    if (w === 0) {
      // Only label column 0 if the next month isn't starting immediately in week 1 or 2
      const firstDay = inRangeDays[0];
      const nextMonthStartsSoon =
        weeks.slice(1, 3).some((wk) => wk.some((d) => d.inRange && d.date.getDate() === 1));
      if (!nextMonthStartsSoon) {
        monthLabels.push({
          label: MONTH_SHORT[firstDay.date.getMonth()],
          weekIndex: 0,
        });
        lastPlacedWeek = 0;
      }
      continue;
    }

    if (firstOfMonthDay && w - lastPlacedWeek >= 3) {
      // Avoid cramming a label on the very last partial column
      if (w <= weeks.length - 2 || inRangeDays.length >= 4) {
        monthLabels.push({
          label: MONTH_SHORT[firstOfMonthDay.date.getMonth()],
          weekIndex: w,
        });
        lastPlacedWeek = w;
      }
    }
  }

  return {
    weeks,
    monthLabels,
    rangeStartKey,
    rangeEndKey,
  };
}

/**
 * Calculates intensity level 0..4 either from custom breakpoints [L1, L2, L3, L4]
 * or dynamically against the tracker's maximum recorded value.
 */
export function getIntensityLevel(
  value: number,
  maxOverall: number,
  thresholds?: [number, number, number, number]
): 0 | 1 | 2 | 3 | 4 {
  if (!value || value <= 0) {
    return 0;
  }

  if (thresholds && thresholds.length === 4) {
    const [t1, t2, t3, t4] = thresholds;
    if (value >= t4) return 4;
    if (value >= t3) return 3;
    if (value >= t2) return 2;
    if (value >= t1) return 1;
    return 1;
  }

  if (maxOverall <= 0) {
    return 0;
  }

  const ratio = value / maxOverall;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

export function formatNumericValue(value: number): string {
  if (Number.isInteger(value)) {
    return value.toLocaleString('en-US');
  }
  return Number(value.toFixed(2)).toLocaleString('en-US');
}

export function computeTrackerStats(
  tracker: Tracker,
  rangeStartKey: string,
  rangeEndKey: string
): TrackerStats {
  const entries = tracker.entries;
  let maxOverall = 0;
  let totalInView = 0;
  let activeDaysInView = 0;
  let maxInView = 0;

  for (const [dateKey, rawVal] of Object.entries(entries)) {
    const val = Number(rawVal);
    if (!Number.isFinite(val) || val <= 0) continue;

    if (val > maxOverall) {
      maxOverall = val;
    }

    if (dateKey >= rangeStartKey && dateKey <= rangeEndKey) {
      totalInView += val;
      activeDaysInView += 1;
      if (val > maxInView) {
        maxInView = val;
      }
    }
  }

  // Compute current active streak ending today or yesterday
  const todayKey = getTodayKey();
  const todayDate = parseDateKey(todayKey);
  let currentStreak = 0;
  let cursor = new Date(todayDate);

  // If today has 0, allow streak to continue from yesterday
  if (!entries[todayKey] || entries[todayKey] <= 0) {
    cursor = addDays(cursor, -1);
  }

  while (true) {
    const key = formatDateKey(cursor);
    const val = entries[key];
    if (val && val > 0) {
      currentStreak += 1;
      cursor = addDays(cursor, -1);
    } else {
      break;
    }
  }

  return {
    totalInView,
    activeDaysInView,
    maxOverall,
    maxInView,
    currentStreak,
  };
}

export function getAvailableYears(trackers: Tracker[]): number[] {
  const currentYear = new Date().getFullYear();
  const yearSet = new Set<number>([currentYear, currentYear - 1]);

  for (const tracker of trackers) {
    for (const [dateKey, val] of Object.entries(tracker.entries)) {
      if (val > 0) {
        const y = Number(dateKey.slice(0, 4));
        if (Number.isInteger(y) && y >= 1970 && y <= 2100) {
          yearSet.add(y);
        }
      }
    }
  }

  return Array.from(yearSet).sort((a, b) => b - a);
}
