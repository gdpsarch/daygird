import { deleteApp, FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  getFirestore,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import {
  get,
  getDatabase,
  onValue,
  push,
  ref,
  remove,
  set,
  update,
} from 'firebase/database';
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
  FirebaseConfig,
  LogEventPayload,
  sanitizeErrorMessage,
  StorageProviderAdapter,
} from '../types';

function sanitizePrefix(prefix: string): string {
  const clean = prefix.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return clean || 'daygrid';
}

function normalizeTracker(id: string, raw: Record<string, unknown>): Tracker {
  const colorStr = String(raw.color ?? 'green');
  const color: ColorThemeId = colorStr in COLOR_THEMES ? (colorStr as ColorThemeId) : 'green';
  const rawEntries = (raw.entries ?? {}) as Record<string, unknown>;
  const entries: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawEntries)) {
    const num = Number(v);
    if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(num) && num > 0) {
      entries[k] = num;
    }
  }
  const thresholds =
    Array.isArray(raw.thresholds) && raw.thresholds.length === 4
      ? (raw.thresholds.map(Number) as [number, number, number, number])
      : undefined;

  return {
    id,
    title: String(raw.title ?? 'Untitled'),
    unit: String(raw.unit ?? ''),
    color,
    entries,
    thresholds,
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
  };
}

