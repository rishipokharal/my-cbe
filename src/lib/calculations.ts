import type {
  ActivityCategory,
  ActivityContribution,
  ActivityCorrelationItem,
  AppSettings,
  DailyEntry,
  DomainBalanceItem,
  EntryItem,
  MonthlySummary,
  StreakRule,
  StreakStats,
  WeeklyPaceBuffer,
  WeeklyReportData,
  WeeklySummary,
} from '../types/cbe';
import {
  daysBetween,
  formatDayName,
  formatMonthLabel,
  formatWeekRange,
  getLastNDaysKeys,
  getLastNMonthKeys,
  getMonthKey,
  getTodayKey,
  getWeekBounds,
  getWeekDateKeys,
  shiftDateKey,
  shiftWeekStart,
} from './dates.ts';

const CATEGORY_LABEL_MAP: Record<ActivityCategory, string> = {
  study: 'Learning & Work',
  content: 'Creation & Projects',
  chess: 'Hobbies & Health',
  discipline: 'Discipline',
  distraction: 'Distractions',
  custom: 'Custom',
};

/**
 * Pure CBE formula:
 * Negative points already carry negative values.
 * Final CBE Score = Total Positive Points + Total Negative Points
 */
export function calculateEntryTotals(items: EntryItem[]): {
  normalizedItems: EntryItem[];
  positiveTotal: number;
  negativeTotal: number;
  score: number;
} {
  let positiveTotal = 0;
  let negativeTotal = 0;

  const normalizedItems: EntryItem[] = [];

  for (const item of items) {
    if (
      !item ||
      !Number.isFinite(item.count) ||
      item.count <= 0 ||
      !Number.isFinite(item.pointsPerUnit)
    ) {
      continue;
    }

    const count = Math.floor(item.count);
    if (count < 1) continue;

    const signedPoints =
      item.type === 'negative'
        ? -Math.abs(item.pointsPerUnit)
        : Math.abs(item.pointsPerUnit);
    const subtotal = count * signedPoints;
    if (!Number.isFinite(subtotal)) continue;

    if (subtotal >= 0) {
      positiveTotal += subtotal;
    } else {
      negativeTotal += subtotal;
    }

    normalizedItems.push({
      ...item,
      count,
      pointsPerUnit: signedPoints,
      subtotal,
    });
  }

  return {
    normalizedItems,
    positiveTotal,
    negativeTotal,
    score: positiveTotal + negativeTotal,
  };
}

export function isFrozenDay(entry: DailyEntry | undefined | null): boolean {
  return (
    entry?.dayTag === 'rest' ||
    entry?.dayTag === 'exam' ||
    entry?.dayTag === 'sick'
  );
}

export function isDayCompleted(
  entry: DailyEntry | undefined | null,
  dailyMinTarget: number,
  streakRule: StreakRule
): boolean {
  if (!entry) return false;
  if (isFrozenDay(entry)) return false;
  if (streakRule === 'any_entry') return true;
  return entry.score >= dailyMinTarget;
}

export function buildEntriesMap(entries: DailyEntry[]): Map<string, DailyEntry> {
  const map = new Map<string, DailyEntry>();
  for (const entry of entries) {
    map.set(entry.date, entry);
  }
  return map;
}

/**
 * Loop Habit Tracker exponential smoothing score (0–100%).
 * Half-life of 13 days: decay = 0.5^(1/13) ≈ 0.94808.
 * Freeze days (rest/exam/sick) and unlogged today are skipped so they don't unfairly tank the score.
 */
export function calculateLoopConsistencyScore(
  entries: DailyEntry[],
  settings: Pick<AppSettings, 'dailyMinTarget' | 'streakRule'>,
  todayKey: string = getTodayKey()
): number {
  if (entries.length === 0) return 0;

  const map = buildEntriesMap(entries);
  const windowStart = shiftDateKey(todayKey, -89);
  const validDates = entries
    .map((e) => e.date)
    .filter((d) => d <= todayKey)
    .sort();
  if (validDates.length === 0) return 0;

  const startKey = validDates[0] > windowStart ? validDates[0] : windowStart;
  const decay = Math.pow(0.5, 1 / 13);

  let score = 0;
  let cursor = startKey;

  while (cursor <= todayKey) {
    const entry = map.get(cursor);
    if (isFrozenDay(entry)) {
      cursor = shiftDateKey(cursor, 1);
      continue;
    }
    if (cursor === todayKey && !entry) {
      cursor = shiftDateKey(cursor, 1);
      continue;
    }
    const val = isDayCompleted(
      entry,
      settings.dailyMinTarget,
      settings.streakRule
    )
      ? 1
      : 0;
    score = score * decay + val * (1 - decay);
    cursor = shiftDateKey(cursor, 1);
  }

  return Math.round(score * 100);
}

