import { ActivityBinding, AggregationMode, Tracker } from '../types';

export type DbProviderId = 'local' | 'supabase' | 'firebase' | 'rest';

export type FirebaseEngine = 'firestore' | 'rtdb';

export type ConnectionStatus =
  | 'local'
  | 'connected'
  | 'disconnected'
  | 'connecting'
  | 'error';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  realtime: boolean;
}

export interface FirebaseConfig {
  engine: FirebaseEngine;
  apiKey: string;
  authDomain: string;
  projectId: string;
  databaseURL: string;
  storageBucket: string;
  appId: string;
  collectionPrefix: string;
  realtime: boolean;
}

export interface RestConfig {
  baseUrl: string;
  authToken: string;
  authScheme: 'Bearer' | 'X-API-Key' | 'None';
  enablePolling: boolean;
  pollingIntervalSec: number;
}

export interface DbSettings {
  activeProvider: DbProviderId;
  supabase: SupabaseConfig;
  firebase: FirebaseConfig;
  rest: RestConfig;
}

export interface DbDataSnapshot {
  trackers: Tracker[];
  bindings: ActivityBinding[];
}

export interface ConnectionTestResult {
  ok: boolean;
  message: string;
}

export interface LogEventPayload {
  trackerId: string;
  bindingId?: string;
  dateKey: string;
  amount: number;
  aggregationMode: AggregationMode;
  sourceName?: string;
}

export interface StorageProviderAdapter {
  id: DbProviderId;
  isConfigured(): boolean;
  testConnection(): Promise<ConnectionTestResult>;
  loadAll(): Promise<DbDataSnapshot>;
  saveAll(snapshot: DbDataSnapshot): Promise<void>;
  upsertTracker(tracker: Tracker): Promise<void>;
  deleteTracker(trackerId: string): Promise<void>;
  upsertEntry(trackerId: string, dateKey: string, value: number): Promise<void>;
  upsertBinding(binding: ActivityBinding): Promise<void>;
  deleteBinding(bindingId: string): Promise<void>;
  logEvent?(payload: LogEventPayload): Promise<void>;
  subscribe?(
    onRemoteChange: (snapshot: DbDataSnapshot) => void,
    onStatus?: (status: ConnectionStatus, message?: string) => void
  ): () => void;
}

export const DEFAULT_DB_SETTINGS: DbSettings = {
  activeProvider: 'local',
  supabase: {
    url: '',
    anonKey: '',
    realtime: true,
  },
  firebase: {
    engine: 'firestore',
    apiKey: '',
    authDomain: '',
    projectId: '',
    databaseURL: '',
    storageBucket: '',
    appId: '',
    collectionPrefix: 'daygrid',
    realtime: true,
  },
  rest: {
    baseUrl: '',
    authToken: '',
    authScheme: 'Bearer',
    enablePolling: false,
    pollingIntervalSec: 30,
  },
};

/**
 * Strips any potential tokens, bearer strings, or embedded credentials from error messages
 * so secrets are never surfaced in UI alerts or console output.
 */
export function sanitizeErrorMessage(err: unknown, fallback = 'Connection failed.'): string {
  const raw = err instanceof Error ? err.message : typeof err === 'string' ? err : fallback;
  if (!raw) return fallback;
  return raw
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[REDACTED_TOKEN]')
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_KEY]')
    .replace(/(https?:\/\/)([^:@\s]+):([^@\s]+)@/gi, '$1[REDACTED]@')
    .slice(0, 220);
}