function normalizeBinding(id: string, raw: Record<string, unknown>): ActivityBinding {
  const thresholds =
    Array.isArray(raw.colorThresholds) && raw.colorThresholds.length === 4
      ? (raw.colorThresholds.map(Number) as [number, number, number, number])
      : undefined;
  return {
    id,
    trackerId: String(raw.trackerId ?? ''),
    sourceName: String(raw.sourceName ?? 'Source'),
    sourceType: (raw.sourceType as BindingSourceType) ?? 'api_requests',
    unitLabel: String(raw.unitLabel ?? ''),
    aggregationMode: (raw.aggregationMode as AggregationMode) ?? 'daily_sum',
    enabled: Boolean(raw.enabled),
    colorThresholds: thresholds,
    lastEventAt: raw.lastEventAt ? String(raw.lastEventAt) : undefined,
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
  };
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function createFirebaseProvider(config: FirebaseConfig): StorageProviderAdapter {
  const prefix = sanitizePrefix(config.collectionPrefix);
  const trackersCollection = `${prefix}_trackers`;
  const bindingsCollection = `${prefix}_bindings`;
  const logsCollection = `${prefix}_api_logs`;

  const isConfigured = (): boolean => {
    const hasCore = Boolean(config.apiKey.trim() && config.projectId.trim());
    if (config.engine === 'rtdb') {
      return hasCore && Boolean(config.databaseURL.trim());
    }
    return hasCore;
  };

  const getFirebaseApp = (): FirebaseApp => {
    if (!isConfigured()) {
      throw new Error('Firebase API key and Project ID are required.');
    }
    const appName = `daygrid-${config.engine}-${config.projectId.trim()}`;
    const existing = getApps().find((a) => a.name === appName);
    if (existing) {
      return existing;
    }
    return initializeApp(
      {
        apiKey: config.apiKey.trim(),
        authDomain: config.authDomain.trim() || `${config.projectId.trim()}.firebaseapp.com`,
        projectId: config.projectId.trim(),
        databaseURL: config.databaseURL.trim() || undefined,
        storageBucket: config.storageBucket.trim() || undefined,
        appId: config.appId.trim() || undefined,
      },
      appName
    );
  };

  const resetCachedApp = async () => {
    const appName = `daygrid-${config.engine}-${config.projectId.trim()}`;
    const existing = getApps().find((a) => a.name === appName);
    if (existing) {
      await deleteApp(existing);
    }
  };

  const loadAll = async (): Promise<DbDataSnapshot> => {
    const app = getFirebaseApp();

    if (config.engine === 'rtdb') {
      const db = getDatabase(app);
      const [tSnap, bSnap] = await Promise.all([
        get(ref(db, `${prefix}/trackers`)),
        get(ref(db, `${prefix}/bindings`)),
      ]);
      const tVal = (tSnap.val() ?? {}) as Record<string, Record<string, unknown>>;
      const bVal = (bSnap.val() ?? {}) as Record<string, Record<string, unknown>>;

      const trackers = Object.entries(tVal)
        .map(([id, data]) => normalizeTracker(id, data))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const bindings = Object.entries(bVal)
        .map(([id, data]) => normalizeBinding(id, data))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      return { trackers, bindings };
    }

    const db = getFirestore(app);
    const [tSnap, bSnap] = await Promise.all([
      getDocs(collection(db, trackersCollection)),
      getDocs(collection(db, bindingsCollection)),
    ]);

    const trackers = tSnap.docs
      .map((d) => normalizeTracker(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const bindings = bSnap.docs
      .map((d) => normalizeBinding(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { trackers, bindings };
  };

  return {
    id: 'firebase',
    isConfigured,

    async testConnection(): Promise<ConnectionTestResult> {
      if (!isConfigured()) {
        return {
          ok: false,
          message:
            config.engine === 'rtdb'
              ? 'Enter Firebase API Key, Project ID, and Database URL.'
              : 'Enter Firebase API Key and Project ID.',
        };
      }
      try {
        await resetCachedApp();
        await Promise.race([
          loadAll(),
          new Promise<never>((_, reject) =>
            window.setTimeout(() => reject(new Error('Firebase connection timed out.')), 7000)
          ),
        ]);
        const modeLabel =
          config.engine === 'rtdb' ? 'Realtime Database' : 'Cloud Firestore';
        return {
          ok: true,
          message: config.realtime
            ? `Connected to Firebase ${modeLabel} with Realtime listeners active.`
            : `Connected to Firebase ${modeLabel}.`,
        };
      } catch (err) {
        return {
          ok: false,
          message: sanitizeErrorMessage(err, 'Could not connect to Firebase project.'),
        };
      }
    },

    loadAll,

    async saveAll(snapshot: DbDataSnapshot): Promise<void> {
      const app = getFirebaseApp();
      if (config.engine === 'rtdb') {
        const db = getDatabase(app);
        const trackerMap: Record<string, unknown> = {};
        for (const t of snapshot.trackers) {
          trackerMap[t.id] = stripUndefined({ ...t });
        }
        const bindingMap: Record<string, unknown> = {};
        for (const b of snapshot.bindings) {
          bindingMap[b.id] = stripUndefined({ ...b });
        }
        await set(ref(db, prefix), {
          trackers: trackerMap,
          bindings: bindingMap,
        });
        return;
      }

      const db = getFirestore(app);
      await Promise.all([
        ...snapshot.trackers.map((t) =>
          setDoc(doc(db, trackersCollection, t.id), stripUndefined({ ...t }))
        ),
        ...snapshot.bindings.map((b) =>
          setDoc(doc(db, bindingsCollection, b.id), stripUndefined({ ...b }))
        ),
      ]);
    },

    async upsertTracker(tracker: Tracker): Promise<void> {
      const app = getFirebaseApp();
      if (config.engine === 'rtdb') {
        const db = getDatabase(app);
        await set(ref(db, `${prefix}/trackers/${tracker.id}`), stripUndefined({ ...tracker }));
        return;
      }
      const db = getFirestore(app);
      await setDoc(doc(db, trackersCollection, tracker.id), stripUndefined({ ...tracker }));
    },

    async deleteTracker(trackerId: string): Promise<void> {
      const app = getFirebaseApp();
      if (config.engine === 'rtdb') {
        const db = getDatabase(app);
        await remove(ref(db, `${prefix}/trackers/${trackerId}`));
        return;
      }
      const db = getFirestore(app);
      await deleteDoc(doc(db, trackersCollection, trackerId));
    },

    async upsertEntry(trackerId: string, dateKey: string, value: number): Promise<void> {
      const app = getFirebaseApp();
      if (config.engine === 'rtdb') {
        const db = getDatabase(app);
        const entryRef = ref(db, `${prefix}/trackers/${trackerId}/entries/${dateKey}`);
        if (value <= 0 || !Number.isFinite(value)) {
          await remove(entryRef);
        } else {
          await set(entryRef, value);
        }
        return;
      }
      const db = getFirestore(app);
      const trackerRef = doc(db, trackersCollection, trackerId);
      // Read-modify-write entries map safely
      const snap = await getDocs(collection(db, trackersCollection));
      const found = snap.docs.find((d) => d.id === trackerId);
      if (found) {
        const current = normalizeTracker(found.id, found.data() as Record<string, unknown>);
        const nextEntries = { ...current.entries };
        if (value <= 0 || !Number.isFinite(value)) {
          delete nextEntries[dateKey];
        } else {
          nextEntries[dateKey] = value;
        }
        await setDoc(trackerRef, stripUndefined({ ...current, entries: nextEntries }));
      }
    },

    async upsertBinding(binding: ActivityBinding): Promise<void> {
      const app = getFirebaseApp();
      if (config.engine === 'rtdb') {
        const db = getDatabase(app);
        await set(ref(db, `${prefix}/bindings/${binding.id}`), stripUndefined({ ...binding }));
        return;
      }
      const db = getFirestore(app);
      await setDoc(doc(db, bindingsCollection, binding.id), stripUndefined({ ...binding }));
    },

    async deleteBinding(bindingId: string): Promise<void> {
      const app = getFirebaseApp();
      if (config.engine === 'rtdb') {
        const db = getDatabase(app);
        await remove(ref(db, `${prefix}/bindings/${bindingId}`));
        return;
      }
      const db = getFirestore(app);
      await deleteDoc(doc(db, bindingsCollection, bindingId));
    },

    async logEvent(payload: LogEventPayload): Promise<void> {
      const app = getFirebaseApp();
      const eventRecord = {
        trackerId: payload.trackerId,
        bindingId: payload.bindingId ?? null,
        eventDate: payload.dateKey,
        amount: payload.amount,
        aggregationMode: payload.aggregationMode,
        sourceName: payload.sourceName ?? 'manual-test',
        createdAt: new Date().toISOString(),
      };
      if (config.engine === 'rtdb') {
        const db = getDatabase(app);
        await push(ref(db, `${prefix}/api_logs`), eventRecord);
        if (payload.bindingId) {
          await update(ref(db, `${prefix}/bindings/${payload.bindingId}`), {
            lastEventAt: eventRecord.createdAt,
          });
        }
        return;
      }
      const db = getFirestore(app);
      await addDoc(collection(db, logsCollection), eventRecord);
    },

    subscribe(
      onRemoteChange: (snapshot: DbDataSnapshot) => void,
      onStatus?: (status: ConnectionStatus, message?: string) => void
    ): () => void {
      if (!config.realtime || !isConfigured()) {
        return () => {};
      }
      const app = getFirebaseApp();

      if (config.engine === 'rtdb') {
        const db = getDatabase(app);
        const rootRef = ref(db, prefix);
        const unsubscribe = onValue(
          rootRef,
          (snap) => {
            const val = (snap.val() ?? {}) as {
              trackers?: Record<string, Record<string, unknown>>;
              bindings?: Record<string, Record<string, unknown>>;
            };
            const trackers = Object.entries(val.trackers ?? {})
              .map(([id, data]) => normalizeTracker(id, data))
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            const bindings = Object.entries(val.bindings ?? {})
              .map(([id, data]) => normalizeBinding(id, data))
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            onRemoteChange({ trackers, bindings });
            onStatus?.('connected');
          },
          (err) => {
            onStatus?.('error', sanitizeErrorMessage(err));
          }
        );
        return unsubscribe;
      }

      const db = getFirestore(app);
      let latestTrackers: Tracker[] = [];
      let latestBindings: ActivityBinding[] = [];
      let readyTrackers = false;
      let readyBindings = false;

      const emitIfReady = () => {
        if (readyTrackers && readyBindings) {
          onRemoteChange({ trackers: latestTrackers, bindings: latestBindings });
          onStatus?.('connected');
        }
      };

      const unsubTrackers = onSnapshot(
        collection(db, trackersCollection),
        (snap) => {
          latestTrackers = snap.docs
            .map((d) => normalizeTracker(d.id, d.data() as Record<string, unknown>))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          readyTrackers = true;
          emitIfReady();
        },
        (err) => onStatus?.('error', sanitizeErrorMessage(err))
      );

      const unsubBindings = onSnapshot(
        collection(db, bindingsCollection),
        (snap) => {
          latestBindings = snap.docs
            .map((d) => normalizeBinding(d.id, d.data() as Record<string, unknown>))
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          readyBindings = true;
          emitIfReady();
        },
        (err) => onStatus?.('error', sanitizeErrorMessage(err))
      );

      return () => {
        unsubTrackers();
        unsubBindings();
      };
    },
  };
}
