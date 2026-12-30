import type {
  Activity,
  AppSettings,
  BackupPayload,
  DailyEntry,
  MonthlySummary,
  StorageBackend,
  WeeklySummary,
} from '../types/cbe';
import {
  computeMonthlySummaries,
  computeWeeklySummaries,
} from './calculations.ts';
import {
  createDefaultActivities,
  createDefaultSettings,
  DEFAULT_ACTIVITIES_VERSION,
} from './defaults.ts';

const DB_NAME = 'rishi_cbe_db';
const DB_VERSION = 1;
export const SCHEMA_VERSION = 1;

const STORES = {
  activities: 'activities',
  entries: 'entries',
  settings: 'settings',
  weeklySummaries: 'weeklySummaries',
  monthlySummaries: 'monthlySummaries',
  meta: 'meta',
} as const;

export const LS_PREFIX = 'rishi_cbe_ls_v1_';
const SYNC_CHANNEL_NAME = 'rishi_cbe_sync';

let dbPromise: Promise<IDBDatabase> | null = null;
let activeBackend: StorageBackend = 'indexeddb';
let syncChannel: BroadcastChannel | null = null;

export function getActiveStorageBackend(): StorageBackend {
  return activeBackend;
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

// ---------- Cross-tab BroadcastChannel ----------
function getSyncChannel(): BroadcastChannel | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!syncChannel) {
    try {
      syncChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    } catch {
      return null;
    }
  }
  return syncChannel;
}

export function broadcastSync(reason: string): void {
  try {
    getSyncChannel()?.postMessage({ reason, ts: Date.now() });
  } catch {
    // ignore channel errors
  }
}

export function subscribeToSync(handler: (reason: string) => void): () => void {
  const ch = getSyncChannel();
  if (!ch) return () => {};
  const listener = (event: MessageEvent) => {
    const reason =
      event?.data && typeof event.data.reason === 'string'
        ? event.data.reason
        : 'update';
    handler(reason);
  };
  ch.addEventListener('message', listener);
  return () => ch.removeEventListener('message', listener);
}

function isIndexedDBAvailable(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    if (!isIndexedDBAvailable()) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }

    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Failed to open DB'));
      return;
    }

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.activities)) {
        db.createObjectStore(STORES.activities, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.entries)) {
        const entryStore = db.createObjectStore(STORES.entries, {
          keyPath: 'date',
        });
        entryStore.createIndex('by_score', 'score', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.settings)) {
        db.createObjectStore(STORES.settings, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.weeklySummaries)) {
        db.createObjectStore(STORES.weeklySummaries, { keyPath: 'weekStart' });
      }
      if (!db.objectStoreNames.contains(STORES.monthlySummaries)) {
        db.createObjectStore(STORES.monthlySummaries, { keyPath: 'monthKey' });
      }
      if (!db.objectStoreNames.contains(STORES.meta)) {
        db.createObjectStore(STORES.meta, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      reject(request.error ?? new Error('Failed to open DB'));
    };

    request.onblocked = () => {
      reject(new Error('IndexedDB open blocked by another tab'));
    };
  }).catch((err) => {
    // Reset cached promise so future operations can retry cleanly
    dbPromise = null;
    throw err;
  });

  return dbPromise;
}

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IDB request failed'));
  });
}

function txComplete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IDB transaction aborted'));
  });
}

// ---------- localStorage fallback helpers ----------
export interface MirrorStatus {
  ok: boolean;
  quotaExceeded: boolean;
}

function lsRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function lsWrite<T>(key: string, value: T): MirrorStatus {
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
    return { ok: true, quotaExceeded: false };
  } catch (err) {
    return { ok: false, quotaExceeded: isQuotaExceededError(err) };
  }
}

