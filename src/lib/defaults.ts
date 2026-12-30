import type {
  Activity,
  ActivityCategory,
  AppSettings,
  DayTag,
  EnabledModules,
  RingColorKey,
  RingConfig,
} from '../types/cbe';

export function nowIso(): string {
  return new Date().toISOString();
}

// Untouched default records use the Unix epoch so real user edits on any device
// always win Last-Write-Wins cloud sync instead of being overwritten by defaults.
export const DEFAULT_EPOCH_ISO = '1970-01-01T00:00:00.000Z';

export const DEFAULT_ACTIVITIES_VERSION = 2;

export function createDefaultActivities(): Activity[] {
  const now = nowIso();
  const epoch = DEFAULT_EPOCH_ISO;
  return [
    // WINS (+1 to +2 pts)
    {
      id: 'pos-no-phone',
      name: 'Phone-Free Focus',
      type: 'positive',
      points: 2,
      category: 'discipline',
      unitLabel: 'session',
      dailyGoal: 1,
      metricTag: 'no_phone',
      isDefault: true,
      archived: false,
      sortOrder: 1,
      createdAt: now,
      updatedAt: epoch,
    },
    {
      id: 'pos-study-block',
      name: 'Deep Study',
      type: 'positive',
      points: 2,
      category: 'study',
      unitLabel: 'block',
      dailyGoal: 4,
      metricTag: 'study_blocks',
      isDefault: true,
      archived: false,
      sortOrder: 2,
      createdAt: now,
      updatedAt: epoch,
    },
    {
      id: 'pos-chess-puzzles',
      name: 'Hobby Time',
      type: 'positive',
      points: 1,
      category: 'chess',
      unitLabel: 'session',
      dailyGoal: 2,
      metricTag: 'chess_puzzles',
      isDefault: true,
      archived: false,
      sortOrder: 3,
      createdAt: now,
      updatedAt: epoch,
    },
    {
      id: 'pos-short-work',
      name: 'Creative Build',
      type: 'positive',
      points: 2,
      category: 'content',
      unitLabel: 'session',
      dailyGoal: 2,
      metricTag: 'shorts_work',
      isDefault: true,
      archived: false,
      sortOrder: 4,
      createdAt: now,
      updatedAt: epoch,
    },
    {
      id: 'pos-short-upload',
      name: 'Channel Progress',
      type: 'positive',
      points: 2,
      category: 'content',
      unitLabel: 'step',
      dailyGoal: 1,
      metricTag: 'shorts_uploaded',
      isDefault: true,
      archived: false,
      sortOrder: 5,
      createdAt: now,
      updatedAt: epoch,
    },
    {
      id: 'pos-lecture-cleared',
      name: 'Lecture Cleared',
      type: 'positive',
      points: 2,
      category: 'study',
      unitLabel: 'lecture',
      dailyGoal: 2,
      metricTag: 'none',
      isDefault: true,
      archived: false,
      sortOrder: 6,
      createdAt: now,
      updatedAt: epoch,
    },
    {
      id: 'pos-practice-problem',
      name: 'Active Practice',
      type: 'positive',
      points: 1,
      category: 'study',
      unitLabel: 'problem',
      dailyGoal: 5,
      metricTag: 'problems_solved',
      isDefault: true,
      archived: false,
      sortOrder: 7,
      createdAt: now,
      updatedAt: epoch,
    },

    // PENALTIES (-1 to -2 pts)
    {
      id: 'neg-excess-scrolling',
      name: 'Excess Scrolling',
      type: 'negative',
      points: -2,
      category: 'distraction',
      unitLabel: 'session',
      metricTag: 'none',
      isDefault: true,
      archived: false,
      sortOrder: 8,
      createdAt: now,
      updatedAt: epoch,
    },
    {
      id: 'neg-pending-backlog',
      name: 'Pending Backlog',
      type: 'negative',
      points: -2,
      category: 'study',
      unitLabel: 'item',
      metricTag: 'none',
      isDefault: true,
      archived: false,
      sortOrder: 9,
      createdAt: now,
      updatedAt: epoch,
    },
    {
      id: 'neg-skipped-hobby',
      name: 'Skipped Hobby',
      type: 'negative',
      points: -1,
      category: 'chess',
      unitLabel: 'day',
      metricTag: 'none',
      isDefault: true,
      archived: false,
      sortOrder: 10,
      createdAt: now,
      updatedAt: epoch,
    },
    {
      id: 'neg-zero-creation',
      name: 'Zero Creation',
      type: 'negative',
      points: -2,
      category: 'content',
      unitLabel: 'day',
      metricTag: 'none',
      isDefault: true,
      archived: false,
      sortOrder: 11,
      createdAt: now,
      updatedAt: epoch,
    },
    {
      id: 'neg-study-distraction',
      name: 'Study Distraction',
      type: 'negative',
      points: -1,
      category: 'distraction',
      unitLabel: 'time',
      metricTag: 'none',
      isDefault: true,
      archived: false,
      sortOrder: 12,
      createdAt: now,
      updatedAt: epoch,
    },
    {
      id: 'neg-passive-watching',
      name: 'Passive Watching',
      type: 'negative',
      points: -1,
      category: 'distraction',
      unitLabel: 'session',
      metricTag: 'none',
      isDefault: true,
      archived: false,
      sortOrder: 13,
      createdAt: now,
      updatedAt: epoch,
    },
    {
      id: 'neg-unfinished-task',
      name: 'Unfinished Task',
      type: 'negative',
      points: -1,
      category: 'discipline',
      unitLabel: 'task',
      metricTag: 'none',
      isDefault: true,
      archived: false,
      sortOrder: 14,
      createdAt: now,
      updatedAt: epoch,
    },
  ];
}

