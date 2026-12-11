import { ActivityBinding, Tracker } from '../../types';
import {
  loadLocalBindings,
  loadLocalSnapshot,
  loadLocalTrackers,
  saveLocalBindings,
  saveLocalSnapshot,
  saveLocalTrackers,
} from '../settingsStorage';
import {
  ConnectionTestResult,
  DbDataSnapshot,
  StorageProviderAdapter,
} from '../types';

export function createLocalProvider(): StorageProviderAdapter {
  return {
    id: 'local',

    isConfigured(): boolean {
      return true;
    },

    async testConnection(): Promise<ConnectionTestResult> {
      return {
        ok: true,
        message: 'Local browser storage (JSON) is active.',
      };
    },

    async loadAll(): Promise<DbDataSnapshot> {
      return loadLocalSnapshot();
    },

    async saveAll(snapshot: DbDataSnapshot): Promise<void> {
      saveLocalSnapshot(snapshot);
    },

    async upsertTracker(tracker: Tracker): Promise<void> {
      const current = loadLocalTrackers();
      const idx = current.findIndex((t) => t.id === tracker.id);
      const next =
        idx >= 0
          ? current.map((t) => (t.id === tracker.id ? tracker : t))
          : [tracker, ...current];
      saveLocalTrackers(next);
    },

    async deleteTracker(trackerId: string): Promise<void> {
      const current = loadLocalTrackers();
      saveLocalTrackers(current.filter((t) => t.id !== trackerId));
      const bindings = loadLocalBindings();
      saveLocalBindings(bindings.filter((b) => b.trackerId !== trackerId));
    },

    async upsertEntry(trackerId: string, dateKey: string, value: number): Promise<void> {
      const current = loadLocalTrackers();
      const next = current.map((t) => {
        if (t.id !== trackerId) return t;
        const entries = { ...t.entries };
        if (value <= 0 || !Number.isFinite(value)) {
          delete entries[dateKey];
        } else {
          entries[dateKey] = value;
        }
        return { ...t, entries };
      });
      saveLocalTrackers(next);
    },

    async upsertBinding(binding: ActivityBinding): Promise<void> {
      const current = loadLocalBindings();
      const idx = current.findIndex((b) => b.id === binding.id);
      const next =
        idx >= 0
          ? current.map((b) => (b.id === binding.id ? binding : b))
          : [binding, ...current];
      saveLocalBindings(next);
    },

    async deleteBinding(bindingId: string): Promise<void> {
      const current = loadLocalBindings();
      saveLocalBindings(current.filter((b) => b.id !== bindingId));
    },
  };
}
