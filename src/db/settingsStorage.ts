import { COLOR_THEMES } from '../constants/themes';
import { ActivityBinding, Tracker } from '../types';
import { createSampleTrackers } from '../utils/sampleData';
import { DbDataSnapshot, DbSettings, DEFAULT_DB_SETTINGS } from './types';

export const TRACKERS_STORAGE_KEY = 'daygrid_trackers_v1';
export const BINDINGS_STORAGE_KEY = 'daygrid_bindings_v1';
export const DB_SETTINGS_STORAGE_KEY = 'daygrid_db_settings_v1';
export const PENDING_SYNC_STORAGE_KEY = 'daygrid_pending_sync_v1';

export function isValidTracker(item: unknown): item is Tracker {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.unit === 'string' &&
    typeof candidate.color === 'string' &&
    candidate.color in COLOR_THEMES &&
    typeof candidate.entries === 'object' &&
    candidate.entries !== null
  );
}

export function isValidBinding(item: unknown): item is ActivityBinding {
  if (!item || typeof item !== 'object') return false;
  const c = item as Record<string, unknown>;
  return (
    typeof c.id === 'string' &&
    typeof c.trackerId === 'string' &&
    typeof c.sourceName === 'string' &&
    typeof c.aggregationMode === 'string' &&
    typeof c.enabled === 'boolean'
  );
}

export function loadLocalTrackers(): Tracker[] {
  try {
    const raw = localStorage.getItem(TRACKERS_STORAGE_KEY);
    if (raw === null) {
      const sample = createSampleTrackers();
      localStorage.setItem(TRACKERS_STORAGE_KEY, JSON.stringify(sample));
      return sample;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(isValidTracker);
    }
  } catch {
    // Fall back to sample data if storage is unreadable
  }
  return createSampleTrackers();
}

export function saveLocalTrackers(trackers: Tracker[]): void {
  try {
    localStorage.setItem(TRACKERS_STORAGE_KEY, JSON.stringify(trackers));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function loadLocalBindings(): ActivityBinding[] {
  try {
    const raw = localStorage.getItem(BINDINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(isValidBinding);
    }
  } catch {
    // Ignore corrupted bindings storage
  }
  return [];
}

export function saveLocalBindings(bindings: ActivityBinding[]): void {
  try {
    localStorage.setItem(BINDINGS_STORAGE_KEY, JSON.stringify(bindings));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function loadLocalSnapshot(): DbDataSnapshot {
  return {
    trackers: loadLocalTrackers(),
    bindings: loadLocalBindings(),
  };
}

export function saveLocalSnapshot(snapshot: DbDataSnapshot): void {
  saveLocalTrackers(snapshot.trackers);
  saveLocalBindings(snapshot.bindings);
}

export function loadDbSettings(): DbSettings {
  try {
    const raw = localStorage.getItem(DB_SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_DB_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<DbSettings>;
    return {
      activeProvider: parsed.activeProvider ?? 'local',
      supabase: {
        ...DEFAULT_DB_SETTINGS.supabase,
        ...(parsed.supabase ?? {}),
      },
      firebase: {
        ...DEFAULT_DB_SETTINGS.firebase,
        ...(parsed.firebase ?? {}),
      },
      rest: {
        ...DEFAULT_DB_SETTINGS.rest,
        ...(parsed.rest ?? {}),
      },
    };
  } catch {
    return DEFAULT_DB_SETTINGS;
  }
}

export function saveDbSettings(settings: DbSettings): void {
  try {
    localStorage.setItem(DB_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota errors cleanly
  }
}

export function getPendingSyncFlag(): boolean {
  try {
    return localStorage.getItem(PENDING_SYNC_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setPendingSyncFlag(pending: boolean): void {
  try {
    if (pending) {
      localStorage.setItem(PENDING_SYNC_STORAGE_KEY, 'true');
    } else {
      localStorage.removeItem(PENDING_SYNC_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}
