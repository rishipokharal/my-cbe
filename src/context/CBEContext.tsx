import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  Activity,
  AppSettings,
  DailyEntry,
  DailyEntryMeta,
  EntryItem,
  InterestPresetId,
  MonthlySummary,
  NavRoute,
  StorageBackend,
  WeeklySummary,
} from '../types/cbe';
import { buildActivitiesFromPresets } from '../lib/presets';
import { calculateEntryTotals, calculateStreakStats } from '../lib/calculations';
import {
  createDefaultActivities,
  createDefaultSettings,
  formatBrandName,
} from '../lib/defaults';
import {
  initializeDatabase,
  LS_PREFIX,
  persistActivities,
  persistEntry,
  persistSettings,
  readAllFromDB,
  removeEntry,
  replaceFullDatabase,
  subscribeToSync,
} from '../lib/db';
import { getTodayKey } from '../lib/dates';
import {
  deleteActivityFromCloud,
  deleteEntryFromCloud,
  mergeLocalAndCloud,
  pullCloudState,
  pushActivitiesToCloud,
  pushEntriesBatchToCloud,
  pushEntryToCloud,
  pushSettingsToCloud,
  replaceCloudState,
} from '../lib/cloudSync';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { useToast, type ToastMessage } from './ToastContext';

export type { ToastMessage };