function syncMirror(
  activities: Activity[],
  entries: DailyEntry[],
  settings: AppSettings,
  weeklySummaries: WeeklySummary[],
  monthlySummaries: MonthlySummary[],
  lastUpdated: string = new Date().toISOString()
): MirrorStatus {
  const results = [
    lsWrite('activities', activities),
    lsWrite('entries', entries),
    lsWrite('settings', settings),
    lsWrite('weeklySummaries', weeklySummaries),
    lsWrite('monthlySummaries', monthlySummaries),
    lsWrite('lastUpdated', lastUpdated),
  ];
  const quotaExceeded = results.some((r) => r.quotaExceeded);
  const ok = results.every((r) => r.ok);
  return { ok, quotaExceeded };
}

function summariesMatch(
  storedWeekly: WeeklySummary[],
  computedWeekly: WeeklySummary[],
  storedMonthly: MonthlySummary[],
  computedMonthly: MonthlySummary[]
): boolean {
  if (storedWeekly.length !== computedWeekly.length) return false;
  if (storedMonthly.length !== computedMonthly.length) return false;

  const wMap = new Map(storedWeekly.map((w) => [w.weekStart, w]));
  for (const w of computedWeekly) {
    const s = wMap.get(w.weekStart);
    if (!s || s.totalScore !== w.totalScore || s.daysLogged !== w.daysLogged) {
      return false;
    }
  }

  const mMap = new Map(storedMonthly.map((m) => [m.monthKey, m]));
  for (const m of computedMonthly) {
    const s = mMap.get(m.monthKey);
    if (!s || s.totalScore !== m.totalScore || s.daysLogged !== m.daysLogged) {
      return false;
    }
  }

  return true;
}

// ---------- Public Repository API ----------
export interface LoadedDatabaseState {
  activities: Activity[];
  entries: DailyEntry[];
  settings: AppSettings;
  weeklySummaries: WeeklySummary[];
  monthlySummaries: MonthlySummary[];
  backend: StorageBackend;
  lastUpdated: string;
  restoredFromMirror?: boolean;
}

