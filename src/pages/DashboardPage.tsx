import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity as ActivityIcon,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  Copy,
  Flame,
  Moon,
  Pencil,
  PencilLine,
  Plus,
  Puzzle,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Target,
  Timer,
  TrendingDown,
  TrendingUp,
  Trophy,
  Video,
  X,
} from 'lucide-react';
import { useCBE } from '../context/CBEContext';
import type { ActivityCategory } from '../types/cbe';
import {
  buildWeeklyReport,
  calculateCbeRate,
  calculateDailyGrowthPercent,
  calculateEfficiencyPercent,
  calculateRollingBaseline,
  calculateWeeklyPaceBuffer,
  findBestAndWorstDay,
} from '../lib/calculations';
import {
  daysBetween,
  formatFullDate,
  formatShortDate,
  getWeekBounds,
  shiftDateKey,
} from '../lib/dates';
import {
  DAY_TAG_LABELS,
  RING_COLOR_PRESETS,
  normalizeRingConfig,
} from '../lib/defaults';
import { playRingsClosedFeedback, playTapFeedback } from '../lib/feedback';
import { cn } from '../lib/cn';
import { ActivityRings, type RingMetric } from '../components/ui/ActivityRings';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { GoalsModal } from '../components/ui/GoalsModal';

function formatSigned(n: number) {
  return n > 0 ? `+${n}` : String(n);
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const CATEGORY_STYLE: Record<
  ActivityCategory,
  {
    color: string;
    soft: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  study: {
    color: 'var(--cat-study)',
    soft: 'var(--cat-study-soft)',
    icon: BookOpen,
  },
  content: {
    color: 'var(--cat-content)',
    soft: 'var(--cat-content-soft)',
    icon: Video,
  },
  chess: {
    color: 'var(--cat-chess)',
    soft: 'var(--cat-chess-soft)',
    icon: Puzzle,
  },
  discipline: {
    color: 'var(--cat-discipline)',
    soft: 'var(--cat-discipline-soft)',
    icon: ShieldCheck,
  },
  distraction: {
    color: 'var(--negative)',
    soft: 'var(--negative-soft)',
    icon: TrendingDown,
  },
  custom: {
    color: 'var(--positive)',
    soft: 'var(--positive-soft)',
    icon: ActivityIcon,
  },
};

export interface DashboardPageProps {
  onOpenFocusTimer?: () => void;
  onOpenShutdown?: () => void;
  onOpenPersonalize?: () => void;
}

interface WeeklyChartDatum {
  name: string;
  date: string;
  score: number;
  hasEntry: boolean;
  positive: number;
  negative: number;
  goalMet: boolean;
  isFrozen: boolean;
}

export function DashboardPage({
  onOpenFocusTimer,
  onOpenShutdown,
  onOpenPersonalize,
}: DashboardPageProps = {}) {
  const {
    todayKey,
    entries,
    entriesMap,
    activeActivities,
    settings,
    streakStats,
    openTrackerForDate,
    setRoute,
    quickIncrementActivity,
    copyFromDate,
    updateSettings,
  } = useCBE();

  const [goalsOpen, setGoalsOpen] = useState(false);
  const [incrementingId, setIncrementingId] = useState<string | null>(null);
  const [copyingYesterday, setCopyingYesterday] = useState(false);
  const [ringsCelebrate, setRingsCelebrate] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(settings.userName);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const cancelRenameRef = useRef(false);
  const prevClosedCountRef = useRef<number | null>(null);

  useEffect(() => {
    if (editingName) {
      nameInputRef.current?.focus();
      nameInputRef.current?.select();
    }
  }, [editingName]);

  const startRename = useCallback(() => {
    cancelRenameRef.current = false;
    setNameDraft(settings.userName);
    setEditingName(true);
  }, [settings.userName]);

  const cancelRename = useCallback(() => {
    cancelRenameRef.current = false;
    setNameDraft(settings.userName);
    setEditingName(false);
  }, [settings.userName]);

  const commitRename = useCallback(async () => {
    const trimmed = nameDraft.trim().slice(0, 40);
    setEditingName(false);
    if (!trimmed || trimmed === settings.userName) {
      setNameDraft(settings.userName);
      return;
    }
    await updateSettings({ userName: trimmed });
  }, [nameDraft, settings.userName, updateSettings]);

  const todayEntry = entriesMap.get(todayKey) ?? null;
  const yesterdayKey = useMemo(() => shiftDateKey(todayKey, -1), [todayKey]);
  const yesterdayEntry = entriesMap.get(yesterdayKey) ?? null;
  const dailyGrowth = useMemo(() => {
    if (!todayEntry || !yesterdayEntry) return null;
    return {
      pct: calculateDailyGrowthPercent(todayEntry.score, yesterdayEntry.score),
      diff: todayEntry.score - yesterdayEntry.score,
    };
  }, [todayEntry, yesterdayEntry]);
  const currentWeekBounds = useMemo(() => getWeekBounds(todayKey), [todayKey]);

  const weekReport = useMemo(
    () => buildWeeklyReport(entries, currentWeekBounds.weekStart, settings, todayKey),
    [entries, currentWeekBounds.weekStart, settings, todayKey]
  );

  const daysElapsedInWeek = useMemo(() => {
    const raw = daysBetween(currentWeekBounds.weekStart, todayKey) + 1;
    return Math.min(7, Math.max(1, raw));
  }, [currentWeekBounds.weekStart, todayKey]);

  const paceBuffer = useMemo(
    () =>
      calculateWeeklyPaceBuffer(
        weekReport.totalScore,
        settings.weeklyTarget,
        daysElapsedInWeek
      ),
    [weekReport.totalScore, settings.weeklyTarget, daysElapsedInWeek]
  );

  const rollingBaseline = useMemo(
    () => calculateRollingBaseline(entries, 30, todayKey),
    [entries, todayKey]
  );

  const { bestDay: allTimeBest } = useMemo(
    () => findBestAndWorstDay(entries),
    [entries]
  );

  const weeklyProgressPct = useMemo(
    () =>
      Math.min(
        100,
        Math.max(
          0,
          Math.round(
            (weekReport.totalScore / Math.max(1, settings.weeklyTarget)) * 100
          )
        )
      ),
    [weekReport.totalScore, settings.weeklyTarget]
  );

  const weekGoalCompletionPct = useMemo(() => {
    const daysUpToToday = weekReport.days.filter((d) => d.date <= todayKey);
    const denominator = Math.max(1, daysUpToToday.length);
    const metCount = daysUpToToday.filter((d) => d.goalMet).length;
    return Math.round((metCount / denominator) * 100);
  }, [weekReport.days, todayKey]);

  const dailyGoalItems = useMemo(() => {
    const countByActivity = new Map<string, number>();
    if (todayEntry) {
      for (const it of todayEntry.items) {
        countByActivity.set(
          it.activityId,
          (countByActivity.get(it.activityId) ?? 0) + it.count
        );
      }
    }
    return activeActivities
      .filter((a) => a.type === 'positive' && a.dailyGoal && a.dailyGoal > 0)
      .map((a) => {
        const current = countByActivity.get(a.id) ?? 0;
        const target = a.dailyGoal!;
        const pct = Math.min(100, Math.round((current / target) * 100));
        return { activity: a, current, target, pct };
      });
  }, [activeActivities, todayEntry]);

  // Apple Fitness 3-Ring Telemetry: Ring 1 is universal CBE Average; Rings 2 & 3 are user-customizable
  const activityRingsData = useMemo<[RingMetric, RingMetric, RingMetric]>(() => {
    const [ring2Cfg, ring3Cfg] = normalizeRingConfig(settings.ringConfig);

    const buildCustomRing = (
      id: string,
      cfg: typeof ring2Cfg
    ): RingMetric => {
      const catSet = new Set(cfg.categories);
      let count = 0;
      if (todayEntry) {
        for (const item of todayEntry.items) {
          if (item.type === 'positive' && catSet.has(item.category)) {
            count += item.count;
          }
        }
      }
      const computedGoal = activeActivities
        .filter(
          (a) =>
            a.type === 'positive' &&
            catSet.has(a.category) &&
            a.dailyGoal &&
            a.dailyGoal > 0
        )
        .reduce((sum, a) => sum + (a.dailyGoal ?? 0), 0);
      const target = Math.max(1, cfg.dailyTarget ?? (computedGoal || 4));
      const palette = RING_COLOR_PRESETS[cfg.color] ?? RING_COLOR_PRESETS.blue;
      return {
        id,
        label: cfg.label,
        value: count,
        target,
        displayValue: String(count),
        unit: 'units',
        colorFrom: palette.from,
        colorTo: palette.to,
        trackColor: palette.track,
      };
    };

    return [
      {
        id: 'cbe',
        label: 'CBE Average',
        value: weekReport.dailyAveragePace,
        target: settings.dailyMinTarget,
        displayValue:
          weekReport.daysLogged > 0
            ? String(weekReport.dailyAveragePace)
            : '0',
        unit: 'avg',
        colorFrom: weekReport.dailyAveragePace < 0 ? '#ff453a' : '#30d158',
        colorTo: weekReport.dailyAveragePace < 0 ? '#ff6961' : '#92e82a',
        trackColor:
          weekReport.dailyAveragePace < 0
            ? 'rgba(255, 69, 58, 0.2)'
            : 'rgba(48, 209, 88, 0.2)',
        isNegative: weekReport.dailyAveragePace < 0,
      },
      buildCustomRing('pillar-1', ring2Cfg),
      buildCustomRing('pillar-2', ring3Cfg),
    ];
  }, [
    activeActivities,
    settings.dailyMinTarget,
    settings.ringConfig,
    todayEntry,
    weekReport.dailyAveragePace,
    weekReport.daysLogged,
  ]);

  const chartData = useMemo<WeeklyChartDatum[]>(
    () =>
      weekReport.days.map((d) => ({
        name: d.dayLabel,
        date: d.date,
        score: d.score,
        hasEntry: Boolean(d.entry),
        positive: d.positiveTotal,
        negative: d.negativeTotal,
        goalMet: d.goalMet,
        isFrozen: Boolean(d.entry?.dayTag && d.entry.dayTag !== 'normal'),
      })),
    [weekReport.days]
  );

  const isEarlyWeekPartialComparison =
    weekReport.previousWeekLoggedDays > 0 &&
    daysElapsedInWeek < 7 &&
    weekReport.daysLogged < weekReport.previousWeekLoggedDays;

  const imp = useMemo(() => {
    if (weekReport.previousWeekLoggedDays === 0) {
      return {
        text: 'No prior week',
        variant: 'neutral' as const,
        kpiValue: '—',
        kpiSub: 'Needs previous week',
      };
    }
    if (isEarlyWeekPartialComparison) {
      const prevAvg = Number(
        (
          weekReport.previousWeekScore / weekReport.previousWeekLoggedDays
        ).toFixed(1)
      );
      if (weekReport.daysLogged === 0) {
        return {
          text: `Early week • 0/7 logged`,
          variant: 'neutral' as const,
          kpiValue: 'Early week',
          kpiSub: `Prev avg ${prevAvg}/d`,
        };
      }
      const avgDiff = Number(
        (weekReport.dailyAverageLogged - prevAvg).toFixed(1)
      );
      return {
        text: `Early week • ${weekReport.daysLogged}/7`,
        variant: 'neutral' as const,
        kpiValue: `${formatSigned(avgDiff)}/d`,
        kpiSub: `vs ${prevAvg}/d prev (${weekReport.daysLogged}/7 logged)`,
      };
    }
    if (weekReport.improvementPercent === null) {
      const diff = weekReport.scoreDiff;
      return {
        text: `${formatSigned(diff)} pts vs prev`,
        variant: diff >= 0 ? ('positive' as const) : ('negative' as const),
        kpiValue: `${formatSigned(diff)} pts`,
        kpiSub: `vs prev (${formatSigned(weekReport.previousWeekScore)})`,
      };
    }
    const pct = weekReport.improvementPercent;
    return {
      text: `${pct > 0 ? '+' : ''}${pct}%`,
      variant:
        pct > 0
          ? ('positive' as const)
          : pct < 0
            ? ('negative' as const)
            : ('neutral' as const),
      kpiValue: `${pct > 0 ? '+' : ''}${pct}%`,
      kpiSub: `vs prev (${formatSigned(weekReport.previousWeekScore)})`,
    };
  }, [weekReport, isEarlyWeekPartialComparison]);

  // Whoop / Oura style readiness badge from Loop Consistency Score
  const readiness = useMemo(() => {
    const score = streakStats.consistencyScore;
    if (entries.length === 0) {
      return { label: 'READY', tone: 'neutral' as const, color: 'var(--cat-study)' };
    }
    if (score >= 75) {
      return { label: 'PEAK', tone: 'positive' as const, color: 'var(--positive)' };
    }
    if (score >= 45) {
      return { label: 'BUILDING', tone: 'amber' as const, color: 'var(--amber)' };
    }
    return { label: 'RECOVERY', tone: 'negative' as const, color: 'var(--negative)' };
  }, [entries.length, streakStats.consistencyScore]);

  const paceBannerText = useMemo(() => {
    const remainingTarget = settings.weeklyTarget - weekReport.totalScore;
    if (remainingTarget <= 0) {
      return {
        tone: 'positive' as const,
        headline: `Target hit (${formatSigned(weekReport.totalScore)} / ${settings.weeklyTarget})`,
        detail:
          paceBuffer.buffer > 0
            ? `${formatSigned(paceBuffer.buffer)} pts ahead of pace`
            : 'Weekly goal secured',
      };
    }
    if (paceBuffer.buffer >= 0) {
      return {
        tone: 'positive' as const,
        headline: `${formatSigned(paceBuffer.buffer)} pts ahead of pace`,
        detail:
          paceBuffer.daysRemaining > 0
            ? `Need ${paceBuffer.dailyNeeded} pts/day (${paceBuffer.daysRemaining}d left)`
            : `${remainingTarget} pts left today`,
      };
    }
    return {
      tone: 'amber' as const,
      headline: `${Math.abs(paceBuffer.buffer)} pts behind pace`,
      detail:
        paceBuffer.daysRemaining > 0
          ? `Need ${paceBuffer.dailyNeeded} pts/day (${paceBuffer.daysRemaining}d left)`
          : `Need ${remainingTarget} pts today`,
    };
  }, [paceBuffer, settings.weeklyTarget, weekReport.totalScore]);

  const handleQuickAdjust = useCallback(
    async (activityId: string, delta: number) => {
      if (incrementingId) return;
      playTapFeedback();
      setIncrementingId(activityId);
      try {
        await quickIncrementActivity(activityId, delta, todayKey);
      } finally {
        setIncrementingId(null);
      }
    },
    [incrementingId, quickIncrementActivity, todayKey]
  );

  // Celebratory pulse & chime when all 3 Activity Rings close
  useEffect(() => {
    const closedCount = activityRingsData.filter(
      (r) => !r.isNegative && r.value >= Math.max(1, r.target)
    ).length;
    if (prevClosedCountRef.current !== null && prevClosedCountRef.current < 3 && closedCount === 3) {
      playRingsClosedFeedback();
      setRingsCelebrate(true);
      const t = window.setTimeout(() => setRingsCelebrate(false), 1800);
      prevClosedCountRef.current = closedCount;
      return () => window.clearTimeout(t);
    }
    prevClosedCountRef.current = closedCount;
  }, [activityRingsData]);

  const handleCopyYesterday = useCallback(async () => {
    if (copyingYesterday || !yesterdayEntry) return;
    setCopyingYesterday(true);
    try {
      await copyFromDate(yesterdayKey, todayKey);
    } finally {
      setCopyingYesterday(false);
    }
  }, [copyFromDate, copyingYesterday, todayKey, yesterdayEntry, yesterdayKey]);

  const handleOpenBestDay = useMemo(
    () =>
      allTimeBest ? () => openTrackerForDate(allTimeBest.date) : undefined,
    [allTimeBest, openTrackerForDate]
  );

  const posVal = todayEntry?.positiveTotal ?? 0;
  const negAbs = Math.abs(todayEntry?.negativeTotal ?? 0);
  const efficiencyPct = calculateEfficiencyPercent(
    posVal,
    todayEntry?.negativeTotal ?? 0
  );
  const todayCbeRate = calculateCbeRate(
    todayEntry?.score ?? 0,
    todayEntry?.plannedHours
  );
  const posRatio = efficiencyPct !== null ? Math.round(efficiencyPct) : 0;

  return (
    <div className="space-y-5">
      {/* APPLE HEALTH "SUMMARY" HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-0.5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--text-muted)]">
            {formatFullDate(todayKey)}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl text-[var(--text-primary)] mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <span>{getTimeGreeting()},</span>
            {editingName ? (
              <span className="inline-flex items-center gap-1.5">
                <input
                  ref={nameInputRef}
                  type="text"
                  value={nameDraft}
                  maxLength={40}
                  aria-label="Edit display name"
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void commitRename();
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      cancelRename();
                    }
                  }}
                  onBlur={() => {
                    if (cancelRenameRef.current) {
                      cancelRenameRef.current = false;
                      return;
                    }
                    void commitRename();
                  }}
                  className="w-44 sm:w-56 h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--positive-border)] text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--positive)]/40"
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void commitRename()}
                  aria-label="Save display name"
                  className="w-9 h-9 rounded-xl bg-[var(--positive-soft)] border border-[var(--positive-border)] text-[var(--positive)] flex items-center justify-center hover:brightness-110 transition-all cursor-pointer shrink-0"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => {
                    cancelRenameRef.current = true;
                    e.preventDefault();
                  }}
                  onClick={cancelRename}
                  aria-label="Cancel renaming"
                  className="w-9 h-9 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={startRename}
                title="Click to rename"
                aria-label={`Display name: ${settings.userName}. Click to rename.`}
                className="group inline-flex items-center gap-1.5 rounded-lg -mx-1 px-1 hover:bg-[var(--bg-elevated)]/70 focus-visible:outline-2 focus-visible:outline-[var(--positive)] transition-colors cursor-pointer"
              >
                <span>{settings.userName}</span>
                <Pencil
                  className="w-3.5 h-3.5 text-[var(--text-muted)] opacity-50 sm:opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity shrink-0"
                  aria-hidden="true"
                />
              </button>
            )}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenFocusTimer && (
            <Button variant="secondary" size="sm" onClick={onOpenFocusTimer}>
              <Timer className="w-3.5 h-3.5 text-[var(--cat-study)]" />
              Focus Timer
            </Button>
          )}
          {onOpenShutdown && (
            <Button variant="secondary" size="sm" onClick={onOpenShutdown}>
              <Moon className="w-3.5 h-3.5 text-[var(--cat-chess)]" />
              Nightly Check-in
            </Button>
          )}
          {!todayEntry && yesterdayEntry && yesterdayEntry.items.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={handleCopyYesterday}
              disabled={copyingYesterday}
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Yesterday
            </Button>
          )}
        </div>
      </div>

      {/* HERO BENTO ROW: Apple Fitness Activity Rings + Whoop/Oura Vitals Stack */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Concentric Activity Rings Bento Card */}
        <div className="lg:col-span-7 surface-card p-5 sm:p-6 relative overflow-hidden flex flex-col justify-between">
          <div
            aria-hidden="true"
            className="ambient-glow"
            style={{
              background:
                todayEntry && todayEntry.score < 0
                  ? 'radial-gradient(circle, #ff453a 0%, transparent 70%)'
                  : 'radial-gradient(circle, #30d158 0%, transparent 70%)',
            }}
          />

          <div className="relative flex items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold tracking-tight">
                Activity Rings
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {todayEntry
                  ? `${todayEntry.items.length} activity ${todayEntry.items.length === 1 ? 'entry' : 'entries'} logged today`
                  : 'Close your three daily rings tonight'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {todayEntry?.dayTag && todayEntry.dayTag !== 'normal' && (
                <Badge variant="neutral">
                  <ShieldCheck className="w-3 h-3 text-[var(--cat-study)]" />
                  {DAY_TAG_LABELS[todayEntry.dayTag]}
                </Badge>
              )}
              <button
                type="button"
                onClick={() => setGoalsOpen(true)}
                aria-label="Customize activity rings and goals"
                title="Customize rings & goals"
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span className="hidden sm:inline">Customize</span>
              </button>
            </div>
          </div>

          <div className="relative flex flex-col sm:flex-row items-center gap-6 sm:gap-8">
            <ActivityRings
              rings={activityRingsData}
              size={204}
              className={ringsCelebrate ? 'animate-[pulseRing_0.9s_ease-out_2]' : undefined}
            />

            <div className="flex-1 w-full space-y-4">
              {activityRingsData.map((ring) => {
                const pct = ring.isNegative
                  ? 0
                  : Math.min(
                      999,
                      Math.round((ring.value / Math.max(1, ring.target)) * 100)
                    );
                return (
                  <div key={ring.id} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: ring.colorFrom }}
                        />
                        <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-secondary)]">
                          {ring.label}
                        </span>
                      </div>
                      <span
                        className="text-xs font-bold tabular-nums"
                        style={{ color: ring.colorTo }}
                      >
                        {ring.isNegative ? 'PENALTY' : `${pct}%`}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="text-2xl font-bold tracking-tight tabular-nums leading-none">
                        <span style={{ color: ring.colorFrom }}>
                          {ring.displayValue}
                        </span>
                        <span className="text-sm font-medium text-[var(--text-muted)] ml-1">
                          / {ring.target} {ring.unit}
                        </span>
                      </div>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${ring.isNegative ? 100 : Math.min(100, pct)}%`,
                          background: `linear-gradient(90deg, ${ring.colorFrom}, ${ring.colorTo})`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}

              <div className="pt-1 flex flex-wrap gap-2">
                <Button
                  variant="positive"
                  size="sm"
                  onClick={() => openTrackerForDate(todayKey)}
                >
                  {todayEntry ? (
                    <>
                      <PencilLine className="w-3.5 h-3.5" />
                      Edit Today
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      Log Today
                    </>
                  )}
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setRoute('reports')}
                >
                  Weekly Report
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Whoop / Oura Readiness + Positive/Negative Vitals Stack */}
        <div className="lg:col-span-5 grid grid-rows-2 gap-4">
          {/* Oura Readiness-Style Consistency & Pace Card */}
          <div className="surface-card p-5 flex items-center justify-between gap-4 relative overflow-hidden">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--cat-study)]" />
                  Consistency Score
                </span>
                <Badge variant={readiness.tone}>{readiness.label}</Badge>
              </div>

              <div className="text-3xl font-bold tracking-tight tabular-nums leading-none">
                {streakStats.consistencyScore}
                <span className="text-base font-medium text-[var(--text-muted)] ml-0.5">
                  %
                </span>
              </div>

              <div className="space-y-0.5 pt-0.5">
                <div
                  className={cn(
                    'text-xs font-semibold tabular-nums',
                    paceBannerText.tone === 'positive'
                      ? 'text-[var(--positive)]'
                      : 'text-[var(--amber)]'
                  )}
                >
                  {paceBannerText.headline}
                </div>
                <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  {paceBannerText.detail}
                  {streakStats.frozenDaysCount > 0
                    ? ` • ${streakStats.frozenDaysCount} freeze`
                    : ''}
                </p>
              </div>
            </div>

            {/* Mini Radial Gauge */}
            <MiniGauge
              percent={streakStats.consistencyScore}
              color={readiness.color}
              label={`Day ${daysElapsedInWeek}/7`}
            />
          </div>

          {/* Apple Health Vitals Split: Positive vs Negative Balance */}
          <div className="surface-card p-5 flex flex-col justify-between gap-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                Today&apos;s Point Balance
              </span>
              {dailyGrowth ? (
                <Badge
                  variant={
                    dailyGrowth.diff > 0
                      ? 'positive'
                      : dailyGrowth.diff < 0
                        ? 'negative'
                        : 'neutral'
                  }
                >
                  {dailyGrowth.pct !== null
                    ? `${dailyGrowth.pct > 0 ? '+' : ''}${dailyGrowth.pct}% vs yesterday`
                    : `${formatSigned(dailyGrowth.diff)} pts vs yesterday`}
                </Badge>
              ) : (
                <span className="text-xs text-[var(--text-muted)] tabular-nums">
                  {todayEntry ? `Today: ${formatSigned(todayEntry.score)} pts` : 'No entry yet'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[var(--positive-soft)] border border-[var(--positive-border)] px-3.5 py-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--positive)] uppercase tracking-wider">
                  <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                  Positive
                </div>
                <div className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-[var(--positive)] mt-1">
                  +{posVal}
                </div>
              </div>
              <div className="rounded-2xl bg-[var(--negative-soft)] border border-[var(--negative-border)] px-3.5 py-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--negative)] uppercase tracking-wider">
                  <TrendingDown className="w-3.5 h-3.5 shrink-0" />
                  Negative
                </div>
                <div className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-[var(--negative)] mt-1">
                  {todayEntry?.negativeTotal ?? 0}
                </div>
              </div>
            </div>

            {/* Balance meter */}
            <div className="space-y-1">
              <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden flex">
                {posVal + negAbs > 0 ? (
                  <>
                    <div
                      className="h-full bg-[var(--positive)] transition-all duration-500"
                      style={{ width: `${posRatio}%` }}
                    />
                    <div
                      className="h-full bg-[var(--negative-core)] transition-all duration-500"
                      style={{ width: `${100 - posRatio}%` }}
                    />
                  </>
                ) : (
                  <div className="h-full w-0" />
                )}
              </div>
              <div className="flex justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                <span>
                  {efficiencyPct !== null
                    ? `${efficiencyPct}% efficiency`
                    : 'Start logging'}
                </span>
                <span>
                  {todayCbeRate !== null
                    ? `${formatSigned(todayCbeRate)} / hr (${todayEntry?.plannedHours}h)`
                    : efficiencyPct !== null
                      ? `${Number((100 - efficiencyPct).toFixed(1))}% penalty`
                      : '0% penalty'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Hide empty analytics/highlights clutter until first day is saved */}
      {entries.length === 0 ? (
        <section className="surface-card p-6 sm:p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--positive-soft)] text-[var(--positive)] flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold tracking-tight">
            Log your first day to unlock insights
          </h3>
          <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
            Once you save today&apos;s entry, your Highlights, weekly trend chart, pace buffer, streaks, and correlations will appear automatically.
          </p>
          <div className="pt-1 flex flex-wrap justify-center gap-2">
            {onOpenPersonalize && (
              <Button variant="secondary" onClick={onOpenPersonalize}>
                <Sparkles className="w-4 h-4 text-[var(--cat-study)]" />
                Choose Your Focus
              </Button>
            )}
            <Button variant="positive" onClick={() => openTrackerForDate(todayKey)}>
              <Plus className="w-4 h-4" />
              Log Today&apos;s Score
            </Button>
          </div>
        </section>
      ) : (
      <>
      {/* APPLE HEALTH "HIGHLIGHTS" BENTO GRID (with embedded micro-visuals!) */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-bold tracking-tight text-[var(--text-primary)]">
            Highlights
          </h3>
          <button
            type="button"
            onClick={() => setRoute('analytics')}
            className="text-xs font-medium text-[var(--cat-study)] hover:opacity-80 inline-flex items-center gap-1 cursor-pointer"
          >
            Show All Analytics
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {/* 1. Current Week + 7-bar spark */}
          <HealthHighlightCard
            label="Current Week"
            value={formatSigned(weekReport.totalScore)}
            sub={`${weekReport.daysLogged}/7 days logged`}
            icon={<Calendar className="w-4 h-4" />}
            accentColor="var(--positive)"
            accentSoft="var(--positive-soft)"
            valueTone={
              weekReport.totalScore > 0
                ? 'positive'
                : weekReport.totalScore < 0
                  ? 'negative'
                  : 'neutral'
            }
            micro={<MicroSparkBars data={chartData} target={settings.dailyMinTarget} />}
          />

          {/* 2. Elapsed-Day Pace CBE Average + Active Logged Average */}
          <HealthHighlightCard
            label="CBE Average"
            value={
              weekReport.daysLogged > 0
                ? String(weekReport.dailyAveragePace)
                : '—'
            }
            sub={
              weekReport.daysLogged > 0
                ? `Pace (${weekReport.elapsedActiveDays}d) • ${weekReport.dailyAverageActiveLogged} active avg`
                : 'Elapsed-day average'
            }
            icon={<BarChart3 className="w-4 h-4" />}
            accentColor="var(--cat-study)"
            accentSoft="var(--cat-study-soft)"
            micro={
              <div className="w-full space-y-1">
                <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(
                          0,
                          Math.round(
                            (weekReport.dailyAveragePace /
                              Math.max(1, settings.dailyMinTarget)) *
                              100
                          )
                        )
                      )}%`,
                      backgroundColor: 'var(--cat-study)',
                    }}
                  />
                </div>
                <div className="text-[10px] text-[var(--text-muted)] tabular-nums">
                  Goal {settings.dailyMinTarget}/day
                </div>
              </div>
            }
          />

          {/* 3. Best Performing Day (clickable) */}
          <HealthHighlightCard
            label="Best Day"
            value={allTimeBest ? formatSigned(allTimeBest.score) : '—'}
            sub={
              allTimeBest ? formatShortDate(allTimeBest.date) : 'No entries yet'
            }
            icon={<Trophy className="w-4 h-4" />}
            accentColor="var(--amber)"
            accentSoft="var(--amber-soft)"
            valueTone={allTimeBest && allTimeBest.score > 0 ? 'positive' : 'neutral'}
            onClick={handleOpenBestDay}
            micro={
              allTimeBest ? (
                <span className="text-[11px] font-medium text-[var(--amber)] inline-flex items-center gap-1">
                  Open record <ArrowRight className="w-3 h-3" />
                </span>
              ) : undefined
            }
          />

          {/* 4. Current Streak + 7-day completion dots */}
          <HealthHighlightCard
            label="Current Streak"
            value={`${streakStats.currentStreak}d`}
            sub={`Longest: ${streakStats.longestStreak}d`}
            icon={<Flame className="w-4 h-4" />}
            accentColor="#ff9f0a"
            accentSoft="rgba(255, 159, 10, 0.15)"
            valueTone={streakStats.currentStreak > 0 ? 'positive' : 'neutral'}
            micro={
              <div className="flex items-center gap-1.5">
                {chartData.map((d) => (
                  <div
                    key={d.date}
                    title={`${d.name}: ${d.hasEntry ? formatSigned(d.score) : 'unlogged'}`}
                    className={cn(
                      'w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold border',
                      d.goalMet
                        ? 'bg-[var(--positive)] border-[var(--positive)] text-black'
                        : d.isFrozen
                          ? 'bg-[var(--cat-study-soft)] border-[var(--cat-study)] text-[var(--cat-study)]'
                          : d.hasEntry && d.score < 0
                            ? 'bg-[var(--negative-soft)] border-[var(--negative-border)] text-[var(--negative)]'
                            : 'bg-[var(--bg-elevated)] border-transparent text-[var(--text-muted)]'
                    )}
                  >
                    {d.goalMet ? (
                      <Check className="w-3 h-3 stroke-[3]" />
                    ) : (
                      d.name.slice(0, 1)
                    )}
                  </div>
                ))}
              </div>
            }
          />

          {/* 5. Previous Week + comparative bar */}
          <HealthHighlightCard
            label="Previous Week"
            value={
              weekReport.previousWeekLoggedDays > 0
                ? formatSigned(weekReport.previousWeekScore)
                : '—'
            }
            sub={
              weekReport.previousWeekLoggedDays > 0
                ? `${weekReport.previousWeekLoggedDays}/7 days logged`
                : 'No prior week data'
            }
            icon={<Award className="w-4 h-4" />}
            accentColor="var(--cat-chess)"
            accentSoft="var(--cat-chess-soft)"
            micro={
              weekReport.previousWeekLoggedDays > 0 ? (
                <div className="w-full space-y-1">
                  <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            6,
                            Math.round(
                              (Math.max(0, weekReport.previousWeekScore) /
                                Math.max(
                                  1,
                                  settings.weeklyTarget,
                                  weekReport.previousWeekScore
                                )) *
                                100
                            )
                          )
                        )}%`,
                        backgroundColor: 'var(--cat-chess)',
                      }}
                    />
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)] tabular-nums">
                    vs {settings.weeklyTarget} target
                  </div>
                </div>
              ) : undefined
            }
          />

          {/* 6. Weekly Trend */}
          <HealthHighlightCard
            label="Weekly Change"
            value={imp.kpiValue}
            sub={imp.kpiSub}
            icon={
              imp.variant === 'negative' ? (
                <TrendingDown className="w-4 h-4" />
              ) : (
                <TrendingUp className="w-4 h-4" />
              )
            }
            accentColor={
              imp.variant === 'negative'
                ? 'var(--negative)'
                : imp.variant === 'positive'
                  ? 'var(--positive)'
                  : 'var(--text-muted)'
            }
            accentSoft={
              imp.variant === 'negative'
                ? 'var(--negative-soft)'
                : imp.variant === 'positive'
                  ? 'var(--positive-soft)'
                  : 'var(--bg-elevated)'
            }
            valueTone={imp.variant}
            micro={<Badge variant={imp.variant}>{imp.text}</Badge>}
          />
        </div>
      </section>

      {/* MIDDLE ROW: Weekly Trend Chart + Goals */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 surface-card p-5 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-bold tracking-tight">
                This Week&apos;s Daily CBE
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {weekReport.label} • Target: {settings.dailyMinTarget} pts
                {rollingBaseline !== null
                  ? ` • 30d avg: ${rollingBaseline} pts`
                  : ''}
              </p>
            </div>
            <Badge variant={imp.variant}>{imp.text}</Badge>
          </div>

          {weekReport.daysLogged === 0 ? (
            <div className="flex-1 flex items-center">
              <EmptyState
                className="w-full py-10"
                icon={<BarChart3 className="w-5 h-5" />}
                title="No entries this week yet"
                description="Your daily CBE chart populates automatically from saved entries — zero placeholder data."
                action={
                  <Button
                    variant="positive"
                    size="sm"
                    onClick={() => openTrackerForDate(todayKey)}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Log your first day
                  </Button>
                }
              />
            </div>
          ) : (
            <WeeklyBarChart
              data={chartData}
              dailyMinTarget={settings.dailyMinTarget}
              rollingBaseline={rollingBaseline}
              onSelectDate={openTrackerForDate}
            />
          )}
        </div>

        {/* Goals & Streaks Bento Card */}
        <div className="lg:col-span-5 surface-card p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-full bg-[var(--positive-soft)] text-[var(--positive)] flex items-center justify-center">
                  <Target className="w-4 h-4" />
                </span>
                <h3 className="text-sm font-bold tracking-tight">
                  Goals &amp; Pace
                </h3>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setGoalsOpen(true)}
              >
                Edit Goals
              </Button>
            </div>

            {/* Weekly Score Target */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-[var(--text-secondary)]">
                  Weekly Score Target
                </span>
                <span className="font-semibold tabular-nums">
                  {formatSigned(weekReport.totalScore)} / {settings.weeklyTarget}{' '}
                  pts
                  <span className="text-[var(--text-muted)] ml-1">
                    ({weeklyProgressPct}%)
                  </span>
                </span>
              </div>
              <div className="h-3 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-500',
                    weekReport.totalScore < 0
                      ? 'bg-[var(--negative-core)]'
                      : 'bg-gradient-to-r from-[#30d158] to-[#92e82a]'
                  )}
                  style={{ width: `${weeklyProgressPct}%` }}
                />
              </div>
            </div>

            {/* Goal Completion Percentage */}
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-[var(--text-secondary)]">
                  Week Goal Completion
                </span>
                <span className="font-semibold tabular-nums">
                  {weekGoalCompletionPct}%
                </span>
              </div>
              <div className="h-3 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#0a84ff] to-[#5ac8fa] transition-all duration-500"
                  style={{ width: `${weekGoalCompletionPct}%` }}
                />
              </div>
            </div>

            {/* Stats Tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              <div className="rounded-2xl bg-[var(--bg-input)] p-3 text-center">
                <div className="text-lg font-bold tabular-nums text-[var(--positive)]">
                  {streakStats.currentStreak}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Current
                </div>
              </div>
              <div className="rounded-2xl bg-[var(--bg-input)] p-3 text-center">
                <div className="text-lg font-bold tabular-nums">
                  {streakStats.longestStreak}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Longest
                </div>
              </div>
              <div className="rounded-2xl bg-[var(--bg-input)] p-3 text-center">
                <div className="text-lg font-bold tabular-nums text-[var(--cat-study)]">
                  {streakStats.consistencyScore}%
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Score
                </div>
              </div>
              <div className="rounded-2xl bg-[var(--bg-input)] p-3 text-center">
                <div className="text-lg font-bold tabular-nums">
                  {streakStats.completedDaysCount}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Done
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-[var(--bg-input)] p-3 text-[11px] text-[var(--text-secondary)] leading-relaxed">
            <strong className="text-[var(--text-primary)]">
              Completed day rule:{' '}
            </strong>
            {settings.streakRule === 'meets_min'
              ? `CBE Score ≥ ${settings.dailyMinTarget} pts. Freeze tags (Rest / Exam / Sick) protect your streak without inflating it.`
              : 'Any day with a saved CBE entry counts toward your streak. Freeze tags protect without penalty.'}
          </div>
        </div>
      </section>

      {/* BOTTOM ROW: Apple Health Pinned Favorites + Today's Grouped Log */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 surface-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold tracking-tight">
                Daily Activity Goals
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Quick adjust straight from Summary (no popup spam)
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setRoute('activities')}
            >
              Configure
            </Button>
          </div>
          {dailyGoalItems.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-6 text-center">
              No daily activity targets configured yet.
            </p>
          ) : (
            <div className="space-y-2.5">
              {dailyGoalItems.map(({ activity, current, target, pct }) => {
                const style =
                  CATEGORY_STYLE[activity.category] ?? CATEGORY_STYLE.custom;
                const CatIcon = style.icon;
                return (
                  <div
                    key={activity.id}
                    className="flex items-center gap-3 rounded-2xl bg-[var(--bg-input)] px-3 py-2.5"
                  >
                    <div
                      className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
                      style={{ backgroundColor: style.soft, color: style.color }}
                    >
                      <CatIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {activity.name}
                        </span>
                        <span
                          className="font-bold tabular-nums shrink-0"
                          style={{
                            color: pct >= 100 ? 'var(--positive)' : style.color,
                          }}
                        >
                          {current}/{target}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${pct}%`,
                            backgroundColor:
                              pct >= 100 ? 'var(--positive)' : style.color,
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleQuickAdjust(activity.id, -1)}
                        disabled={incrementingId === activity.id || current <= 0}
                        aria-label={`Decrease ${activity.name}`}
                        className="inline-flex items-center justify-center h-9 w-9 rounded-full text-base font-bold bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-all cursor-pointer disabled:opacity-35 active:scale-90"
                      >
                        −
                      </button>
                      <span className="min-w-[1.5rem] text-center text-xs font-bold tabular-nums text-[var(--text-primary)]">
                        {current}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleQuickAdjust(activity.id, 1)}
                        disabled={incrementingId === activity.id}
                        aria-label={`Increase ${activity.name}`}
                        className={cn(
                          'inline-flex items-center justify-center h-9 w-9 rounded-full text-base font-bold transition-all cursor-pointer disabled:opacity-45 active:scale-90',
                          pct >= 100
                            ? 'bg-[var(--positive)] text-black'
                            : 'bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:bg-[var(--positive)] hover:text-black'
                        )}
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 surface-card p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold tracking-tight">
                Today&apos;s Activity Log
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Saved records for {formatShortDate(todayKey)}
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setRoute('history')}
            >
              History
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>

          {!todayEntry || todayEntry.items.length === 0 ? (
            <div className="flex-1 flex items-center">
              <EmptyState
                className="w-full py-8"
                icon={<Plus className="w-4 h-4" />}
                title="Nothing logged today"
                description="Tap Log Today or use +1 quick buttons to close your rings."
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openTrackerForDate(todayKey)}
                  >
                    Open Daily Tracker
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {todayEntry.items.map((item) => {
                const style =
                  CATEGORY_STYLE[item.category] ?? CATEGORY_STYLE.custom;
                const CatIcon = style.icon;
                return (
                  <div
                    key={item.activityId}
                    className="flex items-center justify-between gap-3 rounded-2xl px-3 py-2.5 bg-[var(--bg-input)]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor:
                            item.subtotal < 0 ? 'var(--negative-soft)' : style.soft,
                          color: item.subtotal < 0 ? 'var(--negative)' : style.color,
                        }}
                      >
                        <CatIcon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                          {item.activityName}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] tabular-nums mt-0.5">
                          {item.count} ×{' '}
                          {item.pointsPerUnit > 0
                            ? `+${item.pointsPerUnit}`
                            : item.pointsPerUnit}{' '}
                          pts
                        </div>
                      </div>
                    </div>
                    <Badge variant={item.subtotal >= 0 ? 'positive' : 'negative'}>
                      {item.subtotal > 0 ? `+${item.subtotal}` : item.subtotal}
                    </Badge>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
      </>
      )}

      <GoalsModal open={goalsOpen} onClose={() => setGoalsOpen(false)} />
    </div>
  );
}

