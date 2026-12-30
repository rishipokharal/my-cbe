export type ActivityType = 'positive' | 'negative';

export type ActivityCategory =
  | 'study'
  | 'content'
  | 'chess'
  | 'discipline'
  | 'distraction'
  | 'custom';

export type MetricTag =
  | 'study_blocks'
  | 'problems_solved'
  | 'shorts_uploaded'
  | 'shorts_work'
  | 'chess_puzzles'
  | 'chess_reviews'
  | 'chess_blunders'
  | 'no_phone'
  | 'none';

export type DayTag = 'normal' | 'rest' | 'exam' | 'sick';

export interface Activity {
  id: string;
  name: string;
  type: ActivityType;
  points: number; // Always > 0 for positive, always < 0 for negative
  category: ActivityCategory;
  unitLabel: string; // e.g., "block", "problem", "Short", "session"
  dailyGoal?: number; // Optional target count per day (for positive activities)
  metricTag?: MetricTag; // Links to Weekly Report highlight counters
  isDefault?: boolean;
  archived?: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface EntryItem {
  activityId: string;
  activityName: string; // Snapshot at time of save for historical accuracy
  type: ActivityType;
  category: ActivityCategory;
  unitLabel: string;
  metricTag?: MetricTag;
  pointsPerUnit: number; // Snapshot at time of save (negative for negative activities)
  count: number; // Positive integer >= 1
  subtotal: number; // count * pointsPerUnit
}

export interface DailyEntry {
  date: string; // Primary key: YYYY-MM-DD (local date)
  items: EntryItem[];
  positiveTotal: number;
  negativeTotal: number; // 0 or negative number
  score: number; // positiveTotal + negativeTotal
  note?: string;
  dayTag?: DayTag;
  mood?: number; // 1–5
  energy?: number; // 1–5
  plannedHours?: number; // Optional available/planned hours for CBE/hr efficiency
  winNote?: string;
  distractionNote?: string;
  tomorrowFocus?: string;
  createdAt: string;
  updatedAt: string;
}

export type DailyEntryMeta = Partial<
  Pick<
    DailyEntry,
    | 'dayTag'
    | 'mood'
    | 'energy'
    | 'plannedHours'
    | 'winNote'
    | 'distractionNote'
    | 'tomorrowFocus'
  >
>;

export interface WeeklySummary {
  weekStart: string; // Monday YYYY-MM-DD
  weekEnd: string; // Sunday YYYY-MM-DD
  totalScore: number;
  positiveTotal: number;
  negativeTotal: number;
  daysLogged: number;
  dailyAverageLogged: number;
  bestDay: { date: string; score: number } | null;
  worstDay: { date: string; score: number } | null;
  updatedAt: string;
}

export interface MonthlySummary {
  monthKey: string; // YYYY-MM
  totalScore: number;
  positiveTotal: number;
  negativeTotal: number;
  daysLogged: number;
  dailyAverageLogged: number;
  bestDay: { date: string; score: number } | null;
  worstDay: { date: string; score: number } | null;
  updatedAt: string;
}

export type StreakRule = 'meets_min' | 'any_entry';
export type ThemeMode = 'dark' | 'light';
export type InterestPresetId =
  | 'student'
  | 'creator'
  | 'fitness'
  | 'coding'
  | 'balanced'
  | 'blank';

export type RingColorKey =
  | 'green'
  | 'blue'
  | 'purple'
  | 'orange'
  | 'teal'
  | 'pink';

export interface RingConfig {
  label: string;
  categories: ActivityCategory[];
  dailyTarget?: number; // Optional override; defaults to sum of dailyGoals in selected categories
  color: RingColorKey;
}

export interface EnabledModules {
  chessLichess: boolean;
  focusTimer: boolean;
  nightlyCheckin: boolean;
  wellbeing: boolean;
}

export interface AppSettings {
  id: 'app_settings';
  userName: string;
  theme: ThemeMode;
  dailyMinTarget: number;
  weeklyTarget: number;
  nextWeekGrowthPercent: number; // 1 to 5%
  streakRule: StreakRule;
  lichessUsername?: string;
  reminderEnabled?: boolean;
  reminderTime?: string; // Local HH:mm e.g. "22:00"
  interestPresets?: InterestPresetId[];
  onboardingDone?: boolean;
  ringConfig?: [RingConfig, RingConfig];
  enabledModules?: EnabledModules;
  updatedAt: string;
}

export type NavRoute =
  | 'dashboard'
  | 'tracker'
  | 'history'
  | 'analytics'
  | 'reports'
  | 'activities'
  | 'settings';

export interface BackupPayload {
  app: 'RISHI CBE';
  schemaVersion: number;
  exportedAt: string;
  activities: Activity[];
  entries: DailyEntry[];
  settings: AppSettings;
  weeklySummaries?: WeeklySummary[];
  monthlySummaries?: MonthlySummary[];
}

export interface ActivityContribution {
  activityId: string;
  activityName: string;
  type: ActivityType;
  category: ActivityCategory;
  totalCount: number;
  totalPoints: number;
  daysPresent: number;
}

export interface DomainBalanceItem {
  category: ActivityCategory;
  label: string;
  positive: number;
  negative: number;
  net: number;
  share: number; // 0–100% of total absolute point volume
}

export interface ActivityCorrelationItem {
  activityId: string;
  activityName: string;
  type: ActivityType;
  avgWith: number;
  avgWithout: number;
  delta: number; // avgWith - avgWithout
  daysWith: number;
  daysWithout: number;
}

export interface WeeklyPaceBuffer {
  expectedByNow: number;
  buffer: number; // weekScore - expectedByNow
  dailyNeeded: number;
  daysRemaining: number;
}

export interface WeeklyReportData {
  weekStart: string;
  weekEnd: string;
  label: string;
  days: Array<{
    date: string;
    dayLabel: string;
    entry: DailyEntry | null;
    score: number;
    positiveTotal: number;
    negativeTotal: number;
    goalMet: boolean;
    dailyGrowthPercent: number | null;
    dailyDiff: number | null;
  }>;
  totalScore: number;
  positiveTotal: number;
  negativeTotal: number;
  daysLogged: number;
  dailyAverageLogged: number; // avg across logged days
  dailyAverageActiveLogged: number; // avg across non-frozen logged days
  dailyAverageWeek: number; // totalScore / 7
  dailyAveragePace: number; // non-frozen total / elapsed non-frozen days (equals full week on Sunday)
  elapsedActiveDays: number; // elapsed non-frozen days in week (0 for future weeks)
  bestDay: { date: string; score: number } | null;
  worstDay: { date: string; score: number } | null;
  // Key highlight counters requested by spec
  studyBlocks: number;
  problemsSolved: number;
  shortsUploaded: number;
  shortsWorkSessions: number;
  chessPuzzleSessions: number;
  chessPuzzlesTotal: number; // chessPuzzleSessions * 5
  chessReviews: number;
  chessBlunders: number;
  noPhoneDays: number;
  previousWeekScore: number;
  previousWeekLoggedDays: number;
  scoreDiff: number;
  improvementPercent: number | null; // null if previousWeekScore <= 0
  suggestedNextTarget: number;
  nextTargetFormula: string;
  activityBreakdown: ActivityContribution[];
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  completedDaysCount: number;
  frozenDaysCount: number;
  consistencyScore: number; // 0–100 Loop-style exponential smoothing score
  totalLoggedDays: number;
  isTodayCompleted: boolean;
  isTodayLogged: boolean;
}

export type StorageBackend = 'indexeddb' | 'localstorage';