export async function initializeDatabase(): Promise<LoadedDatabaseState> {
  try {
    const db = await openDB();
    activeBackend = 'indexeddb';

    const tx = db.transaction(
      [
        STORES.activities,
        STORES.entries,
        STORES.settings,
        STORES.weeklySummaries,
        STORES.monthlySummaries,
        STORES.meta,
      ],
      'readonly'
    );

    const [
      activities,
      entries,
      settingsRecord,
      weeklySummaries,
      monthlySummaries,
      metaRecord,
    ] = await Promise.all([
      requestToPromise<Activity[]>(tx.objectStore(STORES.activities).getAll()),
      requestToPromise<DailyEntry[]>(tx.objectStore(STORES.entries).getAll()),
      requestToPromise<AppSettings | undefined>(
        tx.objectStore(STORES.settings).get('app_settings')
      ),
      requestToPromise<WeeklySummary[]>(
        tx.objectStore(STORES.weeklySummaries).getAll()
      ),
      requestToPromise<MonthlySummary[]>(
        tx.objectStore(STORES.monthlySummaries).getAll()
      ),
      requestToPromise<{ key: string; value: string } | undefined>(
        tx.objectStore(STORES.meta).get('lastUpdated')
      ),
    ]);

    await txComplete(tx);

    let finalActivities = activities;
    let finalEntries = entries;
    let finalSettings = settingsRecord ?? createDefaultSettings();
    let needsSeed = false;
    let restoredFromMirror = false;

    if (!activities || activities.length === 0) {
      const mirroredActivities = lsRead<Activity[]>('activities', []);
      if (mirroredActivities.length > 0) {
        finalActivities = mirroredActivities;
        restoredFromMirror = true;
      } else {
        finalActivities = createDefaultActivities();
      }
      needsSeed = true;
    }

    // CRITICAL FIX: restore mirrored entries if IndexedDB entries store is empty
    if (!entries || entries.length === 0) {
      const mirroredEntries = lsRead<DailyEntry[]>('entries', []);
      if (mirroredEntries.length > 0) {
        finalEntries = mirroredEntries;
        restoredFromMirror = true;
        needsSeed = true;
      }
    }

    if (!settingsRecord) {
      const mirroredSettings = lsRead<AppSettings | null>('settings', null);
      if (mirroredSettings) {
        finalSettings = { ...createDefaultSettings(), ...mirroredSettings, id: 'app_settings' };
        restoredFromMirror = true;
      } else {
        finalSettings = createDefaultSettings();
      }
      needsSeed = true;
    }

    let sortedActivities = [...finalActivities].sort(
      (a, b) => a.sortOrder - b.sortOrder
    );

    // One-time upgrade from legacy 11 long-label defaults -> 14 short labels
    // Leaves all historical DailyEntry snapshots and custom user activities untouched!
    const storedActVersion = Number(lsRead<string>('activitiesVersion', '1'));
    const hasLegacyDefaults = sortedActivities.some(
      (a) =>
        a.isDefault &&
        (a.name === '30-minute focused study/coding block' ||
          a.name === 'Followed my first-30-minutes-no-phone rule' ||
          a.name === '30+ minutes of doomscrolling during study time')
    );
    if (storedActVersion < DEFAULT_ACTIVITIES_VERSION && hasLegacyDefaults) {
      const customOnes = sortedActivities.filter((a) => !a.isDefault);
      const freshDefaults = createDefaultActivities();
      sortedActivities = [
        ...freshDefaults,
        ...customOnes.map((c, idx) => ({
          ...c,
          sortOrder: freshDefaults.length + idx + 1,
        })),
      ];
      lsWrite('activitiesVersion', String(DEFAULT_ACTIVITIES_VERSION));
      needsSeed = true;
    }
    const sortedEntries = [...finalEntries].sort((a, b) =>
      b.date.localeCompare(a.date)
    );

    const computedWeekly = computeWeeklySummaries(sortedEntries);
    const computedMonthly = computeMonthlySummaries(sortedEntries);
    const summariesStale = !summariesMatch(
      weeklySummaries,
      computedWeekly,
      monthlySummaries,
      computedMonthly
    );

    const lastUpdated =
      metaRecord?.value ?? lsRead<string>('lastUpdated', new Date().toISOString());

    if (needsSeed || summariesStale) {
      await writeSeedAndReconcile(
        db,
        sortedActivities,
        sortedEntries,
        finalSettings,
        computedWeekly,
        computedMonthly,
        lastUpdated,
        needsSeed
      );
      syncMirror(
        sortedActivities,
        sortedEntries,
        finalSettings,
        computedWeekly,
        computedMonthly,
        lastUpdated
      );
    }

    return {
      activities: sortedActivities,
      entries: sortedEntries,
      settings: finalSettings,
      weeklySummaries: computedWeekly,
      monthlySummaries: computedMonthly,
      backend: 'indexeddb',
      lastUpdated,
      restoredFromMirror,
    };
  } catch {
    // Graceful localStorage fallback
    activeBackend = 'localstorage';
    const activities = lsRead<Activity[]>(
      'activities',
      createDefaultActivities()
    ).sort((a, b) => a.sortOrder - b.sortOrder);
    const entries = lsRead<DailyEntry[]>('entries', []).sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    const settings = {
      ...createDefaultSettings(),
      ...lsRead<Partial<AppSettings>>('settings', {}),
      id: 'app_settings' as const,
    };
    const weeklySummaries = computeWeeklySummaries(entries);
    const monthlySummaries = computeMonthlySummaries(entries);
    const lastUpdated = lsRead<string>('lastUpdated', new Date().toISOString());

    syncMirror(
      activities,
      entries,
      settings,
      weeklySummaries,
      monthlySummaries,
      lastUpdated
    );

    return {
      activities,
      entries,
      settings,
      weeklySummaries,
      monthlySummaries,
      backend: 'localstorage',
      lastUpdated,
    };
  }
}