export const RING_COLOR_PRESETS: Record<
  RingColorKey,
  { label: string; from: string; to: string; track: string }
> = {
  blue: {
    label: 'Blue',
    from: '#0a84ff',
    to: '#5ac8fa',
    track: 'rgba(50, 173, 230, 0.2)',
  },
  purple: {
    label: 'Purple',
    from: '#bf5af2',
    to: '#ff6482',
    track: 'rgba(191, 90, 242, 0.2)',
  },
  orange: {
    label: 'Orange',
    from: '#ff9f0a',
    to: '#ffd60a',
    track: 'rgba(255, 159, 10, 0.2)',
  },
  teal: {
    label: 'Teal',
    from: '#30b0c7',
    to: '#64d2ff',
    track: 'rgba(48, 176, 199, 0.2)',
  },
  pink: {
    label: 'Pink',
    from: '#ff375f',
    to: '#ff8a9b',
    track: 'rgba(255, 55, 95, 0.2)',
  },
  green: {
    label: 'Green',
    from: '#30d158',
    to: '#92e82a',
    track: 'rgba(48, 209, 88, 0.2)',
  },
};

const VALID_RING_COLORS = new Set<RingColorKey>([
  'green',
  'blue',
  'purple',
  'orange',
  'teal',
  'pink',
]);

const VALID_RING_CATEGORIES = new Set<ActivityCategory>([
  'study',
  'content',
  'chess',
  'discipline',
  'custom',
]);

export function createDefaultRingConfig(): [RingConfig, RingConfig] {
  return [
    {
      label: 'Learning & Work',
      categories: ['study'],
      color: 'blue',
    },
    {
      label: 'Creation & Hobbies',
      categories: ['content', 'chess'],
      color: 'purple',
    },
  ];
}

export function normalizeRingConfig(raw: unknown): [RingConfig, RingConfig] {
  const fallback = createDefaultRingConfig();
  if (!Array.isArray(raw) || raw.length < 2) return fallback;

  const normalizeOne = (item: unknown, idx: 0 | 1): RingConfig => {
    const def = fallback[idx];
    if (!item || typeof item !== 'object') return def;
    const obj = item as Partial<RingConfig>;
    const label =
      typeof obj.label === 'string' && obj.label.trim()
        ? obj.label.trim().slice(0, 28)
        : def.label;
    const categories = Array.isArray(obj.categories)
      ? Array.from(
          new Set(
            obj.categories.filter((c): c is ActivityCategory =>
              VALID_RING_CATEGORIES.has(c as ActivityCategory)
            )
          )
        )
      : def.categories;
    const color: RingColorKey =
      obj.color && VALID_RING_COLORS.has(obj.color) ? obj.color : def.color;
    const dailyTarget =
      typeof obj.dailyTarget === 'number' &&
      Number.isFinite(obj.dailyTarget) &&
      obj.dailyTarget >= 1
        ? Math.min(999, Math.round(obj.dailyTarget))
        : undefined;
    return {
      label,
      categories: categories.length > 0 ? categories : def.categories,
      color,
      ...(dailyTarget !== undefined ? { dailyTarget } : {}),
    };
  };

  return [normalizeOne(raw[0], 0), normalizeOne(raw[1], 1)];
}

export function createDefaultModules(): EnabledModules {
  return {
    chessLichess: false,
    focusTimer: true,
    nightlyCheckin: true,
    wellbeing: true,
  };
}

export function normalizeEnabledModules(
  raw: unknown,
  lichessUsername?: string | null
): EnabledModules {
  const def = createDefaultModules();
  const hasSavedLichess = Boolean(lichessUsername?.trim());
  if (!raw || typeof raw !== 'object') {
    return {
      ...def,
      chessLichess: hasSavedLichess,
    };
  }
  const obj = raw as Partial<EnabledModules>;
  return {
    chessLichess:
      typeof obj.chessLichess === 'boolean'
        ? obj.chessLichess
        : hasSavedLichess,
    focusTimer:
      typeof obj.focusTimer === 'boolean' ? obj.focusTimer : def.focusTimer,
    nightlyCheckin:
      typeof obj.nightlyCheckin === 'boolean'
        ? obj.nightlyCheckin
        : def.nightlyCheckin,
    wellbeing:
      typeof obj.wellbeing === 'boolean' ? obj.wellbeing : def.wellbeing,
  };
}