const MiniGauge = React.memo(function MiniGauge({
  percent,
  color,
  label,
}: {
  percent: number;
  color: string;
  label: string;
}) {
  const size = 84;
  const stroke = 8;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const ratio = Math.max(0, Math.min(1, percent / 100));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - ratio)}
          style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-center">
        <span className="text-[11px] font-bold tabular-nums text-[var(--text-secondary)]">
          {label}
        </span>
      </div>
    </div>
  );
});

const MicroSparkBars = React.memo(function MicroSparkBars({
  data,
  target,
}: {
  data: WeeklyChartDatum[];
  target: number;
}) {
  const max = Math.max(target, 1, ...data.map((d) => Math.abs(d.score)));
  return (
    <div className="flex items-end gap-1 h-7">
      {data.map((d) => {
        const pct = d.hasEntry
          ? Math.max(18, Math.round((Math.abs(d.score) / max) * 100))
          : 12;
        return (
          <div
            key={d.date}
            className="w-2.5 rounded-full transition-all duration-300"
            style={{
              height: `${pct}%`,
              backgroundColor: !d.hasEntry
                ? 'rgba(152,152,159,0.2)'
                : d.score < 0
                  ? 'var(--negative-core)'
                  : d.goalMet
                    ? 'var(--positive)'
                    : 'var(--cat-study)',
            }}
          />
        );
      })}
    </div>
  );
});