export async function readAllFromDB(): Promise<LoadedDatabaseState> {
  if (activeBackend !== 'indexeddb') {
    const activities = lsRead<Activity[]>(
      'activities',
      createDefaultActivities()
    ).sort((a, b) => a.sortOrder - b.sortOrder);
    const entries = lsRead<DailyEntry[]>('entries', []).sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    const settings = {
      ...createDefaultSettings(),
      ...lsRead<Partial<AppSettings>>('settings', {}),
      id: 'app_settings' as const,
    };
    const weeklySummaries = computeWeeklySummaries(entries);
    const monthlySummaries = computeMonthlySummaries(entries);
    const lastUpdated = lsRead<string>('lastUpdated', new Date().toISOString());
    return {
      activities,
      entries,
      settings,
      weeklySummaries,
      monthlySummaries,
      backend: 'localstorage',
      lastUpdated,
    };
  }

  const db = await openDB();
  const tx = db.transaction(
    [STORES.activities, STORES.entries, STORES.settings, STORES.meta],
    'readonly'
  );
  const [activities, entries, settingsRecord, metaRecord] = await Promise.all([
    requestToPromise<Activity[]>(tx.objectStore(STORES.activities).getAll()),
    requestToPromise<DailyEntry[]>(tx.objectStore(STORES.entries).getAll()),
    requestToPromise<AppSettings | undefined>(
      tx.objectStore(STORES.settings).get('app_settings')
    ),
    requestToPromise<{ key: string; value: string } | undefined>(
      tx.objectStore(STORES.meta).get('lastUpdated')
    ),
  ]);
  await txComplete(tx);

  const sortedActivities = [...activities].sort(
    (a, b) => a.sortOrder - b.sortOrder
  );
  const sortedEntries = [...entries].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
  return {
    activities:
      sortedActivities.length > 0 ? sortedActivities : createDefaultActivities(),
    entries: sortedEntries,
    settings: settingsRecord ?? createDefaultSettings(),
    weeklySummaries: computeWeeklySummaries(sortedEntries),
    monthlySummaries: computeMonthlySummaries(sortedEntries),
    backend: 'indexeddb',
    lastUpdated: metaRecord?.value ?? new Date().toISOString(),
  };
}

async function writeSeedAndReconcile(
  db: IDBDatabase,
  activities: Activity[],
  entries: DailyEntry[],
  settings: AppSettings,
  weeklySummaries: WeeklySummary[],
  monthlySummaries: MonthlySummary[],
  lastUpdated: string,
  writeSeed: boolean
): Promise<void> {
  const tx = db.transaction(
    [
      STORES.activities,
      STORES.entries,
      STORES.settings,
      STORES.weeklySummaries,
      STORES.monthlySummaries,
      STORES.meta,
    ],
    'readwrite'
  );

  if (writeSeed) {
    const actStore = tx.objectStore(STORES.activities);
    actStore.clear();
    for (const act of activities) actStore.put(act);

    const entryStore = tx.objectStore(STORES.entries);
    for (const e of entries) entryStore.put(e);

    tx.objectStore(STORES.settings).put(settings);
    tx.objectStore(STORES.meta).put({
      key: 'schemaVersion',
      value: String(SCHEMA_VERSION),
    });
  }

  const wStore = tx.objectStore(STORES.weeklySummaries);
  const mStore = tx.objectStore(STORES.monthlySummaries);
  wStore.clear();
  mStore.clear();
  for (const w of weeklySummaries) wStore.put(w);
  for (const m of monthlySummaries) mStore.put(m);
  tx.objectStore(STORES.meta).put({ key: 'lastUpdated', value: lastUpdated });

  await txComplete(tx);
}

export interface EntryMutationResult {
  entries: DailyEntry[];
  weeklySummaries: WeeklySummary[];
  monthlySummaries: MonthlySummary[];
  lastUpdated: string;
  mirror: MirrorStatus;
}

/**
 * Atomically puts an entry, reads the authoritative entries store,
 * and updates weeklySummaries, monthlySummaries, and meta in ONE transaction.
 */