export function calculateStreakStats(
  entries: DailyEntry[],
  settings: Pick<AppSettings, 'dailyMinTarget' | 'streakRule'>,
  todayKey: string = getTodayKey()
): StreakStats {
  const map = buildEntriesMap(entries);
  const completedKeys = entries
    .filter((e) => isDayCompleted(e, settings.dailyMinTarget, settings.streakRule))
    .map((e) => e.date)
    .sort();
  const frozenDaysCount = entries.filter(isFrozenDay).length;

  const todayEntry = map.get(todayKey);
  const isTodayLogged = Boolean(todayEntry);
  const isTodayFrozen = isFrozenDay(todayEntry);
  const isTodayCompleted = isDayCompleted(
    todayEntry,
    settings.dailyMinTarget,
    settings.streakRule
  );

  // Current streak:
  // - Completed today: count back from today.
  // - Frozen today or unlogged today: preserve active streak by checking back from yesterday.
  // - Normal logged today below target: streak resets to 0.
  // Frozen days encountered while walking back are skipped (don't break, don't inflate count).
  let currentStreak = 0;
  let cursor: string | null = null;
  if (isTodayCompleted) {
    cursor = todayKey;
  } else if (!isTodayLogged || isTodayFrozen) {
    cursor = shiftDateKey(todayKey, -1);
  }

  while (cursor) {
    const entry = map.get(cursor);
    if (isFrozenDay(entry)) {
      cursor = shiftDateKey(cursor, -1);
      continue;
    }
    if (isDayCompleted(entry, settings.dailyMinTarget, settings.streakRule)) {
      currentStreak += 1;
      cursor = shiftDateKey(cursor, -1);
    } else {
      break;
    }
  }

  // Longest streak across all history (freeze days bridge gaps without incrementing)
  let longestStreak = 0;
  let running = 0;
  let prevKey: string | null = null;

  for (const dateKey of completedKeys) {
    if (prevKey) {
      let gapCursor = shiftDateKey(prevKey, 1);
      let bridged = true;
      while (gapCursor < dateKey) {
        if (!isFrozenDay(map.get(gapCursor))) {
          bridged = false;
          break;
        }
        gapCursor = shiftDateKey(gapCursor, 1);
      }
      running = bridged ? running + 1 : 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) longestStreak = running;
    prevKey = dateKey;
  }

  return {
    currentStreak,
    longestStreak,
    completedDaysCount: completedKeys.length,
    frozenDaysCount,
    consistencyScore: calculateLoopConsistencyScore(entries, settings, todayKey),
    totalLoggedDays: entries.length,
    isTodayCompleted,
    isTodayLogged,
  };
}

/**
 * Rolling baseline average over the last `windowDays` calendar days,
 * excluding freeze days (rest/exam/sick).
 */
export function calculateDailyGrowthPercent(
  currentScore: number,
  previousScore: number | null | undefined
): number | null {
  if (previousScore === null || previousScore === undefined || previousScore === 0) {
    return null;
  }
  return Number((((currentScore - previousScore) / Math.abs(previousScore)) * 100).toFixed(1));
}

export function calculateCbeRate(
  netScore: number,
  activeHours: number | null | undefined
): number | null {
  if (
    activeHours === null ||
    activeHours === undefined ||
    !Number.isFinite(activeHours) ||
    activeHours <= 0
  ) {
    return null;
  }
  return Number((netScore / activeHours).toFixed(2));
}

