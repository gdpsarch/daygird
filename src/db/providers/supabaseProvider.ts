import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { COLOR_THEMES } from '../../constants/themes';
import {
  ActivityBinding,
  AggregationMode,
  BindingSourceType,
  ColorThemeId,
  Tracker,
} from '../../types';
import {
  ConnectionStatus,
  ConnectionTestResult,
  DbDataSnapshot,
  LogEventPayload,
  sanitizeErrorMessage,
  StorageProviderAdapter,
  SupabaseConfig,
} from '../types';

function isValidHttpUrl(value: string): boolean {
  try {
    const u = new URL(value.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function parseThresholds(raw: unknown): [number, number, number, number] | undefined {
  if (!Array.isArray(raw) || raw.length !== 4) return undefined;
  const nums = raw.map(Number);
  if (nums.every((n) => Number.isFinite(n) && n >= 0)) {
    return nums as [number, number, number, number];
  }
  return undefined;
}

export function createSupabaseProvider(config: SupabaseConfig): StorageProviderAdapter {
  const url = config.url.trim();
  const anonKey = config.anonKey.trim();

  const isConfigured = (): boolean => isValidHttpUrl(url) && anonKey.length > 10;

  const getClient = (): SupabaseClient => {
    if (!isConfigured()) {
      throw new Error('Supabase URL and anon/public key are required.');
    }
    return createClient(url, anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  };

  const loadAll = async (): Promise<DbDataSnapshot> => {
    const client = getClient();

    const [trackersRes, entriesRes, bindingsRes] = await Promise.all([
      client
        .from('daygrid_trackers')
        .select('id, title, unit, color, thresholds, created_at')
        .order('created_at', { ascending: false }),
      client
        .from('daygrid_entries')
        .select('tracker_id, entry_date, value'),
      client
        .from('daygrid_bindings')
        .select(
          'id, tracker_id, source_name, source_type, unit_label, aggregation_mode, enabled, color_thresholds, last_event_at, created_at'
        )
        .order('created_at', { ascending: false }),
    ]);

    if (trackersRes.error) {
      throw new Error(sanitizeErrorMessage(trackersRes.error.message, 'Failed to read trackers.'));
    }
    if (entriesRes.error) {
      throw new Error(sanitizeErrorMessage(entriesRes.error.message, 'Failed to read entries.'));
    }

    const entriesByTracker = new Map<string, Record<string, number>>();
    for (const row of entriesRes.data ?? []) {
      const trackerId = String(row.tracker_id);
      const dateKey = String(row.entry_date).slice(0, 10);
      const val = Number(row.value);
      if (!Number.isFinite(val) || val <= 0) continue;
      const map = entriesByTracker.get(trackerId) ?? {};
      map[dateKey] = val;
      entriesByTracker.set(trackerId, map);
    }

    const trackers: Tracker[] = (trackersRes.data ?? []).map((row) => {
      const colorCandidate = String(row.color ?? 'green');
      const color: ColorThemeId =
        colorCandidate in COLOR_THEMES ? (colorCandidate as ColorThemeId) : 'green';
      return {
        id: String(row.id),
        title: String(row.title),
        unit: String(row.unit ?? ''),
        color,
        entries: entriesByTracker.get(String(row.id)) ?? {},
        thresholds: parseThresholds(row.thresholds),
        createdAt: String(row.created_at ?? new Date().toISOString()),
      };
    });

    const bindings: ActivityBinding[] = (bindingsRes.data ?? []).map((row) => ({
      id: String(row.id),
      trackerId: String(row.tracker_id),
      sourceName: String(row.source_name),
      sourceType: (row.source_type as BindingSourceType) ?? 'api_requests',
      unitLabel: String(row.unit_label ?? ''),
      aggregationMode: (row.aggregation_mode as AggregationMode) ?? 'daily_sum',
      enabled: Boolean(row.enabled),
      colorThresholds: parseThresholds(row.color_thresholds),
      lastEventAt: row.last_event_at ? String(row.last_event_at) : undefined,
      createdAt: String(row.created_at ?? new Date().toISOString()),
    }));

    return { trackers, bindings };
  };

  return {
    id: 'supabase',
    isConfigured,

    async testConnection(): Promise<ConnectionTestResult> {
      if (!isConfigured()) {
        return {
          ok: false,
          message: 'Enter a valid Supabase Project URL and anon/public key.',
        };
      }
      try {
        const client = getClient();
        const { error } = await client
          .from('daygrid_trackers')
          .select('id')
          .limit(1);

        if (error) {
          const msg = sanitizeErrorMessage(error.message);
          if (msg.toLowerCase().includes('does not exist') || msg.includes('42P01')) {
            return {
              ok: false,
              message:
                'Connected to Supabase, but DayGrid tables were not found. Run the SQL script in the Setup Guide tab.',
            };
          }
          return { ok: false, message: msg };
        }
        return {
          ok: true,
          message: config.realtime
            ? 'Connected to Supabase PostgreSQL with Realtime enabled.'
            : 'Connected to Supabase PostgreSQL.',
        };
      } catch (err) {
        return {
          ok: false,
          message: sanitizeErrorMessage(err, 'Could not reach Supabase endpoint.'),
        };
      }
    },

    loadAll,

    async saveAll(snapshot: DbDataSnapshot): Promise<void> {
      const client = getClient();

      if (snapshot.trackers.length > 0) {
        const trackerRows = snapshot.trackers.map((t) => ({
          id: t.id,
          title: t.title,
          unit: t.unit,
          color: t.color,
          thresholds: t.thresholds ?? null,
          created_at: t.createdAt,
        }));
        const { error: tErr } = await client
          .from('daygrid_trackers')
          .upsert(trackerRows, { onConflict: 'id' });
        if (tErr) throw new Error(sanitizeErrorMessage(tErr.message));

        const entryRows: { tracker_id: string; entry_date: string; value: number }[] = [];
        for (const t of snapshot.trackers) {
          for (const [dateKey, val] of Object.entries(t.entries)) {
            if (val > 0) {
              entryRows.push({
                tracker_id: t.id,
                entry_date: dateKey,
                value: val,
              });
            }
          }
        }
        if (entryRows.length > 0) {
          const { error: eErr } = await client
            .from('daygrid_entries')
            .upsert(entryRows, { onConflict: 'tracker_id,entry_date' });
          if (eErr) throw new Error(sanitizeErrorMessage(eErr.message));
        }
      }

      if (snapshot.bindings.length > 0) {
        const bindingRows = snapshot.bindings.map((b) => ({
          id: b.id,
          tracker_id: b.trackerId,
          source_name: b.sourceName,
          source_type: b.sourceType,
          unit_label: b.unitLabel,
          aggregation_mode: b.aggregationMode,
          enabled: b.enabled,
          color_thresholds: b.colorThresholds ?? null,
          last_event_at: b.lastEventAt ?? null,
          created_at: b.createdAt,
        }));
        const { error: bErr } = await client
          .from('daygrid_bindings')
          .upsert(bindingRows, { onConflict: 'id' });
        if (bErr) throw new Error(sanitizeErrorMessage(bErr.message));
      }
    },

    async upsertTracker(tracker: Tracker): Promise<void> {
      const client = getClient();
      const { error } = await client.from('daygrid_trackers').upsert(
        {
          id: tracker.id,
          title: tracker.title,
          unit: tracker.unit,
          color: tracker.color,
          thresholds: tracker.thresholds ?? null,
          created_at: tracker.createdAt,
        },
        { onConflict: 'id' }
      );
      if (error) throw new Error(sanitizeErrorMessage(error.message));
    },

    async deleteTracker(trackerId: string): Promise<void> {
      const client = getClient();
      const { error } = await client.from('daygrid_trackers').delete().eq('id', trackerId);
      if (error) throw new Error(sanitizeErrorMessage(error.message));
    },

    async upsertEntry(trackerId: string, dateKey: string, value: number): Promise<void> {
      const client = getClient();
      if (value <= 0 || !Number.isFinite(value)) {
        const { error } = await client
          .from('daygrid_entries')
          .delete()
          .eq('tracker_id', trackerId)
          .eq('entry_date', dateKey);
        if (error) throw new Error(sanitizeErrorMessage(error.message));
      } else {
        const { error } = await client.from('daygrid_entries').upsert(
          {
            tracker_id: trackerId,
            entry_date: dateKey,
            value,
          },
          { onConflict: 'tracker_id,entry_date' }
        );
        if (error) throw new Error(sanitizeErrorMessage(error.message));
      }
    },

    async upsertBinding(binding: ActivityBinding): Promise<void> {
      const client = getClient();
      const { error } = await client.from('daygrid_bindings').upsert(
        {
          id: binding.id,
          tracker_id: binding.trackerId,
          source_name: binding.sourceName,
          source_type: binding.sourceType,
          unit_label: binding.unitLabel,
          aggregation_mode: binding.aggregationMode,
          enabled: binding.enabled,
          color_thresholds: binding.colorThresholds ?? null,
          last_event_at: binding.lastEventAt ?? null,
          created_at: binding.createdAt,
        },
        { onConflict: 'id' }
      );
      if (error) throw new Error(sanitizeErrorMessage(error.message));
    },

    async deleteBinding(bindingId: string): Promise<void> {
      const client = getClient();
      const { error } = await client.from('daygrid_bindings').delete().eq('id', bindingId);
      if (error) throw new Error(sanitizeErrorMessage(error.message));
    },

    async logEvent(payload: LogEventPayload): Promise<void> {
      const client = getClient();
      // Record audit entry in daygrid_api_logs (best-effort if table exists)
      await client.from('daygrid_api_logs').insert({
        tracker_id: payload.trackerId,
        binding_id: payload.bindingId ?? null,
        event_date: payload.dateKey,
        amount: payload.amount,
        metadata: {
          aggregationMode: payload.aggregationMode,
          sourceName: payload.sourceName ?? 'manual-test',
        },
      });
    },

    subscribe(
      onRemoteChange: (snapshot: DbDataSnapshot) => void,
      onStatus?: (status: ConnectionStatus, message?: string) => void
    ): () => void {
      if (!config.realtime || !isConfigured()) {
        return () => {};
      }
      const client = getClient();
      let reloadTimer: number | null = null;

      const scheduleReload = () => {
        if (reloadTimer !== null) {
          window.clearTimeout(reloadTimer);
        }
        reloadTimer = window.setTimeout(async () => {
          try {
            const snapshot = await loadAll();
            onRemoteChange(snapshot);
            onStatus?.('connected');
          } catch (err) {
            onStatus?.('error', sanitizeErrorMessage(err));
          }
        }, 220);
      };

      const channel = client
        .channel(`daygrid-realtime-${Date.now()}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'daygrid_trackers' },
          scheduleReload
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'daygrid_entries' },
          scheduleReload
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'daygrid_bindings' },
          scheduleReload
        )
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            onStatus?.('connected');
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            onStatus?.('error', 'Realtime subscription interrupted.');
          }
        });

      return () => {
        if (reloadTimer !== null) {
          window.clearTimeout(reloadTimer);
        }
        void client.removeChannel(channel);
      };
    },
  };
}