export async function persistEntry(
  entry: DailyEntry,
  allEntriesFallback: DailyEntry[],
  activities: Activity[],
  settings: AppSettings
): Promise<EntryMutationResult> {
  const lastUpdated = new Date().toISOString();
  let finalEntries = [...allEntriesFallback].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
  let weeklySummaries: WeeklySummary[];
  let monthlySummaries: MonthlySummary[];

  if (activeBackend === 'indexeddb') {
    const db = await openDB();
    const tx = db.transaction(
      [
        STORES.entries,
        STORES.weeklySummaries,
        STORES.monthlySummaries,
        STORES.meta,
      ],
      'readwrite'
    );
    const eStore = tx.objectStore(STORES.entries);
    const wStore = tx.objectStore(STORES.weeklySummaries);
    const mStore = tx.objectStore(STORES.monthlySummaries);
    const metaStore = tx.objectStore(STORES.meta);

    eStore.put(entry);
    const persistedEntries = await requestToPromise<DailyEntry[]>(eStore.getAll());
    finalEntries = [...persistedEntries].sort((a, b) =>
      b.date.localeCompare(a.date)
    );

    weeklySummaries = computeWeeklySummaries(finalEntries);
    monthlySummaries = computeMonthlySummaries(finalEntries);

    wStore.clear();
    mStore.clear();
    for (const w of weeklySummaries) wStore.put(w);
    for (const m of monthlySummaries) mStore.put(m);
    metaStore.put({ key: 'lastUpdated', value: lastUpdated });

    await txComplete(tx);
  } else {
    weeklySummaries = computeWeeklySummaries(finalEntries);
    monthlySummaries = computeMonthlySummaries(finalEntries);
  }

  const mirror = syncMirror(
    activities,
    finalEntries,
    settings,
    weeklySummaries,
    monthlySummaries,
    lastUpdated
  );
  broadcastSync('entry');
  return { entries: finalEntries, weeklySummaries, monthlySummaries, lastUpdated, mirror };
}

/**
 * Atomically deletes an entry and rebuilds summaries + meta in ONE transaction.
 */
export async function removeEntry(
  date: string,
  allEntriesFallback: DailyEntry[],
  activities: Activity[],
  settings: AppSettings
): Promise<EntryMutationResult> {
  const lastUpdated = new Date().toISOString();
  let finalEntries = [...allEntriesFallback].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
  let weeklySummaries: WeeklySummary[];
  let monthlySummaries: MonthlySummary[];

  if (activeBackend === 'indexeddb') {
    const db = await openDB();
    const tx = db.transaction(
      [
        STORES.entries,
        STORES.weeklySummaries,
        STORES.monthlySummaries,
        STORES.meta,
      ],
      'readwrite'
    );
    const eStore = tx.objectStore(STORES.entries);
    const wStore = tx.objectStore(STORES.weeklySummaries);
    const mStore = tx.objectStore(STORES.monthlySummaries);
    const metaStore = tx.objectStore(STORES.meta);

    eStore.delete(date);
    const persistedEntries = await requestToPromise<DailyEntry[]>(eStore.getAll());
    finalEntries = [...persistedEntries].sort((a, b) =>
      b.date.localeCompare(a.date)
    );

    weeklySummaries = computeWeeklySummaries(finalEntries);
    monthlySummaries = computeMonthlySummaries(finalEntries);

    wStore.clear();
    mStore.clear();
    for (const w of weeklySummaries) wStore.put(w);
    for (const m of monthlySummaries) mStore.put(m);
    metaStore.put({ key: 'lastUpdated', value: lastUpdated });

    await txComplete(tx);
  } else {
    weeklySummaries = computeWeeklySummaries(finalEntries);
    monthlySummaries = computeMonthlySummaries(finalEntries);
  }

  const mirror = syncMirror(
    activities,
    finalEntries,
    settings,
    weeklySummaries,
    monthlySummaries,
    lastUpdated
  );
  broadcastSync('entry');
  return { entries: finalEntries, weeklySummaries, monthlySummaries, lastUpdated, mirror };
}