export function calculateEfficiencyPercent(
  positiveTotal: number,
  negativeTotal: number
): number | null {
  const wins = Math.max(0, positiveTotal);
  const penalties = Math.abs(negativeTotal);
  const totalVolume = wins + penalties;
  if (!Number.isFinite(totalVolume) || totalVolume <= 0) {
    return null;
  }
  return Number(((wins / totalVolume) * 100).toFixed(1));
}

export function calculateRollingBaseline(
  entries: DailyEntry[],
  windowDays: number = 30,
  todayKey: string = getTodayKey()
): number | null {
  const map = buildEntriesMap(entries);
  const keys = getLastNDaysKeys(windowDays, todayKey);
  let sum = 0;
  let count = 0;
  for (const key of keys) {
    const entry = map.get(key);
    if (entry && !isFrozenDay(entry)) {
      sum += entry.score;
      count += 1;
    }
  }
  if (count === 0) return null;
  return Number((sum / count).toFixed(1));
}

/**
 * Beeminder-style pace buffer for weekly progress.
 */
export function calculateWeeklyPaceBuffer(
  weekScore: number,
  weeklyTarget: number,
  daysElapsed: number
): WeeklyPaceBuffer {
  const clampedElapsed = Math.min(7, Math.max(1, Math.round(daysElapsed)));
  const daysRemaining = Math.max(0, 7 - clampedElapsed);
  const safeTarget = Math.max(0, weeklyTarget);
  const expectedByNow = Number(((safeTarget * clampedElapsed) / 7).toFixed(1));
  const buffer = Number((weekScore - expectedByNow).toFixed(1));
  const deficit = Math.max(0, safeTarget - weekScore);
  const dailyNeeded =
    daysRemaining > 0 ? Math.ceil(deficit / daysRemaining) : Math.ceil(deficit);

  return {
    expectedByNow,
    buffer,
    dailyNeeded,
    daysRemaining,
  };
}

/**
 * Breakdown of points across categories (Study, Content, Chess, Discipline, Distractions, Custom).
 */
export function calculateDomainBalance(
  entries: DailyEntry[]
): DomainBalanceItem[] {
  const byCategory = new Map<
    ActivityCategory,
    { positive: number; negative: number }
  >();

  for (const entry of entries) {
    for (const item of entry.items) {
      const cat = item.category || 'custom';
      const bucket = byCategory.get(cat) ?? { positive: 0, negative: 0 };
      if (item.subtotal >= 0) {
        bucket.positive += item.subtotal;
      } else {
        bucket.negative += item.subtotal;
      }
      byCategory.set(cat, bucket);
    }
  }

  let totalMagnitude = 0;
  for (const { positive, negative } of byCategory.values()) {
    totalMagnitude += positive + Math.abs(negative);
  }

  return Array.from(byCategory.entries())
    .map(([category, { positive, negative }]) => {
      const net = positive + negative;
      const magnitude = positive + Math.abs(negative);
      const share =
        totalMagnitude > 0
          ? Number(((magnitude / totalMagnitude) * 100).toFixed(1))
          : 0;
      return {
        category,
        label: CATEGORY_LABEL_MAP[category] ?? 'Custom',
        positive,
        negative,
        net,
        share,
      };
    })
    .sort((a, b) => Math.abs(b.net) - Math.abs(a.net) || b.positive - a.positive);
}

/**
 * Compares average daily CBE score on non-frozen logged days WITH an activity vs WITHOUT it.
 */
export function calculateActivityCorrelations(
  entries: DailyEntry[]
): ActivityCorrelationItem[] {
  const valid = entries.filter((e) => !isFrozenDay(e));
  if (valid.length < 2) return [];

  const metaById = new Map<
    string,
    { activityName: string; type: EntryItem['type'] }
  >();
  for (const entry of valid) {
    for (const item of entry.items) {
      if (item.count > 0 && !metaById.has(item.activityId)) {
        metaById.set(item.activityId, {
          activityName: item.activityName,
          type: item.type,
        });
      }
    }
  }

  const results: ActivityCorrelationItem[] = [];

  for (const [activityId, meta] of metaById.entries()) {
    let sumWith = 0;
    let daysWith = 0;
    let sumWithout = 0;
    let daysWithout = 0;

    for (const entry of valid) {
      const present = entry.items.some(
        (it) => it.activityId === activityId && it.count > 0
      );
      if (present) {
        sumWith += entry.score;
        daysWith += 1;
      } else {
        sumWithout += entry.score;
        daysWithout += 1;
      }
    }

    if (daysWith === 0 || daysWithout === 0) continue;

    const avgWith = Number((sumWith / daysWith).toFixed(1));
    const avgWithout = Number((sumWithout / daysWithout).toFixed(1));
    const delta = Number((avgWith - avgWithout).toFixed(1));

    results.push({
      activityId,
      activityName: meta.activityName,
      type: meta.type,
      avgWith,
      avgWithout,
      delta,
      daysWith,
      daysWithout,
    });
  }

  return results.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}