const HealthHighlightCard = React.memo(function HealthHighlightCard({
  label,
  value,
  sub,
  icon,
  accentColor,
  accentSoft,
  valueTone = 'neutral',
  micro,
  onClick,
}: {
  label: string;
  value: string;
  sub: string;
  icon: React.ReactNode;
  accentColor: string;
  accentSoft: string;
  valueTone?: 'neutral' | 'positive' | 'negative' | 'amber';
  micro?: React.ReactNode;
  onClick?: () => void;
}) {
  const valueColor =
    valueTone === 'positive'
      ? 'text-[var(--positive)]'
      : valueTone === 'negative'
        ? 'text-[var(--negative)]'
        : valueTone === 'amber'
          ? 'text-[var(--amber)]'
          : 'text-[var(--text-primary)]';

  const Tag = onClick ? 'button' : 'div';

  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'surface-card p-4 text-left flex flex-col justify-between gap-3',
        onClick && 'surface-card-interactive cursor-pointer'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className="text-[11px] font-bold uppercase tracking-[0.06em]"
          style={{ color: accentColor }}
        >
          {label}
        </span>
        <span
          className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
          style={{ backgroundColor: accentSoft, color: accentColor }}
        >
          {icon}
        </span>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div
            className={cn(
              'text-2xl sm:text-[28px] font-bold tracking-tight tabular-nums leading-none',
              valueColor
            )}
          >
            {value}
          </div>
          <p className="text-[11px] text-[var(--text-muted)] mt-1.5 leading-snug">
            {sub}
          </p>
        </div>
        {micro && <div className="shrink-0 max-w-[132px]">{micro}</div>}
      </div>
    </Tag>
  );
});