interface CBEContextValue {
  ready: boolean;
  todayKey: string;
  activities: Activity[];
  activeActivities: Activity[];
  entries: DailyEntry[];
  entriesMap: Map<string, DailyEntry>;
  settings: AppSettings;
  weeklySummaries: WeeklySummary[];
  monthlySummaries: MonthlySummary[];
  storageBackend: StorageBackend;
  lastUpdated: string;
  route: NavRoute;
  setRoute: (route: NavRoute) => void;
  selectedTrackerDate: string;
  openTrackerForDate: (dateKey: string) => void;
  setSelectedTrackerDate: (dateKey: string) => void;
  streakStats: ReturnType<typeof calculateStreakStats>;
  saveDailyEntry: (
    date: string,
    items: EntryItem[],
    note?: string,
    meta?: DailyEntryMeta,
    options?: { silent?: boolean }
  ) => Promise<DailyEntry>;
  quickIncrementActivity: (
    activityId: string,
    delta: number,
    dateKey?: string
  ) => Promise<DailyEntry | null>;
  copyFromDate: (
    sourceDate: string,
    targetDate: string
  ) => Promise<DailyEntry | null>;
  deleteDailyEntry: (date: string) => Promise<void>;
  addActivity: (
    activity: Omit<Activity, 'id' | 'createdAt' | 'updatedAt' | 'sortOrder'>
  ) => Promise<Activity>;
  updateActivity: (id: string, updates: Partial<Activity>) => Promise<void>;
  deleteActivity: (id: string) => Promise<void>;
  resetDefaultActivities: () => Promise<void>;
  applyPersonalization: (input: {
    userName: string;
    presetIds: InterestPresetId[];
    dailyMinTarget: number;
    weeklyTarget: number;
    mode: 'replace' | 'merge';
  }) => Promise<void>;
  updateSettings: (
    updates: Partial<AppSettings>,
    options?: { silent?: boolean }
  ) => Promise<void>;
  importData: (payload: {
    entries: DailyEntry[];
    activities?: Activity[];
    settings?: AppSettings;
    mode: 'merge' | 'replace';
  }) => Promise<void>;
  clearAllEntries: () => Promise<void>;
  factoryReset: () => Promise<void>;
  syncNow: () => Promise<void>;
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const CBEContext = createContext<CBEContextValue | null>(null);

const LAST_SYNCED_USER_KEY = 'rishi_cbe_last_user_id';

function readLastSyncedUserId(): string | null {
  try {
    return localStorage.getItem(LAST_SYNCED_USER_KEY);
  } catch {
    return null;
  }
}

function writeLastSyncedUserId(userId: string | null): void {
  try {
    if (userId) {
      localStorage.setItem(LAST_SYNCED_USER_KEY, userId);
    } else {
      localStorage.removeItem(LAST_SYNCED_USER_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function deriveNameFromEmail(email?: string | null): string {
  if (!email) return 'User';
  const localPart = email.split('@')[0] || '';
  const cleaned = localPart.replace(/[._+-]+/g, ' ').trim();
  const firstWord = cleaned.split(/\s+/)[0] || '';
  if (!firstWord) return 'User';
  return firstWord.charAt(0).toUpperCase() + firstWord.slice(1);
}

function extractMetadataName(
  metadata?: Record<string, unknown> | null
): string | null {
  if (!metadata) return null;
  for (const key of ['full_name', 'name']) {
    const raw = metadata[key];
    if (typeof raw === 'string' && raw.trim()) {
      return raw.trim().slice(0, 40);
    }
  }
  return null;
}

function resolveInitialUserName(
  metadataName: string | null,
  email?: string | null
): string {
  if (metadataName) return metadataName;
  return deriveNameFromEmail(email);
}

export function CBEProvider({ children }: { children: React.ReactNode }) {
  const { pushToast, dismissToast } = useToast();
  const { user, setSyncStatus, setLastCloudSync } = useAuth();
  const userIdRef = useRef<string | null>(user?.id ?? null);
  const userEmailRef = useRef<string | null>(user?.email ?? null);
  const userMetaNameRef = useRef<string | null>(
    extractMetadataName(user?.user_metadata)
  );
  const prevSignedInUserRef = useRef<string | null>(null);

  useEffect(() => {
    userIdRef.current = user?.id ?? null;
    userEmailRef.current = user?.email ?? null;
    userMetaNameRef.current = extractMetadataName(user?.user_metadata);
  }, [user]);

  const [ready, setReady] = useState(false);
  const [todayKey, setTodayKey] = useState<string>(() => getTodayKey());
  const [activities, setActivities] = useState<Activity[]>(() =>
    createDefaultActivities()
  );
  const [entries, setEntries] = useState<DailyEntry[]>([]);
  const [settings, setSettings] = useState<AppSettings>(() =>
    createDefaultSettings()
  );
  const [weeklySummaries, setWeeklySummaries] = useState<WeeklySummary[]>([]);
  const [monthlySummaries, setMonthlySummaries] = useState<MonthlySummary[]>([]);
  const [storageBackend, setStorageBackend] = useState<StorageBackend>('indexeddb');
  const [lastUpdated, setLastUpdated] = useState<string>(() =>
    new Date().toISOString()
  );

  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [selectedTrackerDate, setSelectedTrackerDate] = useState<string>(() =>
    getTodayKey()
  );

  // Latest-value refs prevent stale closures on rapid Ctrl+S / concurrent actions
  const activitiesRef = useRef(activities);
  const entriesRef = useRef(entries);
  const settingsRef = useRef(settings);
  const todayKeyRef = useRef(todayKey);

  useEffect(() => {
    activitiesRef.current = activities;
  }, [activities]);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  useEffect(() => {
    todayKeyRef.current = todayKey;
  }, [todayKey]);

  const warnIfMirrorQuota = useCallback(
    (quotaExceeded: boolean) => {
      if (quotaExceeded) {
        pushToast({
          title: 'Local backup mirror full',
          description:
            'Browser localStorage quota reached. IndexedDB is still saving, but consider exporting a JSON backup.',
          variant: 'info',
        });
      }
    },
    [pushToast]
  );

  // Sync helper: isolates different accounts on the same browser and LWW-merges same/guest sign-ins
  const syncInFlightRef = useRef(false);
  const signOutResetPromiseRef = useRef<Promise<void> | null>(null);
  const runCloudSync = useCallback(
    async (targetUserId: string, showSuccessToast = false) => {
      if (!supabase || syncInFlightRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        return;
      }
      syncInFlightRef.current = true;
      setSyncStatus('syncing');
      try {
        if (signOutResetPromiseRef.current) {
          await signOutResetPromiseRef.current;
        }
        const cloud = await pullCloudState(targetUserId);
        const previousUserId = readLastSyncedUserId();
        const isSwitchingAccounts = Boolean(
          previousUserId && previousUserId !== targetUserId
        );

        let finalActivities: Activity[];
        let finalEntries: DailyEntry[];
        let finalSettings: AppSettings;
        let activitiesToPush: Activity[] = [];
        let entriesToPush: DailyEntry[] = [];
        let shouldPushSettings = false;
        const syncNowIso = new Date().toISOString();

        if (isSwitchingAccounts) {
          // Switching to a DIFFERENT account on the same browser:
          // NEVER merge the previous account's cached local data into the new account!
          if (cloud.activities.length > 0) {
            finalActivities = cloud.activities;
          } else {
            finalActivities = createDefaultActivities().map((a) => ({
              ...a,
              updatedAt: syncNowIso,
            }));
            activitiesToPush = finalActivities;
          }
          finalEntries = cloud.entries;
          if (cloud.settings) {
            finalSettings = cloud.settings;
          } else {
            finalSettings = {
              ...createDefaultSettings(),
              userName: resolveInitialUserName(
                userMetaNameRef.current,
                userEmailRef.current
              ),
              updatedAt: syncNowIso,
            };
            shouldPushSettings = true;
          }
        } else {
          // First sign-in from guest (no previousUserId) OR same account refreshing:
          // Safe Last-Write-Wins merge preserves offline edits.
          const isBrandNewCloudAccount =
            cloud.entries.length === 0 &&
            cloud.activities.length === 0 &&
            !cloud.settings;
          const isLocalSettingsUntouched =
            (Date.parse(settingsRef.current.updatedAt || '') || 0) === 0;
          const shouldApplyAccountName =
            !cloud.settings &&
            (isLocalSettingsUntouched ||
              (isBrandNewCloudAccount &&
                (entriesRef.current.length === 0 ||
                  (Boolean(userMetaNameRef.current) &&
                    (settingsRef.current.userName === 'My' ||
                      settingsRef.current.userName === 'Rishi')))));
          const localForMerge = shouldApplyAccountName
            ? {
                activities: activitiesRef.current,
                entries: entriesRef.current,
                settings: {
                  ...settingsRef.current,
                  userName: resolveInitialUserName(
                    userMetaNameRef.current,
                    userEmailRef.current
                  ),
                  updatedAt: syncNowIso,
                },
              }
            : {
                activities: activitiesRef.current,
                entries: entriesRef.current,
                settings: settingsRef.current,
              };

          const merged = mergeLocalAndCloud(localForMerge, cloud);
          finalActivities = merged.mergedActivities;
          finalEntries = merged.mergedEntries;
          finalSettings = merged.mergedSettings;
          activitiesToPush = merged.activitiesToPush;
          entriesToPush = merged.entriesToPush;
          shouldPushSettings = merged.shouldPushSettings;
        }

        // Stamp real timestamps on untouched defaults when pushing to a new cloud account
        if (activitiesToPush.length > 0) {
          const pushStamped = new Map<string, Activity>();
          activitiesToPush = activitiesToPush.map((a) => {
            if ((Date.parse(a.updatedAt || '') || 0) === 0) {
              const updated = { ...a, updatedAt: syncNowIso };
              pushStamped.set(updated.id, updated);
              return updated;
            }
            return a;
          });
          if (pushStamped.size > 0) {
            finalActivities = finalActivities.map(
              (a) => pushStamped.get(a.id) ?? a
            );
          }
        }
        if (
          shouldPushSettings &&
          (Date.parse(finalSettings.updatedAt || '') || 0) === 0
        ) {
          finalSettings = { ...finalSettings, updatedAt: syncNowIso };
        }

        // Save strictly the resolved account state to local IndexedDB atomically
        const res = await replaceFullDatabase({
          activities: finalActivities,
          entries: finalEntries,
          settings: finalSettings,
        });
        setActivities(finalActivities);
        activitiesRef.current = finalActivities;
        setEntries(finalEntries);
        entriesRef.current = finalEntries;
        setSettings(finalSettings);
        settingsRef.current = finalSettings;
        setWeeklySummaries(res.weeklySummaries);
        setMonthlySummaries(res.monthlySummaries);
        setLastUpdated(res.lastUpdated);

        writeLastSyncedUserId(targetUserId);

        // Push any local-only or newer records (or brand-new defaults) up to Supabase
        await Promise.all([
          activitiesToPush.length > 0
            ? pushActivitiesToCloud(targetUserId, activitiesToPush)
            : Promise.resolve(),
          entriesToPush.length > 0
            ? pushEntriesBatchToCloud(targetUserId, entriesToPush)
            : Promise.resolve(),
          shouldPushSettings
            ? pushSettingsToCloud(targetUserId, finalSettings)
            : Promise.resolve(),
        ]);

        const now = new Date().toISOString();
        setLastCloudSync(now);
        setSyncStatus('synced');

        if (showSuccessToast) {
          pushToast({
            title: 'Cloud sync complete',
            description: `${finalEntries.length} ${finalEntries.length === 1 ? 'day' : 'days'} synced across devices.`,
            variant: 'success',
          });
        }
      } catch (err) {
        setSyncStatus(
          typeof navigator !== 'undefined' && !navigator.onLine
            ? 'offline'
            : 'error'
        );
        if (showSuccessToast) {
          pushToast({
            title: 'Sync failed',
            description:
              err instanceof Error ? err.message : 'Could not reach Supabase.',
            variant: 'error',
          });
        }
      } finally {
        syncInFlightRef.current = false;
      }
    },
    [pushToast, setLastCloudSync, setSyncStatus]
  );

  const syncNow = useCallback(async () => {
    const uid = userIdRef.current;
    if (!uid) return;
    await runCloudSync(uid, true);
  }, [runCloudSync]);

  // Helper to run background cloud write without blocking local UI
  const runCloudWrite = useCallback(
    (task: (uid: string) => Promise<void>) => {
      const uid = userIdRef.current;
      if (!uid || !supabase) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        return;
      }
      setSyncStatus('syncing');
      task(uid)
        .then(() => {
          setLastCloudSync(new Date().toISOString());
          setSyncStatus('synced');
        })
        .catch(() => {
          setSyncStatus(
            typeof navigator !== 'undefined' && !navigator.onLine
              ? 'offline'
              : 'error'
          );
        });
    },
    [setLastCloudSync, setSyncStatus]
  );

  // Reset local cached view cleanly when an active signed-in user signs out
  // so the next account on this same browser never inherits the previous user's data.
  useEffect(() => {
    if (!ready) return;
    if (user) {
      prevSignedInUserRef.current = user.id;
      return;
    }
    if (prevSignedInUserRef.current) {
      prevSignedInUserRef.current = null;
      writeLastSyncedUserId(null);
      const freshActivities = createDefaultActivities();
      const freshSettings = createDefaultSettings();
      const resetTask = replaceFullDatabase({
        activities: freshActivities,
        entries: [],
        settings: freshSettings,
      })
        .then((res) => {
          // Guard against a rapid sign-out -> sign-in completing out of order
          if (userIdRef.current !== null) return;
          setActivities(freshActivities);
          activitiesRef.current = freshActivities;
          setEntries([]);
          entriesRef.current = [];
          setSettings(freshSettings);
          settingsRef.current = freshSettings;
          setWeeklySummaries(res.weeklySummaries);
          setMonthlySummaries(res.monthlySummaries);
          setLastUpdated(res.lastUpdated);
        })
        .finally(() => {
          if (signOutResetPromiseRef.current === resetTask) {
            signOutResetPromiseRef.current = null;
          }
        });
      signOutResetPromiseRef.current = resetTask;
    }
  }, [ready, user]);

  // Trigger initial merge sync + Realtime subscription + reconnect listener when signed in
  useEffect(() => {
    if (!ready || !user || !supabase) return;
    const uid = user.id;

    void runCloudSync(uid, false);

    let realtimeTimer: number | null = null;
    const schedulePull = () => {
      if (realtimeTimer !== null) window.clearTimeout(realtimeTimer);
      realtimeTimer = window.setTimeout(() => {
        void runCloudSync(uid, false);
      }, 350);
    };

    const channel = supabase
      .channel(`rishi-cbe-sync-${uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'cbe_daily_entries', filter: `user_id=eq.${uid}` },
        schedulePull
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'cbe_activities', filter: `user_id=eq.${uid}` },
        schedulePull
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'cbe_settings', filter: `user_id=eq.${uid}` },
        schedulePull
      )
      .subscribe();

    const onOnline = () => void runCloudSync(uid, false);
    const onOffline = () => setSyncStatus('offline');
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      if (realtimeTimer !== null) window.clearTimeout(realtimeTimer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      void supabase?.removeChannel(channel);
    };
  }, [ready, runCloudSync, setSyncStatus, user]);

  // Load persisted DB on mount
  useEffect(() => {
    let mounted = true;
    initializeDatabase()
      .then((state) => {
        if (!mounted) return;
        setActivities(state.activities);
        setEntries(state.entries);
        setSettings(state.settings);
        setWeeklySummaries(state.weeklySummaries);
        setMonthlySummaries(state.monthlySummaries);
        setStorageBackend(state.backend);
        setLastUpdated(state.lastUpdated);
        setReady(true);

        if (state.restoredFromMirror) {
          pushToast({
            title: 'Recovered data from backup mirror',
            description: 'Restored saved entries into IndexedDB.',
            variant: 'info',
          });
        }
      })
      .catch(() => {
        if (!mounted) return;
        setReady(true);
      });
    return () => {
      mounted = false;
    };
  }, [pushToast]);

  // Cross-tab synchronization via BroadcastChannel + storage event fallback
  useEffect(() => {
    if (!ready) return;
    let refreshing = false;

    const refreshFromDB = () => {
      if (refreshing) return;
      refreshing = true;
      readAllFromDB()
        .then((state) => {
          setActivities(state.activities);
          setEntries(state.entries);
          setSettings(state.settings);
          setWeeklySummaries(state.weeklySummaries);
          setMonthlySummaries(state.monthlySummaries);
          setLastUpdated(state.lastUpdated);
        })
        .catch(() => {
          // ignore transient read errors
        })
        .finally(() => {
          refreshing = false;
        });
    };

    const unsubscribe = subscribeToSync(refreshFromDB);
    const onStorage = (e: StorageEvent) => {
      if (e.key && e.key.startsWith(LS_PREFIX)) {
        refreshFromDB();
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      unsubscribe();
      window.removeEventListener('storage', onStorage);
    };
  }, [ready]);

  // Midnight rollover timer + visibilitychange check so todayKey stays fresh
  useEffect(() => {
    const syncToday = () => {
      const latest = getTodayKey();
      if (latest !== todayKeyRef.current) {
        setTodayKey(latest);
      }
    };

    let timer: number;
    const scheduleNextMidnight = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        2,
        0
      );
      const ms = Math.max(1000, nextMidnight.getTime() - now.getTime());
      timer = window.setTimeout(() => {
        syncToday();
        scheduleNextMidnight();
      }, ms);
    };

    scheduleNextMidnight();
    document.addEventListener('visibilitychange', syncToday);

    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', syncToday);
    };
  }, []);

  // Apply theme class to root HTML element
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'light') {
      root.classList.add('light');
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
    }
  }, [settings.theme]);

  // Keep browser tab title & iOS web app title synced to the user's custom name
  useEffect(() => {
    const brandName = formatBrandName(settings.userName);
    document.title = `${brandName} – Personal Performance Tracker`;
    const meta = document.querySelector<HTMLMetaElement>(
      'meta[name="apple-mobile-web-app-title"]'
    );
    if (meta) {
      meta.content = brandName;
    }
  }, [settings.userName]);

  const activeActivities = useMemo(
    () =>
      activities
        .filter((a) => !a.archived)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [activities]
  );

  const entriesMap = useMemo(() => {
    const m = new Map<string, DailyEntry>();
    for (const e of entries) m.set(e.date, e);
    return m;
  }, [entries]);

  const streakStats = useMemo(
    () => calculateStreakStats(entries, settings, todayKey),
    [entries, settings, todayKey]
  );

  const openTrackerForDate = useCallback((dateKey: string) => {
    setSelectedTrackerDate(dateKey);
    setRoute('tracker');
  }, []);

  const saveDailyEntry = useCallback(
    async (
      date: string,
      items: EntryItem[],
      note?: string,
      meta?: DailyEntryMeta,
      options?: { silent?: boolean }
    ) => {
      const currentEntries = entriesRef.current;
      const currentActivities = activitiesRef.current;
      const currentSettings = settingsRef.current;

      const { normalizedItems, positiveTotal, negativeTotal, score } =
        calculateEntryTotals(items);
      const existing = currentEntries.find((e) => e.date === date);
      const now = new Date().toISOString();

      const mergedMeta: DailyEntryMeta = {
        dayTag: meta && 'dayTag' in meta ? meta.dayTag : existing?.dayTag,
        mood: meta && 'mood' in meta ? meta.mood : existing?.mood,
        energy: meta && 'energy' in meta ? meta.energy : existing?.energy,
        plannedHours:
          meta && 'plannedHours' in meta
            ? meta.plannedHours
            : existing?.plannedHours,
        winNote: meta && 'winNote' in meta ? meta.winNote : existing?.winNote,
        distractionNote:
          meta && 'distractionNote' in meta
            ? meta.distractionNote
            : existing?.distractionNote,
        tomorrowFocus:
          meta && 'tomorrowFocus' in meta
            ? meta.tomorrowFocus
            : existing?.tomorrowFocus,
      };

      const entry: DailyEntry = {
        date,
        items: normalizedItems,
        positiveTotal,
        negativeTotal,
        score,
        note: note !== undefined ? note.trim() : existing?.note ?? '',
        ...mergedMeta,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };

      const fallbackEntries = [
        ...currentEntries.filter((e) => e.date !== date),
        entry,
      ].sort((a, b) => b.date.localeCompare(a.date));

      const res = await persistEntry(
        entry,
        fallbackEntries,
        currentActivities,
        currentSettings
      );
      setEntries(res.entries);
      entriesRef.current = res.entries;
      setWeeklySummaries(res.weeklySummaries);
      setMonthlySummaries(res.monthlySummaries);
      setLastUpdated(res.lastUpdated);
      warnIfMirrorQuota(res.mirror.quotaExceeded);
      runCloudWrite((uid) => pushEntryToCloud(uid, entry));

      const crossedGoal =
        score >= currentSettings.dailyMinTarget &&
        (!existing || existing.score < currentSettings.dailyMinTarget);

      if (!options?.silent) {
        pushToast({
          title: crossedGoal
            ? 'Daily target achieved!'
            : existing
              ? 'Daily entry updated'
              : 'Daily entry saved',
          description: `${date} • CBE Score: ${score >= 0 ? `+${score}` : score}`,
          variant: 'success',
        });
      }

      return entry;
    },
    [pushToast, runCloudWrite, warnIfMirrorQuota]
  );

  const quickIncrementActivity = useCallback(
    async (activityId: string, delta: number, dateKey?: string) => {
      const targetDate = dateKey ?? todayKeyRef.current;
      const activity = activitiesRef.current.find((a) => a.id === activityId);
      if (!activity || !Number.isFinite(delta) || delta === 0) return null;

      const existing = entriesRef.current.find((e) => e.date === targetDate);
      const items = existing ? existing.items.map((it) => ({ ...it })) : [];
      const idx = items.findIndex((it) => it.activityId === activityId);

      if (idx >= 0) {
        const nextCount = items[idx].count + Math.round(delta);
        if (nextCount <= 0) {
          items.splice(idx, 1);
        } else {
          items[idx] = {
            ...items[idx],
            count: nextCount,
            subtotal: nextCount * items[idx].pointsPerUnit,
          };
        }
      } else if (delta > 0) {
        const count = Math.round(delta);
        items.push({
          activityId: activity.id,
          activityName: activity.name,
          type: activity.type,
          category: activity.category,
          unitLabel: activity.unitLabel,
          metricTag: activity.metricTag,
          pointsPerUnit: activity.points,
          count,
          subtotal: count * activity.points,
        });
      } else {
        return existing ?? null;
      }

      return saveDailyEntry(targetDate, items, existing?.note, undefined, {
        silent: true,
      });
    },
    [saveDailyEntry]
  );

  const copyFromDate = useCallback(
    async (sourceDate: string, targetDate: string) => {
      const source = entriesRef.current.find((e) => e.date === sourceDate);
      if (!source || source.items.length === 0) return null;

      const actMap = new Map(activitiesRef.current.map((a) => [a.id, a]));
      const copiedItems: EntryItem[] = source.items.map((it) => {
        const currentAct = actMap.get(it.activityId);
        const ppu = currentAct ? currentAct.points : it.pointsPerUnit;
        return {
          ...it,
          activityName: currentAct ? currentAct.name : it.activityName,
          pointsPerUnit: ppu,
          subtotal: it.count * ppu,
        };
      });

      const existingTarget = entriesRef.current.find((e) => e.date === targetDate);
      return saveDailyEntry(targetDate, copiedItems, existingTarget?.note);
    },
    [saveDailyEntry]
  );

  const deleteDailyEntry = useCallback(
    async (date: string) => {
      const currentEntries = entriesRef.current;
      const currentActivities = activitiesRef.current;
      const currentSettings = settingsRef.current;
      const removed = currentEntries.find((e) => e.date === date);

      const fallbackEntries = currentEntries.filter((e) => e.date !== date);
      const res = await removeEntry(
        date,
        fallbackEntries,
        currentActivities,
        currentSettings
      );
      setEntries(res.entries);
      entriesRef.current = res.entries;
      setWeeklySummaries(res.weeklySummaries);
      setMonthlySummaries(res.monthlySummaries);
      setLastUpdated(res.lastUpdated);
      warnIfMirrorQuota(res.mirror.quotaExceeded);
      runCloudWrite((uid) => deleteEntryFromCloud(uid, date));

      pushToast({
        title: 'Entry deleted',
        description: `Removed record for ${date}.`,
        variant: 'info',
        actionLabel: removed ? 'Undo' : undefined,
        onAction: removed
          ? () => {
              void saveDailyEntry(removed.date, removed.items, removed.note, {
                dayTag: removed.dayTag,
                mood: removed.mood,
                energy: removed.energy,
                plannedHours: removed.plannedHours,
                winNote: removed.winNote,
                distractionNote: removed.distractionNote,
                tomorrowFocus: removed.tomorrowFocus,
              });
            }
          : undefined,
      });
    },
    [pushToast, runCloudWrite, saveDailyEntry, warnIfMirrorQuota]
  );

  const addActivity = useCallback(
    async (
      activityInput: Omit<Activity, 'id' | 'createdAt' | 'updatedAt' | 'sortOrder'>
    ) => {
      const currentActivities = activitiesRef.current;
      const now = new Date().toISOString();
      const signedPoints =
        activityInput.type === 'negative'
          ? -Math.abs(activityInput.points)
          : Math.abs(activityInput.points);
      const maxOrder = currentActivities.reduce(
        (max, a) => Math.max(max, a.sortOrder),
        0
      );

      const newActivity: Activity = {
        ...activityInput,
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        points: signedPoints,
        isDefault: false,
        archived: false,
        sortOrder: maxOrder + 1,
        createdAt: now,
        updatedAt: now,
      };

      const next = [...currentActivities, newActivity];
      const { lastUpdated: updatedAt, mirror } = await persistActivities(
        next,
        entriesRef.current,
        settingsRef.current
      );
      setActivities(next);
      activitiesRef.current = next;
      setLastUpdated(updatedAt);
      warnIfMirrorQuota(mirror.quotaExceeded);
      runCloudWrite((uid) => pushActivitiesToCloud(uid, [newActivity]));
      pushToast({
        title: 'Activity created',
        description: `${newActivity.name} (${signedPoints > 0 ? `+${signedPoints}` : signedPoints} pts)`,
        variant: 'success',
      });
      return newActivity;
    },
    [pushToast, runCloudWrite, warnIfMirrorQuota]
  );

  const updateActivity = useCallback(
    async (id: string, updates: Partial<Activity>) => {
      const now = new Date().toISOString();
      const next = activitiesRef.current.map((act) => {
        if (act.id !== id) return act;
        const type = updates.type ?? act.type;
        const rawPoints =
          updates.points !== undefined ? updates.points : act.points;
        const signedPoints =
          type === 'negative' ? -Math.abs(rawPoints) : Math.abs(rawPoints);
        return {
          ...act,
          ...updates,
          type,
          points: signedPoints,
          updatedAt: now,
        };
      });

      const { lastUpdated: updatedAt, mirror } = await persistActivities(
        next,
        entriesRef.current,
        settingsRef.current
      );
      setActivities(next);
      activitiesRef.current = next;
      setLastUpdated(updatedAt);
      warnIfMirrorQuota(mirror.quotaExceeded);
      const updatedAct = next.find((a) => a.id === id);
      if (updatedAct) {
        runCloudWrite((uid) => pushActivitiesToCloud(uid, [updatedAct]));
      }
      pushToast({
        title: 'Activity updated',
        description: 'Changes apply to future daily logs.',
        variant: 'success',
      });
    },
    [pushToast, runCloudWrite, warnIfMirrorQuota]
  );

  const deleteActivity = useCallback(
    async (id: string) => {
      const target = activitiesRef.current.find((a) => a.id === id);
      const next = activitiesRef.current.filter((a) => a.id !== id);
      const { lastUpdated: updatedAt, mirror } = await persistActivities(
        next,
        entriesRef.current,
        settingsRef.current
      );
      setActivities(next);
      activitiesRef.current = next;
      setLastUpdated(updatedAt);
      warnIfMirrorQuota(mirror.quotaExceeded);
      runCloudWrite((uid) => deleteActivityFromCloud(uid, id));
      pushToast({
        title: 'Activity deleted',
        description: target
          ? `Removed "${target.name}". Historical entries remain intact.`
          : 'Activity removed.',
        variant: 'info',
      });
    },
    [pushToast, runCloudWrite, warnIfMirrorQuota]
  );

  const resetDefaultActivities = useCallback(async () => {
    const now = new Date().toISOString();
    const customOnes = activitiesRef.current.filter((a) => !a.isDefault);
    const refreshedDefaults = createDefaultActivities().map((a) => ({
      ...a,
      updatedAt: now,
    }));
    const next = [
      ...refreshedDefaults,
      ...customOnes.map((c, idx) => ({
        ...c,
        sortOrder: refreshedDefaults.length + idx + 1,
      })),
    ];
    const { lastUpdated: updatedAt, mirror } = await persistActivities(
      next,
      entriesRef.current,
      settingsRef.current
    );
    setActivities(next);
    activitiesRef.current = next;
    setLastUpdated(updatedAt);
    warnIfMirrorQuota(mirror.quotaExceeded);
    runCloudWrite((uid) => pushActivitiesToCloud(uid, next));
    pushToast({
      title: 'Defaults restored',
      description: 'All 14 default CBE activities restored with original points.',
      variant: 'success',
    });
  }, [pushToast, runCloudWrite, warnIfMirrorQuota]);

  const applyPersonalization = useCallback(
    async (input: {
      userName: string;
      presetIds: InterestPresetId[];
      dailyMinTarget: number;
      weeklyTarget: number;
      mode: 'replace' | 'merge';
    }) => {
      const now = new Date().toISOString();
      const presetActivities = buildActivitiesFromPresets(input.presetIds, now);
      let nextActivities: Activity[];

      if (input.mode === 'replace') {
        nextActivities = presetActivities;
      } else {
        const existing = activitiesRef.current;
        const existingIds = new Set(existing.map((a) => a.id));
        const existingNames = new Set(
          existing.map((a) => a.name.trim().toLowerCase())
        );
        const maxOrder = existing.reduce(
          (max, a) => Math.max(max, a.sortOrder),
          0
        );
        const extras = presetActivities
          .filter(
            (a) =>
              !existingIds.has(a.id) &&
              !existingNames.has(a.name.trim().toLowerCase())
          )
          .map((a, idx) => ({ ...a, sortOrder: maxOrder + idx + 1 }));
        nextActivities = [...existing, ...extras];
      }

      const currentSettings = settingsRef.current;
      const nextSettings: AppSettings = {
        ...currentSettings,
        id: 'app_settings',
        userName: input.userName.trim().slice(0, 40) || currentSettings.userName,
        dailyMinTarget: Math.max(1, Math.round(input.dailyMinTarget)),
        weeklyTarget: Math.max(1, Math.round(input.weeklyTarget)),
        interestPresets: input.presetIds,
        onboardingDone: true,
        updatedAt: now,
      };

      const res = await replaceFullDatabase({
        activities: nextActivities,
        entries: entriesRef.current,
        settings: nextSettings,
      });
      setActivities(nextActivities);
      activitiesRef.current = nextActivities;
      setSettings(nextSettings);
      settingsRef.current = nextSettings;
      setWeeklySummaries(res.weeklySummaries);
      setMonthlySummaries(res.monthlySummaries);
      setLastUpdated(res.lastUpdated);
      warnIfMirrorQuota(res.mirror.quotaExceeded);
      runCloudWrite((uid) =>
        replaceCloudState(uid, {
          activities: nextActivities,
          entries: entriesRef.current,
          settings: nextSettings,
        })
      );

      pushToast({
        title: 'Tracker personalized',
        description:
          nextActivities.length > 0
            ? `${nextActivities.length} activities ready for ${nextSettings.userName}.`
            : 'Started with a clean slate. Add your own activities anytime.',
        variant: 'success',
      });
    },
    [pushToast, runCloudWrite, warnIfMirrorQuota]
  );

  const updateSettings = useCallback(
    async (
      updates: Partial<AppSettings>,
      options?: { silent?: boolean }
    ) => {
      const currentSettings = settingsRef.current;
      const next: AppSettings = {
        ...currentSettings,
        ...updates,
        id: 'app_settings',
        nextWeekGrowthPercent: Math.min(
          5,
          Math.max(
            1,
            Math.round(
              updates.nextWeekGrowthPercent ??
                currentSettings.nextWeekGrowthPercent
            )
          )
        ),
        updatedAt: new Date().toISOString(),
      };
      const { lastUpdated: updatedAt, mirror } = await persistSettings(
        next,
        activitiesRef.current,
        entriesRef.current
      );
      setSettings(next);
      settingsRef.current = next;
      setLastUpdated(updatedAt);
      warnIfMirrorQuota(mirror.quotaExceeded);
      runCloudWrite((uid) => pushSettingsToCloud(uid, next));
      if (!options?.silent) {
        pushToast({
          title: 'Settings saved',
          variant: 'success',
        });
      }
    },
    [pushToast, runCloudWrite, warnIfMirrorQuota]
  );

  const importData = useCallback(
    async ({
      entries: importedEntries,
      activities: importedActivities,
      settings: importedSettings,
      mode,
    }: {
      entries: DailyEntry[];
      activities?: Activity[];
      settings?: AppSettings;
      mode: 'merge' | 'replace';
    }) => {
      const currentEntries = entriesRef.current;
      const currentActivities = activitiesRef.current;
      const currentSettings = settingsRef.current;

      let nextEntries: DailyEntry[];
      let nextActivities: Activity[];
      let nextSettings: AppSettings;

      if (mode === 'replace') {
        nextEntries = [...importedEntries].sort((a, b) =>
          b.date.localeCompare(a.date)
        );
        nextActivities =
          importedActivities && importedActivities.length > 0
            ? importedActivities
            : currentActivities;
        nextSettings = importedSettings ?? currentSettings;
      } else {
        const entryMap = new Map(currentEntries.map((e) => [e.date, e]));
        for (const e of importedEntries) entryMap.set(e.date, e);
        nextEntries = Array.from(entryMap.values()).sort((a, b) =>
          b.date.localeCompare(a.date)
        );

        if (importedActivities && importedActivities.length > 0) {
          const actMap = new Map(currentActivities.map((a) => [a.id, a]));
          for (const a of importedActivities) actMap.set(a.id, a);
          nextActivities = Array.from(actMap.values()).sort(
            (a, b) => a.sortOrder - b.sortOrder
          );
        } else {
          nextActivities = currentActivities;
        }
        nextSettings = importedSettings ?? currentSettings;
      }

      const res = await replaceFullDatabase({
        activities: nextActivities,
        entries: nextEntries,
        settings: nextSettings,
      });

      setActivities(nextActivities);
      activitiesRef.current = nextActivities;
      setEntries(nextEntries);
      entriesRef.current = nextEntries;
      setSettings(nextSettings);
      settingsRef.current = nextSettings;
      setWeeklySummaries(res.weeklySummaries);
      setMonthlySummaries(res.monthlySummaries);
      setLastUpdated(res.lastUpdated);
      warnIfMirrorQuota(res.mirror.quotaExceeded);
      runCloudWrite((uid) =>
        replaceCloudState(uid, {
          activities: nextActivities,
          entries: nextEntries,
          settings: nextSettings,
        })
      );

      pushToast({
        title: 'Import complete',
        description: `${importedEntries.length} daily ${
          importedEntries.length === 1 ? 'record' : 'records'
        } ${mode === 'replace' ? 'loaded' : 'merged'}.`,
        variant: 'success',
      });
    },
    [pushToast, runCloudWrite, warnIfMirrorQuota]
  );

  const clearAllEntries = useCallback(async () => {
    const previousEntries = entriesRef.current;
    const currentActivities = activitiesRef.current;
    const currentSettings = settingsRef.current;

    const res = await replaceFullDatabase({
      activities: currentActivities,
      entries: [],
      settings: currentSettings,
    });
    setEntries([]);
    entriesRef.current = [];
    setWeeklySummaries(res.weeklySummaries);
    setMonthlySummaries(res.monthlySummaries);
    setLastUpdated(res.lastUpdated);
    warnIfMirrorQuota(res.mirror.quotaExceeded);
    runCloudWrite((uid) =>
      replaceCloudState(uid, {
        activities: currentActivities,
        entries: [],
        settings: currentSettings,
      })
    );

    pushToast({
      title: 'History cleared',
      description: 'All daily records removed. Activities kept.',
      variant: 'info',
      actionLabel: previousEntries.length > 0 ? 'Undo' : undefined,
      onAction:
        previousEntries.length > 0
          ? () => {
              void importData({
                entries: previousEntries,
                mode: 'replace',
              });
            }
          : undefined,
    });
  }, [importData, pushToast, runCloudWrite, warnIfMirrorQuota]);

  const factoryReset = useCallback(async () => {
    const now = new Date().toISOString();
    const freshActivities = createDefaultActivities().map((a) => ({
      ...a,
      updatedAt: now,
    }));
    const freshSettings = {
      ...createDefaultSettings(),
      updatedAt: now,
    };
    const res = await replaceFullDatabase({
      activities: freshActivities,
      entries: [],
      settings: freshSettings,
    });
    setActivities(freshActivities);
    activitiesRef.current = freshActivities;
    setEntries([]);
    entriesRef.current = [];
    setSettings(freshSettings);
    settingsRef.current = freshSettings;
    setWeeklySummaries(res.weeklySummaries);
    setMonthlySummaries(res.monthlySummaries);
    setLastUpdated(res.lastUpdated);
    warnIfMirrorQuota(res.mirror.quotaExceeded);
    runCloudWrite((uid) =>
      replaceCloudState(uid, {
        activities: freshActivities,
        entries: [],
        settings: freshSettings,
      })
    );
    pushToast({
      title: 'App reset',
      description: 'Restored default activities and settings.',
      variant: 'info',
    });
  }, [pushToast, runCloudWrite, warnIfMirrorQuota]);

  const value = useMemo<CBEContextValue>(
    () => ({
      ready,
      todayKey,
      activities,
      activeActivities,
      entries,
      entriesMap,
      settings,
      weeklySummaries,
      monthlySummaries,
      storageBackend,
      lastUpdated,
      route,
      setRoute,
      selectedTrackerDate,
      openTrackerForDate,
      setSelectedTrackerDate,
      streakStats,
      saveDailyEntry,
      quickIncrementActivity,
      copyFromDate,
      deleteDailyEntry,
      addActivity,
      updateActivity,
      deleteActivity,
      resetDefaultActivities,
      applyPersonalization,
      updateSettings,
      importData,
      clearAllEntries,
      factoryReset,
      syncNow,
      pushToast,
      dismissToast,
    }),
    [
      ready,
      todayKey,
      activities,
      activeActivities,
      entries,
      entriesMap,
      settings,
      weeklySummaries,
      monthlySummaries,
      storageBackend,
      lastUpdated,
      route,
      selectedTrackerDate,
      openTrackerForDate,
      streakStats,
      saveDailyEntry,
      quickIncrementActivity,
      copyFromDate,
      deleteDailyEntry,
      addActivity,
      updateActivity,
      deleteActivity,
      resetDefaultActivities,
      applyPersonalization,
      updateSettings,
      importData,
      clearAllEntries,
      factoryReset,
      syncNow,
      pushToast,
      dismissToast,
    ]
  );

  return <CBEContext.Provider value={value}>{children}</CBEContext.Provider>;
}

export function useCBE() {
  const ctx = useContext(CBEContext);
  if (!ctx) throw new Error('useCBE must be used within CBEProvider');
  return ctx;
}