/**
 * Returns number of days since `activityId` was last logged on or before `todayKey`.
 * Returns `null` if it has never been logged.
 */
export function getDaysSinceLastActivity(
  entries: DailyEntry[],
  activityId: string,
  todayKey: string = getTodayKey()
): number | null {
  let latest: string | null = null;
  for (const entry of entries) {
    if (entry.date > todayKey) continue;
    if (entry.items.some((it) => it.activityId === activityId && it.count > 0)) {
      if (!latest || entry.date > latest) {
        latest = entry.date;
      }
    }
  }
  if (!latest) return null;
  return daysBetween(latest, todayKey);
}

export function calculateImprovementPercent(
  current: number,
  previous: number
): number | null {
  if (previous <= 0) return null;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

export function calculateNextWeekTarget(
  referenceScore: number,
  growthPercent: number,
  dailyMinTarget: number
): { target: number; formula: string } {
  const pct = Math.min(5, Math.max(1, Math.round(growthPercent)));
  if (referenceScore <= 0) {
    const baseline = Math.max(dailyMinTarget * 7, 7);
    return {
      target: baseline,
      formula: `Baseline: ${dailyMinTarget} daily min × 7 days = ${baseline} pts`,
    };
  }
  const raw = referenceScore * (1 + pct / 100);
  const target = Math.ceil(raw);
  return {
    target,
    formula: `⌈${referenceScore} × (1 + ${pct}%)⌉ = ⌈${raw.toFixed(2)}⌉ = ${target} pts`,
  };
}

export function findBestAndWorstDay(entries: DailyEntry[]): {
  bestDay: { date: string; score: number } | null;
  worstDay: { date: string; score: number } | null;
} {
  if (entries.length === 0) {
    return { bestDay: null, worstDay: null };
  }
  let best = entries[0];
  let worst = entries[0];
  for (const entry of entries) {
    if (
      entry.score > best.score ||
      (entry.score === best.score && entry.date > best.date)
    ) {
      best = entry;
    }
    if (
      entry.score < worst.score ||
      (entry.score === worst.score && entry.date > worst.date)
    ) {
      worst = entry;
    }
  }
  return {
    bestDay: { date: best.date, score: best.score },
    worstDay: { date: worst.date, score: worst.score },
  };
}

export function aggregateActivityContributions(
  entries: DailyEntry[]
): ActivityContribution[] {
  const byId = new Map<string, ActivityContribution>();

  for (const entry of entries) {
    const seenInDay = new Set<string>();
    for (const item of entry.items) {
      const existing = byId.get(item.activityId);
      if (existing) {
        existing.totalCount += item.count;
        existing.totalPoints += item.subtotal;
        if (!seenInDay.has(item.activityId)) {
          existing.daysPresent += 1;
          seenInDay.add(item.activityId);
        }
      } else {
        byId.set(item.activityId, {
          activityId: item.activityId,
          activityName: item.activityName,
          type: item.type,
          category: item.category,
          totalCount: item.count,
          totalPoints: item.subtotal,
          daysPresent: 1,
        });
        seenInDay.add(item.activityId);
      }
    }
  }

  return Array.from(byId.values()).sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    return a.activityName.localeCompare(b.activityName);
  });
}

