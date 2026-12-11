import { Tracker } from '../types';
import { addDays, formatDateKey, getTodayKey, parseDateKey } from './dateGrid';

/**
 * Generates deterministic, realistic dummy reading data over the past 365 days
 * so first-time visitors immediately see an authentic activity heatmap.
 */
export function createSampleTrackers(): Tracker[] {
  const todayKey = getTodayKey();
  const today = parseDateKey(todayKey);
  const entries: Record<string, number> = {};

  // Deterministic pseudo-random generator for consistent realistic patterns
  let seed = 4219;
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let offset = 364; offset >= 0; offset--) {
    const date = addDays(today, -offset);
    const key = formatDateKey(date);
    const dayOfWeek = date.getDay(); // 0=Sun, 6=Sat

    // Higher consistency on weekdays & Sundays, occasional quiet weeks
    const wave = Math.sin(offset / 22) * 0.2;
    const baseProb = dayOfWeek === 6 ? 0.38 : 0.58;
    const chance = Math.max(0.15, Math.min(0.85, baseProb + wave));

    if (nextRand() < chance) {
      const r = nextRand();
      let pages: number;
      if (r < 0.35) {
        pages = Math.floor(6 + nextRand() * 10); // Level 1
      } else if (r < 0.72) {
        pages = Math.floor(17 + nextRand() * 14); // Level 2
      } else if (r < 0.92) {
        pages = Math.floor(32 + nextRand() * 14); // Level 3
      } else {
        pages = Math.floor(47 + nextRand() * 15); // Level 4
      }
      entries[key] = pages;
    }
  }

  // Ensure recent days have realistic activity including a small active streak
  entries[formatDateKey(addDays(today, -4))] = 18;
  entries[formatDateKey(addDays(today, -3))] = 26;
  entries[formatDateKey(addDays(today, -2))] = 42;
  entries[formatDateKey(addDays(today, -1))] = 31;
  entries[todayKey] = 24;

  return [
    {
      id: 'sample-pages-read',
      title: 'Pages Read',
      unit: 'pages',
      color: 'green',
      entries,
      createdAt: new Date().toISOString(),
    },
  ];
}