const WeeklyBarChart = React.memo(function WeeklyBarChart({
  data,
  dailyMinTarget,
  rollingBaseline,
  onSelectDate,
}: {
  data: WeeklyChartDatum[];
  dailyMinTarget: number;
  rollingBaseline: number | null;
  onSelectDate: (dateKey: string) => void;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const { yMin, yMax, ticks } = useMemo(() => {
    const scores = data.map((d) => d.score);
    const maxData = Math.max(0, ...scores);
    const minData = Math.min(0, ...scores);
    const rawMax = Math.max(
      maxData,
      dailyMinTarget,
      rollingBaseline !== null ? rollingBaseline : 0,
      4
    );
    const computedMax = Math.ceil(rawMax + Math.max(2, rawMax * 0.1));
    const computedMin = minData < 0 ? Math.floor(minData - 2) : 0;

    const span = computedMax - computedMin;
    const step =
      span <= 12
        ? 3
        : span <= 24
          ? 5
          : span <= 50
            ? 10
            : Math.ceil(span / 4 / 5) * 5;
    const tickValues: number[] = [];
    for (let v = 0; v <= computedMax; v += step) tickValues.push(v);
    if (computedMin < 0) {
      for (let v = -step; v >= computedMin; v -= step) tickValues.unshift(v);
    }
    if (tickValues[tickValues.length - 1] < computedMax - step * 0.25) {
      tickValues.push(computedMax);
    }

    return { yMin: computedMin, yMax: computedMax, ticks: tickValues };
  }, [data, dailyMinTarget, rollingBaseline]);

  const toTopPct = (value: number) => {
    const span = Math.max(1, yMax - yMin);
    return Math.min(100, Math.max(0, ((yMax - value) / span) * 100));
  };

  const zeroPct = toTopPct(0);
  const targetPct = toTopPct(dailyMinTarget);
  const baselinePct =
    rollingBaseline !== null ? toTopPct(rollingBaseline) : null;
  const activeDatum = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="flex flex-col gap-3 flex-1 justify-end">
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#30d158]" />
          Goal met
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#32ade6]" />
          Partial
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#ff453a]" />
          Negative
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 border-t border-dashed border-[#30d158]" />
          Target ({dailyMinTarget})
        </span>
        {rollingBaseline !== null && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 border-t border-dashed border-[#ff9f0a]" />
            30d avg ({rollingBaseline})
          </span>
        )}
      </div>

      {/* Chart Area */}
      <div
        role="img"
        aria-label={`Weekly daily CBE bar chart. Daily minimum target ${dailyMinTarget} points.${rollingBaseline !== null ? ` 30-day average ${rollingBaseline} points.` : ''}`}
        className="relative h-56 flex gap-2 select-none pt-2"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        <div className="relative w-8 shrink-0 text-[11px] text-[var(--text-muted)] tabular-nums">
          {ticks.map((t) => (
            <span
              key={t}
              style={{ top: `${toTopPct(t)}%` }}
              className="absolute right-0 -translate-y-1/2 leading-none"
            >
              {t}
            </span>
          ))}
        </div>

        <div className="relative flex-1">
          <svg
            aria-hidden="true"
            className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
            preserveAspectRatio="none"
          >
            {ticks.map((t) => (
              <line
                key={t}
                x1="0%"
                x2="100%"
                y1={`${toTopPct(t)}%`}
                y2={`${toTopPct(t)}%`}
                stroke={t === 0 ? 'var(--border-strong)' : 'var(--chart-grid)'}
                strokeWidth={1}
                strokeDasharray={t === 0 ? undefined : '3 3'}
              />
            ))}
            <line
              x1="0%"
              x2="100%"
              y1={`${targetPct}%`}
              y2={`${targetPct}%`}
              stroke="#30d158"
              strokeWidth={1.5}
              strokeDasharray="5 4"
              strokeOpacity={0.75}
            />
            {baselinePct !== null && (
              <line
                x1="0%"
                x2="100%"
                y1={`${baselinePct}%`}
                y2={`${baselinePct}%`}
                stroke="#ff9f0a"
                strokeWidth={1.5}
                strokeDasharray="2 4"
                strokeOpacity={0.85}
              />
            )}
          </svg>

          {activeDatum && hoveredIdx !== null && (
            <div
              role="tooltip"
              className={cn(
                'pointer-events-none absolute -top-2 z-20 -translate-y-full rounded-2xl border border-[var(--border-strong)] bg-[var(--tooltip-bg)] px-3 py-2 text-xs shadow-2xl whitespace-nowrap',
                hoveredIdx <= 1
                  ? 'left-0'
                  : hoveredIdx >= 5
                    ? 'right-0'
                    : 'left-1/2 -translate-x-1/2'
              )}
              style={
                hoveredIdx > 1 && hoveredIdx < 5
                  ? { left: `${((hoveredIdx + 0.5) / 7) * 100}%` }
                  : undefined
              }
            >
              <div className="font-semibold text-[var(--text-primary)]">
                {formatShortDate(activeDatum.date)} ({activeDatum.name})
              </div>
              {activeDatum.hasEntry ? (
                <div className="mt-1 space-y-0.5 tabular-nums">
                  <div className="text-[var(--text-secondary)]">
                    CBE:{' '}
                    <span
                      className={
                        activeDatum.score >= 0
                          ? 'text-[var(--positive)] font-semibold'
                          : 'text-[var(--negative)] font-semibold'
                      }
                    >
                      {formatSigned(activeDatum.score)}
                    </span>
                    {activeDatum.isFrozen ? ' (Freeze)' : ''}
                  </div>
                  <div className="text-[var(--positive)]">
                    +{activeDatum.positive} pts
                  </div>
                  <div className="text-[var(--negative)]">
                    {activeDatum.negative} pts
                  </div>
                </div>
              ) : (
                <div className="mt-1 text-[var(--text-muted)]">
                  No entry logged — click to log
                </div>
              )}
            </div>
          )}

          <div className="relative z-10 grid grid-cols-7 gap-1.5 sm:gap-2.5 h-full">
            {data.map((entry, idx) => {
              const barTop = entry.score >= 0 ? toTopPct(entry.score) : zeroPct;
              const barBottom =
                entry.score >= 0 ? zeroPct : toTopPct(entry.score);
              const barHeight = Math.max(
                entry.hasEntry ? 4 : 0,
                barBottom - barTop
              );

              const barGradient =
                entry.score < 0
                  ? 'linear-gradient(180deg, #ff453a, #ff6961)'
                  : entry.score >= dailyMinTarget
                    ? 'linear-gradient(180deg, #92e82a, #30d158)'
                    : 'linear-gradient(180deg, #5ac8fa, #0a84ff)';

              return (
                <button
                  key={entry.date}
                  type="button"
                  onClick={() => onSelectDate(entry.date)}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onFocus={() => setHoveredIdx(idx)}
                  onBlur={() => setHoveredIdx(null)}
                  aria-label={`${formatShortDate(entry.date)} (${entry.name}): ${
                    entry.hasEntry
                      ? `CBE ${formatSigned(entry.score)} points${entry.isFrozen ? ', freeze day' : ''}`
                      : 'not logged'
                  }. Click to open in Daily Tracker.`}
                  className="group relative h-full w-full flex flex-col items-center cursor-pointer rounded-xl hover:bg-white/[0.04] focus-visible:bg-white/[0.06] transition-colors"
                >
                  {/* Full-height subtle pill track (Apple Health bar well!) */}
                  <div
                    style={{ top: 0, height: `${zeroPct}%` }}
                    className="absolute w-3/5 max-w-[34px] rounded-full bg-white/[0.04]"
                  />
                  {entry.hasEntry && (
                    <div
                      style={{
                        top: `${barTop}%`,
                        height: `${barHeight}%`,
                        background: barGradient,
                      }}
                      className="absolute w-3/5 max-w-[34px] rounded-full transition-all duration-300 group-hover:brightness-110"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* X-Axis Labels */}
      <div className="flex gap-2">
        <div className="w-8 shrink-0" />
        <div className="grid grid-cols-7 gap-1.5 sm:gap-2.5 flex-1 text-center text-xs font-medium text-[var(--text-muted)]">
          {data.map((entry) => (
            <span key={entry.date} className="truncate">
              {entry.name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
});