export function buildWeeklyReport(
  entries: DailyEntry[],
  weekStartKey: string,
  settings: Pick<
    AppSettings,
    'dailyMinTarget' | 'nextWeekGrowthPercent' | 'streakRule'
  >,
  todayKey: string = getTodayKey()
): WeeklyReportData {
  const map = buildEntriesMap(entries);
  const dateKeys = getWeekDateKeys(weekStartKey);
  const weekEnd = dateKeys[6];

  const weekEntries: DailyEntry[] = [];
  let totalScore = 0;
  let positiveTotal = 0;
  let negativeTotal = 0;

  let studyBlocks = 0;
  let problemsSolved = 0;
  let shortsUploaded = 0;
  let shortsWorkSessions = 0;
  let chessPuzzleSessions = 0;
  let chessReviews = 0;
  let chessBlunders = 0;
  let noPhoneDays = 0;

  const days = dateKeys.map((date) => {
    const entry = map.get(date) ?? null;
    if (entry) {
      weekEntries.push(entry);
      totalScore += entry.score;
      positiveTotal += entry.positiveTotal;
      negativeTotal += entry.negativeTotal;

      for (const item of entry.items) {
        const tag = item.metricTag;
        const nameLower = item.activityName.toLowerCase();

        if (tag === 'study_blocks' || item.activityId === 'pos-study-block') {
          studyBlocks += item.count;
        } else if (
          tag === 'problems_solved' ||
          item.activityId === 'pos-practice-problem'
        ) {
          problemsSolved += item.count;
        } else if (
          tag === 'shorts_uploaded' ||
          item.activityId === 'pos-short-upload'
        ) {
          shortsUploaded += item.count;
        } else if (
          tag === 'shorts_work' ||
          item.activityId === 'pos-short-work'
        ) {
          shortsWorkSessions += item.count;
        } else if (
          tag === 'chess_puzzles' ||
          item.activityId === 'pos-chess-puzzles'
        ) {
          chessPuzzleSessions += item.count;
        } else if (
          tag === 'chess_reviews' ||
          item.activityId === 'pos-chess-review'
        ) {
          chessReviews += item.count;
        } else if (
          tag === 'chess_blunders' ||
          item.activityId === 'neg-chess-blunder'
        ) {
          chessBlunders += item.count;
        } else if (tag === 'no_phone' || item.activityId === 'pos-no-phone') {
          noPhoneDays += item.count;
        } else if (nameLower.includes('study/coding block')) {
          studyBlocks += item.count;
        }
      }
    }

    const prevDate = shiftDateKey(date, -1);
    const prevEntry = map.get(prevDate) ?? null;
    const dailyDiff = entry && prevEntry ? entry.score - prevEntry.score : null;
    const dailyGrowthPercent =
      entry && prevEntry
        ? calculateDailyGrowthPercent(entry.score, prevEntry.score)
        : null;

    return {
      date,
      dayLabel: formatDayName(date),
      entry,
      score: entry?.score ?? 0,
      positiveTotal: entry?.positiveTotal ?? 0,
      negativeTotal: entry?.negativeTotal ?? 0,
      goalMet: isDayCompleted(entry, settings.dailyMinTarget, settings.streakRule),
      dailyGrowthPercent,
      dailyDiff,
    };
  });

  // Previous week
  const prevWeekStart = shiftWeekStart(weekStartKey, -1);
  const prevWeekKeys = getWeekDateKeys(prevWeekStart);
  let previousWeekScore = 0;
  let previousWeekLoggedDays = 0;
  for (const dk of prevWeekKeys) {
    const e = map.get(dk);
    if (e) {
      previousWeekScore += e.score;
      previousWeekLoggedDays += 1;
    }
  }

  const daysLogged = weekEntries.length;
  const activeLoggedEntries = weekEntries.filter((e) => !isFrozenDay(e));
  const activeTotalScore = activeLoggedEntries.reduce((sum, e) => sum + e.score, 0);
  const dailyAverageLogged =
    daysLogged > 0 ? Number((totalScore / daysLogged).toFixed(1)) : 0;
  const dailyAverageActiveLogged =
    activeLoggedEntries.length > 0
      ? Number((activeTotalScore / activeLoggedEntries.length).toFixed(1))
      : 0;
  const dailyAverageWeek = Number((totalScore / 7).toFixed(1));

  // Elapsed-Day Pace Average (Mon -> today, skipping Rest/Exam/Sick freeze days).
  // Automatically equals full-week active average on Sunday or for completed past weeks.
  let elapsedActiveDays = 0;
  if (weekStartKey <= todayKey) {
    const cutoff = weekEnd < todayKey ? weekEnd : todayKey;
    for (const dk of dateKeys) {
      if (dk > cutoff) break;
      const entry = map.get(dk);
      if (isFrozenDay(entry)) continue;
      elapsedActiveDays += 1;
    }
  }
  const dailyAveragePace =
    elapsedActiveDays > 0
      ? Number((activeTotalScore / elapsedActiveDays).toFixed(1))
      : 0;
  const { bestDay, worstDay } = findBestAndWorstDay(weekEntries);
  const scoreDiff = totalScore - previousWeekScore;
  const improvementPercent =
    previousWeekLoggedDays > 0
      ? calculateImprovementPercent(totalScore, previousWeekScore)
      : null;
  const nextTarget = calculateNextWeekTarget(
    totalScore,
    settings.nextWeekGrowthPercent,
    settings.dailyMinTarget
  );

  return {
    weekStart: weekStartKey,
    weekEnd,
    label: formatWeekRange(weekStartKey, weekEnd),
    days,
    totalScore,
    positiveTotal,
    negativeTotal,
    daysLogged,
    dailyAverageLogged,
    dailyAverageActiveLogged,
    dailyAverageWeek,
    dailyAveragePace,
    elapsedActiveDays,
    bestDay,
    worstDay,
    studyBlocks,
    problemsSolved,
    shortsUploaded,
    shortsWorkSessions,
    chessPuzzleSessions,
    chessPuzzlesTotal: chessPuzzleSessions * 5,
    chessReviews,
    chessBlunders,
    noPhoneDays,
    previousWeekScore,
    previousWeekLoggedDays,
    scoreDiff,
    improvementPercent,
    suggestedNextTarget: nextTarget.target,
    nextTargetFormula: nextTarget.formula,
    activityBreakdown: aggregateActivityContributions(weekEntries),
  };
}

