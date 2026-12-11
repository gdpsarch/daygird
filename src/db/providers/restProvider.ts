import { ActivityBinding, Tracker } from '../../types';
import { isValidBinding, isValidTracker } from '../settingsStorage';
import {
  ConnectionStatus,
  ConnectionTestResult,
  DbDataSnapshot,
  LogEventPayload,
  RestConfig,
  sanitizeErrorMessage,
  StorageProviderAdapter,
} from '../types';

function isValidHttpUrl(value: string): boolean {
  try {
    const u = new URL(value.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function createRestProvider(config: RestConfig): StorageProviderAdapter {
  const baseUrl = config.baseUrl.trim().replace(/\/+$/, '');
  const token = config.authToken.trim();

  const isConfigured = (): boolean => isValidHttpUrl(baseUrl);

  const buildHeaders = (withBody = false): Record<string, string> => {
    const headers: Record<string, string> = {};
    if (withBody) {
      headers['Content-Type'] = 'application/json';
    }
    if (token && config.authScheme === 'Bearer') {
      headers['Authorization'] = `Bearer ${token}`;
    } else if (token && config.authScheme === 'X-API-Key') {
      headers['X-API-Key'] = token;
    }
    return headers;
  };

  const request = async <T = unknown>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> => {
    if (!isConfigured()) {
      throw new Error('Enter a valid REST API base URL.');
    }
    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        ...buildHeaders(Boolean(options.body)),
        ...(options.headers as Record<string, string> | undefined),
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      throw new Error(`API returned HTTP ${res.status}.`);
    }
    if (res.status === 204) {
      return undefined as T;
    }
    const text = await res.text();
    if (!text) return undefined as T;
    return JSON.parse(text) as T;
  };

  const loadAll = async (): Promise<DbDataSnapshot> => {
    const data = await request<Partial<DbDataSnapshot>>('/state', { method: 'GET' });
    const trackers = Array.isArray(data?.trackers)
      ? data.trackers.filter(isValidTracker)
      : [];
    const bindings = Array.isArray(data?.bindings)
      ? data.bindings.filter(isValidBinding)
      : [];
    return { trackers, bindings };
  };

  return {
    id: 'rest',
    isConfigured,

    async testConnection(): Promise<ConnectionTestResult> {
      if (!isConfigured()) {
        return { ok: false, message: 'Enter a valid HTTP/HTTPS endpoint URL.' };
      }
      try {
        try {
          await request('/health', { method: 'GET' });
        } catch {
          // Fall back to GET /state if /health is not implemented
          await request('/state', { method: 'GET' });
        }
        return {
          ok: true,
          message: config.enablePolling
            ? `Connected to REST endpoint (polling every ${config.pollingIntervalSec}s).`
            : 'Connected to REST endpoint.',
        };
      } catch (err) {
        return {
          ok: false,
          message: sanitizeErrorMessage(err, 'Could not reach REST API endpoint.'),
        };
      }
    },

    loadAll,

    async saveAll(snapshot: DbDataSnapshot): Promise<void> {
      await request('/state', {
        method: 'PUT',
        body: JSON.stringify(snapshot),
      });
    },

    async upsertTracker(tracker: Tracker): Promise<void> {
      await request('/trackers', {
        method: 'POST',
        body: JSON.stringify(tracker),
      });
    },

    async deleteTracker(trackerId: string): Promise<void> {
      await request(`/trackers/${encodeURIComponent(trackerId)}`, {
        method: 'DELETE',
      });
    },

    async upsertEntry(trackerId: string, dateKey: string, value: number): Promise<void> {
      await request('/entries', {
        method: 'PUT',
        body: JSON.stringify({ trackerId, dateKey, value }),
      });
    },

    async upsertBinding(binding: ActivityBinding): Promise<void> {
      await request('/bindings', {
        method: 'POST',
        body: JSON.stringify(binding),
      });
    },

    async deleteBinding(bindingId: string): Promise<void> {
      await request(`/bindings/${encodeURIComponent(bindingId)}`, {
        method: 'DELETE',
      });
    },

    async logEvent(payload: LogEventPayload): Promise<void> {
      await request('/events', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },

    subscribe(
      onRemoteChange: (snapshot: DbDataSnapshot) => void,
      onStatus?: (status: ConnectionStatus, message?: string) => void
    ): () => void {
      if (!config.enablePolling || !isConfigured()) {
        return () => {};
      }
      const intervalMs = Math.max(5, config.pollingIntervalSec || 30) * 1000;
      const timer = window.setInterval(async () => {
        try {
          const snapshot = await loadAll();
          onRemoteChange(snapshot);
          onStatus?.('connected');
        } catch (err) {
          onStatus?.('error', sanitizeErrorMessage(err));
        }
      }, intervalMs);

      return () => window.clearInterval(timer);
    },
  };
}