export async function persistActivities(
  activities: Activity[],
  entries: DailyEntry[],
  settings: AppSettings
): Promise<{ lastUpdated: string; mirror: MirrorStatus }> {
  const lastUpdated = new Date().toISOString();
  if (activeBackend === 'indexeddb') {
    const db = await openDB();
    const tx = db.transaction([STORES.activities, STORES.meta], 'readwrite');
    const store = tx.objectStore(STORES.activities);
    store.clear();
    for (const act of activities) store.put(act);
    tx.objectStore(STORES.meta).put({ key: 'lastUpdated', value: lastUpdated });
    await txComplete(tx);
  }
  const mirror = syncMirror(
    activities,
    entries,
    settings,
    computeWeeklySummaries(entries),
    computeMonthlySummaries(entries),
    lastUpdated
  );
  broadcastSync('activities');
  return { lastUpdated, mirror };
}

export async function persistSettings(
  settings: AppSettings,
  activities: Activity[],
  entries: DailyEntry[]
): Promise<{ lastUpdated: string; mirror: MirrorStatus }> {
  const lastUpdated = new Date().toISOString();
  if (activeBackend === 'indexeddb') {
    const db = await openDB();
    const tx = db.transaction([STORES.settings, STORES.meta], 'readwrite');
    tx.objectStore(STORES.settings).put(settings);
    tx.objectStore(STORES.meta).put({ key: 'lastUpdated', value: lastUpdated });
    await txComplete(tx);
  }
  const mirror = syncMirror(
    activities,
    entries,
    settings,
    computeWeeklySummaries(entries),
    computeMonthlySummaries(entries),
    lastUpdated
  );
  broadcastSync('settings');
  return { lastUpdated, mirror };
}

export async function replaceFullDatabase(payload: {
  activities: Activity[];
  entries: DailyEntry[];
  settings: AppSettings;
}): Promise<{
  weeklySummaries: WeeklySummary[];
  monthlySummaries: MonthlySummary[];
  lastUpdated: string;
  mirror: MirrorStatus;
}> {
  const weeklySummaries = computeWeeklySummaries(payload.entries);
  const monthlySummaries = computeMonthlySummaries(payload.entries);
  const lastUpdated = new Date().toISOString();

  if (activeBackend === 'indexeddb') {
    const db = await openDB();
    const tx = db.transaction(
      [
        STORES.activities,
        STORES.entries,
        STORES.settings,
        STORES.weeklySummaries,
        STORES.monthlySummaries,
        STORES.meta,
      ],
      'readwrite'
    );
    const aStore = tx.objectStore(STORES.activities);
    const eStore = tx.objectStore(STORES.entries);
    const sStore = tx.objectStore(STORES.settings);
    const wStore = tx.objectStore(STORES.weeklySummaries);
    const mStore = tx.objectStore(STORES.monthlySummaries);

    aStore.clear();
    eStore.clear();
    sStore.clear();
    wStore.clear();
    mStore.clear();

    for (const a of payload.activities) aStore.put(a);
    for (const e of payload.entries) eStore.put(e);
    sStore.put(payload.settings);
    for (const w of weeklySummaries) wStore.put(w);
    for (const m of monthlySummaries) mStore.put(m);

    tx.objectStore(STORES.meta).put({ key: 'lastUpdated', value: lastUpdated });
    await txComplete(tx);
  }

  const mirror = syncMirror(
    payload.activities,
    payload.entries,
    payload.settings,
    weeklySummaries,
    monthlySummaries,
    lastUpdated
  );
  broadcastSync('replace');
  return { weeklySummaries, monthlySummaries, lastUpdated, mirror };
}

export function buildBackupPayload(
  activities: Activity[],
  entries: DailyEntry[],
  settings: AppSettings,
  weeklySummaries: WeeklySummary[],
  monthlySummaries: MonthlySummary[]
): BackupPayload {
  return {
    app: 'RISHI CBE',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    activities,
    entries,
    settings,
    weeklySummaries,
    monthlySummaries,
  };
}