export function computeWeeklySummaries(entries: DailyEntry[]): WeeklySummary[] {
  const grouped = new Map<string, DailyEntry[]>();
  for (const entry of entries) {
    const { weekStart } = getWeekBounds(entry.date);
    const arr = grouped.get(weekStart) ?? [];
    arr.push(entry);
    grouped.set(weekStart, arr);
  }
  const now = new Date().toISOString();
  return Array.from(grouped.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([weekStart, list]) => {
      const { weekEnd } = getWeekBounds(weekStart);
      const totalScore = list.reduce((sum, e) => sum + e.score, 0);
      const positiveTotal = list.reduce((sum, e) => sum + e.positiveTotal, 0);
      const negativeTotal = list.reduce((sum, e) => sum + e.negativeTotal, 0);
      const { bestDay, worstDay } = findBestAndWorstDay(list);
      return {
        weekStart,
        weekEnd,
        totalScore,
        positiveTotal,
        negativeTotal,
        daysLogged: list.length,
        dailyAverageLogged: Number((totalScore / list.length).toFixed(1)),
        bestDay,
        worstDay,
        updatedAt: now,
      };
    });
}

export function computeMonthlySummaries(entries: DailyEntry[]): MonthlySummary[] {
  const grouped = new Map<string, DailyEntry[]>();
  for (const entry of entries) {
    const monthKey = getMonthKey(entry.date);
    const arr = grouped.get(monthKey) ?? [];
    arr.push(entry);
    grouped.set(monthKey, arr);
  }
  const now = new Date().toISOString();
  return Array.from(grouped.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([monthKey, list]) => {
      const totalScore = list.reduce((sum, e) => sum + e.score, 0);
      const positiveTotal = list.reduce((sum, e) => sum + e.positiveTotal, 0);
      const negativeTotal = list.reduce((sum, e) => sum + e.negativeTotal, 0);
      const { bestDay, worstDay } = findBestAndWorstDay(list);
      return {
        monthKey,
        totalScore,
        positiveTotal,
        negativeTotal,
        daysLogged: list.length,
        dailyAverageLogged: Number((totalScore / list.length).toFixed(1)),
        bestDay,
        worstDay,
        updatedAt: now,
      };
    });
}