export function createDefaultSettings(): AppSettings {
  return {
    id: 'app_settings',
    userName: 'Rishi',
    theme: 'dark',
    dailyMinTarget: 10,
    weeklyTarget: 70,
    nextWeekGrowthPercent: 1,
    streakRule: 'meets_min',
    lichessUsername: '',
    ringConfig: createDefaultRingConfig(),
    enabledModules: createDefaultModules(),
    updatedAt: DEFAULT_EPOCH_ISO,
  };
}

export const DEFAULT_ACTIVITIES: Activity[] = createDefaultActivities();
export const DEFAULT_SETTINGS: AppSettings = createDefaultSettings();

export function formatBrandName(userName?: string | null): string {
  const clean = userName?.trim();
  return `${(clean || 'Rishi').toUpperCase()} CBE`;
}

export function formatBrandSlug(userName?: string | null): string {
  const clean = (userName?.trim() || 'rishi')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return clean || 'rishi';
}

export const CATEGORY_LABELS: Record<string, string> = {
  study: 'Learning & Work',
  content: 'Creation & Projects',
  chess: 'Hobbies & Health',
  discipline: 'Discipline',
  distraction: 'Distractions',
  custom: 'Custom',
};

export const METRIC_TAG_LABELS: Record<string, string> = {
  none: 'None',
  study_blocks: 'Study Blocks',
  problems_solved: 'Practice Problems',
  shorts_work: 'Shorts Work',
  shorts_uploaded: 'Shorts Uploaded',
  chess_puzzles: 'Chess Puzzles (×5)',
  chess_reviews: 'Chess Reviews',
  chess_blunders: 'Chess Blunders',
  no_phone: 'No-Phone Mornings',
};

export const DAY_TAG_LABELS: Record<DayTag, string> = {
  normal: 'Normal',
  rest: 'Rest Day',
  exam: 'Exam Day',
  sick: 'Sick Day',
};

export const SUPABASE_SCHEMA_SQL = `-- Optional Supabase PostgreSQL Schema for RISHI CBE (with RLS & multi-user PKs)
-- Supports: day_tag, mood, energy, planned_hours, win_note, distraction_note, tomorrow_focus

create or replace function public.cbe_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.cbe_activities (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  id text not null,
  name text not null,
  type text not null check (type in ('positive', 'negative')),
  points integer not null check (points <> 0),
  category text not null default 'custom',
  unit_label text not null default 'time',
  daily_goal integer check (daily_goal is null or daily_goal >= 1),
  metric_tag text not null default 'none',
  is_default boolean not null default false,
  archived boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.cbe_daily_entries (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  items jsonb not null default '[]'::jsonb,
  positive_total integer not null default 0,
  negative_total integer not null default 0,
  score integer not null default 0,
  note text,
  -- Optional nightly shutdown & wellbeing metadata
  day_tag text not null default 'normal' check (day_tag in ('normal', 'rest', 'exam', 'sick')),
  mood smallint check (mood is null or mood between 1 and 5),
  energy smallint check (energy is null or energy between 1 and 5),
  planned_hours numeric(5,2) check (planned_hours is null or (planned_hours > 0 and planned_hours <= 24)),
  win_note text,
  distraction_note text,
  tomorrow_focus text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

create table if not exists public.cbe_settings (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  user_name text not null default 'Rishi',
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  daily_min_target integer not null default 10 check (daily_min_target >= 1),
  weekly_target integer not null default 70 check (weekly_target >= 1),
  next_week_growth_percent integer not null default 3 check (next_week_growth_percent between 1 and 5),
  streak_rule text not null default 'meets_min' check (streak_rule in ('meets_min', 'any_entry')),
  lichess_username text,
  updated_at timestamptz not null default now()
);

-- Updated-at triggers
drop trigger if exists trg_cbe_activities_updated_at on public.cbe_activities;
create trigger trg_cbe_activities_updated_at
  before update on public.cbe_activities
  for each row execute function public.cbe_set_updated_at();

drop trigger if exists trg_cbe_daily_entries_updated_at on public.cbe_daily_entries;
create trigger trg_cbe_daily_entries_updated_at
  before update on public.cbe_daily_entries
  for each row execute function public.cbe_set_updated_at();

drop trigger if exists trg_cbe_settings_updated_at on public.cbe_settings;
create trigger trg_cbe_settings_updated_at
  before update on public.cbe_settings
  for each row execute function public.cbe_set_updated_at();

-- Row Level Security (strict per-user isolation)
alter table public.cbe_activities enable row level security;
alter table public.cbe_daily_entries enable row level security;
alter table public.cbe_settings enable row level security;

create policy "Users manage own activities"
  on public.cbe_activities for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own daily entries"
  on public.cbe_daily_entries for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own settings"
  on public.cbe_settings for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);`;
