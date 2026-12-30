import type {
  Activity,
  AppSettings,
  DailyEntry,
  DayTag,
  EnabledModules,
  EntryItem,
  InterestPresetId,
  MetricTag,
  RingConfig,
  StreakRule,
  ThemeMode,
} from '../types/cbe';
import { calculateEntryTotals } from './calculations';
import {
  createDefaultSettings,
  normalizeEnabledModules,
  normalizeRingConfig,
  nowIso,
} from './defaults';
import { supabase } from './supabase';

// ---------- Row Shapes matching public.cbe_* tables ----------
interface ActivityRow {
  user_id: string;
  id: string;
  name: string;
  type: 'positive' | 'negative';
  points: number;
  category: Activity['category'];
  unit_label: string;
  daily_goal: number | null;
  metric_tag: string;
  is_default: boolean;
  archived: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface DailyEntryRow {
  user_id: string;
  date: string;
  items: EntryItem[];
  positive_total: number;
  negative_total: number;
  score: number;
  note: string;
  day_tag: DayTag;
  mood: number | null;
  energy: number | null;
  planned_hours: number | null;
  win_note: string;
  distraction_note: string;
  tomorrow_focus: string;
  created_at: string;
  updated_at: string;
}

interface SettingsRow {
  user_id: string;
  user_name: string;
  theme: ThemeMode;
  daily_min_target: number;
  weekly_target: number;
  next_week_growth_percent: number;
  streak_rule: StreakRule;
  lichess_username: string;
  interest_presets?: InterestPresetId[] | null;
  onboarding_done?: boolean | null;
  ring_config?: [RingConfig, RingConfig] | null;
  enabled_modules?: EnabledModules | null;
  updated_at: string;
}

function rowToActivity(row: ActivityRow): Activity {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    points: row.points,
    category: row.category,
    unitLabel: row.unit_label,
    dailyGoal: row.daily_goal ?? undefined,
    metricTag: (row.metric_tag || 'none') as MetricTag,
    isDefault: row.is_default,
    archived: row.archived,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function activityToRow(userId: string, a: Activity): ActivityRow {
  return {
    user_id: userId,
    id: a.id,
    name: a.name,
    type: a.type,
    points: a.points,
    category: a.category,
    unit_label: a.unitLabel || 'time',
    daily_goal: a.dailyGoal ?? null,
    metric_tag: a.metricTag ?? 'none',
    is_default: Boolean(a.isDefault),
    archived: Boolean(a.archived),
    sort_order: a.sortOrder,
    created_at: a.createdAt || nowIso(),
    updated_at: a.updatedAt || nowIso(),
  };
}

function rowToEntry(row: DailyEntryRow): DailyEntry {
  const safeItems = Array.isArray(row.items) ? row.items : [];
  const totals = calculateEntryTotals(safeItems);
  return {
    date: row.date,
    items: totals.normalizedItems,
    positiveTotal: totals.positiveTotal,
    negativeTotal: totals.negativeTotal,
    score: totals.score,
    note: row.note || '',
    dayTag: row.day_tag || 'normal',
    mood: row.mood ?? undefined,
    energy: row.energy ?? undefined,
    plannedHours: row.planned_hours !== null ? Number(row.planned_hours) : undefined,
    winNote: row.win_note || undefined,
    distractionNote: row.distraction_note || undefined,
    tomorrowFocus: row.tomorrow_focus || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function entryToRow(userId: string, e: DailyEntry): DailyEntryRow {
  return {
    user_id: userId,
    date: e.date,
    items: e.items,
    positive_total: e.positiveTotal,
    negative_total: e.negativeTotal,
    score: e.score,
    note: e.note ?? '',
    day_tag: e.dayTag ?? 'normal',
    mood: e.mood ?? null,
    energy: e.energy ?? null,
    planned_hours: e.plannedHours ?? null,
    win_note: e.winNote ?? '',
    distraction_note: e.distractionNote ?? '',
    tomorrow_focus: e.tomorrowFocus ?? '',
    created_at: e.createdAt || nowIso(),
    updated_at: e.updatedAt || nowIso(),
  };
}

function rowToSettings(row: SettingsRow): AppSettings {
  return {
    ...createDefaultSettings(),
    id: 'app_settings',
    userName: row.user_name || 'Rishi',
    theme: row.theme === 'light' ? 'light' : 'dark',
    dailyMinTarget: row.daily_min_target,
    weeklyTarget: row.weekly_target,
    nextWeekGrowthPercent: Math.min(5, Math.max(1, row.next_week_growth_percent)),
    streakRule: row.streak_rule === 'any_entry' ? 'any_entry' : 'meets_min',
    lichessUsername: row.lichess_username || undefined,
    interestPresets: Array.isArray(row.interest_presets)
      ? row.interest_presets
      : [],
    onboardingDone: Boolean(row.onboarding_done),
    ringConfig: normalizeRingConfig(row.ring_config),
    enabledModules: normalizeEnabledModules(
      row.enabled_modules,
      row.lichess_username
    ),
    updatedAt: row.updated_at,
  };
}

function settingsToRow(userId: string, s: AppSettings): SettingsRow {
  return {
    user_id: userId,
    user_name: s.userName || 'Rishi',
    theme: s.theme,
    daily_min_target: Math.max(1, Math.round(s.dailyMinTarget)),
    weekly_target: Math.max(1, Math.round(s.weeklyTarget)),
    next_week_growth_percent: Math.min(5, Math.max(1, Math.round(s.nextWeekGrowthPercent))),
    streak_rule: s.streakRule,
    lichess_username: s.lichessUsername ?? '',
    interest_presets: s.interestPresets ?? [],
    onboarding_done: Boolean(s.onboardingDone),
    ring_config: normalizeRingConfig(s.ringConfig),
    enabled_modules: normalizeEnabledModules(
      s.enabledModules,
      s.lichessUsername
    ),
    updated_at: s.updatedAt || nowIso(),
  };
}

// ---------- Cloud Read / Write Operations ----------
export interface CloudState {
  activities: Activity[];
  entries: DailyEntry[];
  settings: AppSettings | null;
}

export async function pullCloudState(userId: string): Promise<CloudState> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const [actRes, entRes, setRes] = await Promise.all([
    supabase
      .from('cbe_activities')
      .select('*')
      .eq('user_id', userId)
      .order('sort_order', { ascending: true }),
    supabase
      .from('cbe_daily_entries')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false }),
    supabase
      .from('cbe_settings')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  if (actRes.error) throw actRes.error;
  if (entRes.error) throw entRes.error;
  if (setRes.error) throw setRes.error;

  return {
    activities: ((actRes.data ?? []) as ActivityRow[]).map(rowToActivity),
    entries: ((entRes.data ?? []) as DailyEntryRow[]).map(rowToEntry),
    settings: setRes.data ? rowToSettings(setRes.data as SettingsRow) : null,
  };
}

/**
 * Smart Last-Write-Wins merge between local IndexedDB and cloud Postgres.
 * Guarantees neither phone nor laptop silently loses unique records on first sign-in.
 */
export function mergeLocalAndCloud(
  local: { activities: Activity[]; entries: DailyEntry[]; settings: AppSettings },
  cloud: CloudState
): {
  mergedActivities: Activity[];
  mergedEntries: DailyEntry[];
  mergedSettings: AppSettings;
  activitiesToPush: Activity[];
  entriesToPush: DailyEntry[];
  shouldPushSettings: boolean;
} {
  // Merge activities by id (newest updatedAt wins)
  const actMap = new Map<string, Activity>();
  const cloudActMap = new Map(cloud.activities.map((a) => [a.id, a]));
  const activitiesToPush: Activity[] = [];

  for (const ca of cloud.activities) actMap.set(ca.id, ca);
  for (const la of local.activities) {
    const ca = cloudActMap.get(la.id);
    if (!ca) {
      actMap.set(la.id, la);
      activitiesToPush.push(la);
    } else if (Date.parse(la.updatedAt || '') > Date.parse(ca.updatedAt || '')) {
      actMap.set(la.id, la);
      activitiesToPush.push(la);
    }
  }
  const mergedActivities = Array.from(actMap.values()).sort(
    (a, b) => a.sortOrder - b.sortOrder
  );

  // Merge entries by date (newest updatedAt wins)
  const entryMap = new Map<string, DailyEntry>();
  const cloudEntryMap = new Map(cloud.entries.map((e) => [e.date, e]));
  const entriesToPush: DailyEntry[] = [];

  for (const ce of cloud.entries) entryMap.set(ce.date, ce);
  for (const le of local.entries) {
    const ce = cloudEntryMap.get(le.date);
    if (!ce) {
      entryMap.set(le.date, le);
      entriesToPush.push(le);
    } else if (Date.parse(le.updatedAt || '') > Date.parse(ce.updatedAt || '')) {
      entryMap.set(le.date, le);
      entriesToPush.push(le);
    }
  }
  const mergedEntries = Array.from(entryMap.values()).sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  // Merge settings
  let mergedSettings = local.settings;
  let shouldPushSettings = !cloud.settings;
  if (cloud.settings) {
    const localTime = Date.parse(local.settings.updatedAt || '') || 0;
    const cloudTime = Date.parse(cloud.settings.updatedAt || '') || 0;
    if (cloudTime >= localTime) {
      mergedSettings = cloud.settings;
      shouldPushSettings = false;
    } else {
      mergedSettings = local.settings;
      shouldPushSettings = true;
    }
  }

  return {
    mergedActivities,
    mergedEntries,
    mergedSettings,
    activitiesToPush,
    entriesToPush,
    shouldPushSettings,
  };
}

export async function pushEntryToCloud(userId: string, entry: DailyEntry): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('cbe_daily_entries')
    .upsert(entryToRow(userId, entry), { onConflict: 'user_id,date' });
  if (error) throw error;
}

export async function pushEntriesBatchToCloud(
  userId: string,
  entries: DailyEntry[]
): Promise<void> {
  if (!supabase || entries.length === 0) return;
  const { error } = await supabase
    .from('cbe_daily_entries')
    .upsert(
      entries.map((e) => entryToRow(userId, e)),
      { onConflict: 'user_id,date' }
    );
  if (error) throw error;
}

export async function deleteEntryFromCloud(userId: string, date: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('cbe_daily_entries')
    .delete()
    .eq('user_id', userId)
    .eq('date', date);
  if (error) throw error;
}

export async function clearEntriesFromCloud(userId: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('cbe_daily_entries')
    .delete()
    .eq('user_id', userId);
  if (error) throw error;
}

export async function pushActivitiesToCloud(
  userId: string,
  activities: Activity[]
): Promise<void> {
  if (!supabase || activities.length === 0) return;
  const { error } = await supabase
    .from('cbe_activities')
    .upsert(
      activities.map((a) => activityToRow(userId, a)),
      { onConflict: 'user_id,id' }
    );
  if (error) throw error;
}

export async function deleteActivityFromCloud(userId: string, id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('cbe_activities')
    .delete()
    .eq('user_id', userId)
    .eq('id', id);
  if (error) throw error;
}

export async function pushSettingsToCloud(
  userId: string,
  settings: AppSettings
): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase
    .from('cbe_settings')
    .upsert(settingsToRow(userId, settings), { onConflict: 'user_id' });
  if (error) throw error;
}

export async function replaceCloudState(
  userId: string,
  payload: { activities: Activity[]; entries: DailyEntry[]; settings: AppSettings }
): Promise<void> {
  if (!supabase) return;

  // Replace entries
  await clearEntriesFromCloud(userId);
  if (payload.entries.length > 0) {
    await pushEntriesBatchToCloud(userId, payload.entries);
  }

  // Replace activities (delete removed ones first, then upsert current)
  const { data: existingActs, error: fetchErr } = await supabase
    .from('cbe_activities')
    .select('id')
    .eq('user_id', userId);
  if (fetchErr) throw fetchErr;

  const keepIds = new Set(payload.activities.map((a) => a.id));
  const staleIds = ((existingActs ?? []) as Array<{ id: string }>)
    .map((r) => r.id)
    .filter((id) => !keepIds.has(id));

  if (staleIds.length > 0) {
    const { error: delErr } = await supabase
      .from('cbe_activities')
      .delete()
      .eq('user_id', userId)
      .in('id', staleIds);
    if (delErr) throw delErr;
  }

  if (payload.activities.length > 0) {
    await pushActivitiesToCloud(userId, payload.activities);
  }

  await pushSettingsToCloud(userId, payload.settings);
}