export function buildAnalyticsSeries(
  entries: DailyEntry[],
  rangeDays: 7 | 30 | 90,
  todayKey: string = getTodayKey()
) {
  const map = buildEntriesMap(entries);
  const dateKeys = getLastNDaysKeys(rangeDays, todayKey);
  const rangeEntries: DailyEntry[] = [];

  const dailySeries = dateKeys.map((date) => {
    const entry = map.get(date) ?? null;
    if (entry) rangeEntries.push(entry);
    return {
      date,
      label: date.slice(5), // MM-DD
      score: entry?.score ?? 0,
      hasEntry: Boolean(entry),
      positiveTotal: entry?.positiveTotal ?? 0,
      negativeTotal: entry?.negativeTotal ?? 0,
      negativeMagnitude: Math.abs(entry?.negativeTotal ?? 0),
    };
  });

  // Previous equivalent window for comparison
  const prevEnd = shiftDateKey(dateKeys[0], -1);
  const prevKeys = getLastNDaysKeys(rangeDays, prevEnd);
  let prevTotal = 0;
  let prevLogged = 0;
  for (const dk of prevKeys) {
    const e = map.get(dk);
    if (e) {
      prevTotal += e.score;
      prevLogged += 1;
    }
  }

  // Weekly bars covering at least the range
  const weekCount = rangeDays === 7 ? 4 : rangeDays === 30 ? 6 : 13;
  const currentWeekStart = getWeekBounds(todayKey).weekStart;
  const weeklySeries = [];
  for (let i = weekCount - 1; i >= 0; i--) {
    const ws = shiftWeekStart(currentWeekStart, -i);
    const keys = getWeekDateKeys(ws);
    let score = 0;
    let positiveTotal = 0;
    let negativeTotal = 0;
    let daysLogged = 0;
    for (const dk of keys) {
      const e = map.get(dk);
      if (e) {
        score += e.score;
        positiveTotal += e.positiveTotal;
        negativeTotal += e.negativeTotal;
        daysLogged += 1;
      }
    }
    weeklySeries.push({
      weekStart: ws,
      label: ws.slice(5), // MM-DD
      rangeLabel: formatWeekRange(ws, keys[6]),
      score,
      positiveTotal,
      negativeTotal,
      daysLogged,
      average: daysLogged > 0 ? Number((score / daysLogged).toFixed(1)) : 0,
    });
  }

  // Monthly bars (last 6 months for readability)
  const monthKeys = getLastNMonthKeys(6, todayKey);
  const monthlySummaries = computeMonthlySummaries(entries);
  const monthMap = new Map(monthlySummaries.map((m) => [m.monthKey, m]));
  const monthlySeries = monthKeys.map((mk) => {
    const summary = monthMap.get(mk);
    return {
      monthKey: mk,
      label: formatMonthLabel(mk),
      score: summary?.totalScore ?? 0,
      positiveTotal: summary?.positiveTotal ?? 0,
      negativeTotal: summary?.negativeTotal ?? 0,
      daysLogged: summary?.daysLogged ?? 0,
      average: summary?.dailyAverageLogged ?? 0,
    };
  });

  const totalScore = rangeEntries.reduce((sum, e) => sum + e.score, 0);
  const totalPositive = rangeEntries.reduce((sum, e) => sum + e.positiveTotal, 0);
  const totalNegative = rangeEntries.reduce((sum, e) => sum + e.negativeTotal, 0);
  const averageScore =
    rangeEntries.length > 0
      ? Number((totalScore / rangeEntries.length).toFixed(1))
      : 0;
  const { bestDay, worstDay } = findBestAndWorstDay(rangeEntries);
  const improvementPercent =
    prevLogged > 0 ? calculateImprovementPercent(totalScore, prevTotal) : null;

  return {
    dailySeries,
    weeklySeries,
    monthlySeries,
    rangeEntries,
    totalScore,
    totalPositive,
    totalNegative,
    daysLogged: rangeEntries.length,
    averageScore,
    bestDay,
    worstDay,
    prevTotal,
    prevLogged,
    improvementPercent,
    activityContributions: aggregateActivityContributions(rangeEntries),
  };
}
