import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Code2,
  Dumbbell,
  GraduationCap,
  Pencil,
  SlidersHorizontal,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import { useCBE } from '../context/CBEContext';
import {
  buildWeeklyReport,
  calculateCbeRate,
  calculateEfficiencyPercent,
  calculateWeeklyPaceBuffer,
} from '../lib/calculations';
import { computeTooltipLeftStyle } from '../lib/charts';
import { daysBetween, getWeekBounds } from '../lib/dates';
import {
  RING_COLOR_PRESETS,
  normalizeRingConfig,
} from '../lib/defaults';
import { playRingsClosedFeedback, playTapFeedback } from '../lib/feedback';
import { cn } from '../lib/cn';
import { ActivityRings, type RingMetric } from '../components/ui/ActivityRings';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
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

export interface DashboardPageProps {
  onOpenFocusTimer?: () => void;
  onOpenShutdown?: () => void;
  onOpenPersonalize?: () => void;
}

interface WeekBarDatum {
  lbl: string;
  date: string;
  score: number;
  hasEntry: boolean;
  frozen: boolean;
  today: boolean;
}

const FOCUS_TRACKS = [
  {
    id: 'student',
    title: 'Student Prep',
    cat: 'Learning & Work',
    bg: 'var(--cat-study-soft)',
    color: 'var(--cat-study)',
    icon: GraduationCap,
  },
  {
    id: 'creator',
    title: 'Creator Studio',
    cat: 'Creation & Projects',
    bg: 'var(--amber-soft)',
    color: 'var(--amber)',
    icon: Video,
  },
  {
    id: 'fitness',
    title: 'Fitness & Health',
    cat: 'Daily Movement',
    bg: 'var(--positive-soft)',
    color: 'var(--positive)',
    icon: Dumbbell,
  },
  {
    id: 'coding',
    title: 'Coding & Career',
    cat: 'Deep Engineering',
    bg: 'var(--cat-chess-soft)',
    color: 'var(--cat-chess)',
    icon: Code2,
  },
] as const;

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
    updateSettings,
  } = useCBE();

  const [goalsOpen, setGoalsOpen] = useState(false);
  const [incrementingId, setIncrementingId] = useState<string | null>(null);
  const [ringsCelebrate, setRingsCelebrate] = useState(false);
  const [scorePopKey, setScorePopKey] = useState(0);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(settings.userName);
  const nameInputRef = useRef<HTMLInputElement>(null);
  const cancelRenameRef = useRef(false);
  const prevClosedCountRef = useRef<number | null>(null);
  const prevScoreRef = useRef<number | null>(null);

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
    cancelRenameRef.current = true;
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
  const todayScore = todayEntry?.score ?? 0;
  const todayPos = todayEntry?.positiveTotal ?? 0;
  const todayNeg = todayEntry?.negativeTotal ?? 0;
  const todayHours = todayEntry?.plannedHours ?? 0;
  const todayEff = calculateEfficiencyPercent(todayPos, todayNeg);
  const todayRate = calculateCbeRate(todayScore, todayHours);

  useEffect(() => {
    if (prevScoreRef.current !== null && prevScoreRef.current !== todayScore) {
      setScorePopKey((k) => k + 1);
    }
    prevScoreRef.current = todayScore;
  }, [todayScore]);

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

  const countByActivity = useMemo(() => {
    const map = new Map<string, number>();
    if (todayEntry) {
      for (const it of todayEntry.items) {
        map.set(it.activityId, (map.get(it.activityId) ?? 0) + it.count);
      }
    }
    return map;
  }, [todayEntry]);

  const positiveActivities = useMemo(
    () => activeActivities.filter((a) => a.type === 'positive'),
    [activeActivities]
  );

  // Sample-matching 3 concentric Activity Rings:
  // Ring 1 = Today's Net CBE vs Daily Target; Rings 2 & 3 = User's customizable category rings
  const activityRingsData = useMemo<[RingMetric, RingMetric, RingMetric]>(() => {
    const [ring2Cfg, ring3Cfg] = normalizeRingConfig(settings.ringConfig);

    const buildCustomRing = (id: string, cfg: typeof ring2Cfg): RingMetric => {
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
        label: 'CBE Target',
        value: todayScore,
        target: settings.dailyMinTarget,
        displayValue: formatSigned(todayScore),
        unit: 'pts',
        colorFrom: todayScore < 0 ? '#ff453a' : '#30d158',
        colorTo: todayScore < 0 ? '#ff6961' : '#92e82a',
        trackColor:
          todayScore < 0
            ? 'rgba(255, 69, 58, 0.2)'
            : 'rgba(48, 209, 88, 0.2)',
        isNegative: todayScore < 0,
      },
      buildCustomRing('pillar-1', ring2Cfg),
      buildCustomRing('pillar-2', ring3Cfg),
    ];
  }, [activeActivities, settings.dailyMinTarget, settings.ringConfig, todayEntry, todayScore]);

  useEffect(() => {
    const closedCount = activityRingsData.filter(
      (r) => !r.isNegative && r.value >= Math.max(1, r.target)
    ).length;
    if (
      prevClosedCountRef.current !== null &&
      prevClosedCountRef.current < 3 &&
      closedCount === 3
    ) {
      setRingsCelebrate(true);
      playRingsClosedFeedback();
      const timer = window.setTimeout(() => setRingsCelebrate(false), 2200);
      return () => window.clearTimeout(timer);
    }
    prevClosedCountRef.current = closedCount;
  }, [activityRingsData]);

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

  const weekBars = useMemo<WeekBarDatum[]>(
    () =>
      weekReport.days.map((d) => ({
        lbl: d.dayLabel,
        date: d.date,
        score: d.score,
        hasEntry: Boolean(d.entry),
        frozen: Boolean(d.entry?.dayTag && d.entry.dayTag !== 'normal'),
        today: d.date === todayKey,
      })),
    [weekReport.days, todayKey]
  );

  const frozenLabels = useMemo(
    () => weekBars.filter((d) => d.frozen).map((d) => d.lbl),
    [weekBars]
  );

  const pctTarget = Math.max(
    0,
    Math.min(100, Math.round((todayScore / Math.max(1, settings.dailyMinTarget)) * 100))
  );

  const activePresetSet = useMemo(
    () => new Set(settings.interestPresets ?? []),
    [settings.interestPresets]
  );

  // Clean in-app Empty welcome state (matches sample-ui.html)
  if (entries.length === 0) {
    return (
      <div className="space-y-6">
        <section className="surface-card px-6 py-12 text-center flex flex-col items-center gap-3.5">
          <div className="w-14 h-14 rounded-2xl bg-[var(--positive-soft)] text-[var(--positive)] flex items-center justify-center">
            <Sparkles className="w-7 h-7" />
          </div>
          <h2 className="font-display text-2xl sm:text-3xl text-[var(--text-primary)]">
            Your clean slate is ready
          </h2>
          <p className="text-sm text-[var(--text-secondary)] max-w-md leading-relaxed">
            You haven&apos;t logged a day yet. Pick a focus track or save your first check-in in under 30 seconds to unlock rings, streaks, and weekly trends.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 mt-1">
            <Button variant="positive" onClick={() => openTrackerForDate(todayKey)}>
              + Log First Day
            </Button>
            {onOpenPersonalize && (
              <Button variant="secondary" onClick={onOpenPersonalize}>
                Choose Your Focus
              </Button>
            )}
          </div>
        </section>

        <section>
          <div className="mb-4">
            <h2 className="font-display text-xl text-[var(--text-primary)]">
              Your Focus Tracks
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Pick a track to tailor your Activities, Rings, and Daily Target.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {FOCUS_TRACKS.map((p) => {
              const Icon = p.icon;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={onOpenPersonalize}
                  className="surface-card surface-card-interactive p-5 flex flex-col items-center text-center gap-2.5 cursor-pointer group hover:-translate-y-1 transition-all"
                >
                  <div
                    className="w-16 h-16 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-105 group-hover:-rotate-3"
                    style={{ background: p.bg, color: p.color }}
                  >
                    <Icon className="w-8 h-8" />
                  </div>
                  <div className="font-display text-base text-[var(--text-primary)]">
                    {p.title}
                  </div>
                  <Badge variant="neutral">{p.cat}</Badge>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* PAGE HERO — exact sample layout */}
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="kicker">Today&apos;s overview</div>
          <h1 className="font-display text-[clamp(1.75rem,2.8vw,2.35rem)] text-[var(--text-primary)] leading-[1.15] mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              {getTimeGreeting()}
              {settings.userName.trim() === 'My' ? '' : ','}
            </span>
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
                  className="w-44 sm:w-52 px-2.5 py-0.5 rounded-xl bg-[var(--bg-input)] border border-[var(--positive-border)] font-display text-2xl sm:text-3xl text-[var(--text-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void commitRename()}
                  aria-label="Save display name"
                  className="w-8 h-8 rounded-full bg-[#30d158] text-[#041308] flex items-center justify-center font-bold cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onMouseDown={() => {
                    cancelRenameRef.current = true;
                  }}
                  onClick={cancelRename}
                  aria-label="Cancel rename"
                  className="w-8 h-8 rounded-full bg-[var(--bg-elevated)] text-[var(--text-secondary)] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={startRename}
                aria-label={`Display name ${settings.userName}. Click to rename.`}
                className="group inline-flex items-center gap-1.5 border-b-2 border-dashed border-[var(--positive-border)] hover:border-[var(--positive)] cursor-pointer transition-colors"
              >
                <span>
                  {settings.userName.trim() === 'My'
                    ? 'there'
                    : settings.userName}
                </span>
                <Pencil className="w-4 h-4 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
            )}
          </h1>
          <p className="text-sm sm:text-[0.95rem] text-[var(--text-secondary)] mt-1.5 max-w-[58ch]">
            One calm view of today&apos;s balance, your three focus rings, and instant 1-tap logging.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {onOpenFocusTimer && (
            <Button variant="secondary" onClick={onOpenFocusTimer}>
              Focus Timer
            </Button>
          )}
          {onOpenShutdown && (
            <Button variant="secondary" onClick={onOpenShutdown}>
              Nightly Check-in
            </Button>
          )}
          <Button variant="secondary" onClick={() => setRoute('reports')}>
            View Progress
          </Button>
          <Button variant="positive" onClick={() => openTrackerForDate(todayKey)}>
            + Log Today
          </Button>
        </div>
      </section>

      {/* HERO BENTO ROW: Activity Rings + Today's Point Balance */}
      <section className="grid grid-cols-1 lg:grid-cols-[1.25fr_0.95fr] gap-5">
        {/* Left: Activity Rings */}
        <article className="surface-card p-5 sm:p-6 relative overflow-hidden">
          <div
            aria-hidden="true"
            className="ambient-glow"
            style={{
              background:
                todayScore < 0
                  ? 'radial-gradient(circle, #ff453a 0%, transparent 70%)'
                  : 'radial-gradient(circle, #30d158 0%, transparent 70%)',
            }}
          />
          <div className="relative flex items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="font-display text-xl text-[var(--text-primary)]">
                Activity Rings
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Updated live as you log wins
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setGoalsOpen(true)}
                aria-label="Customize activity rings and goals"
                className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11px] font-bold bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3" />
                Customize
              </button>
              <Badge variant={todayScore >= settings.dailyMinTarget ? 'positive' : 'amber'}>
                {todayScore >= settings.dailyMinTarget
                  ? '✓ Goal Met'
                  : `${pctTarget}% of target`}
              </Badge>
            </div>
          </div>

          <div className="relative flex flex-wrap items-center gap-6 sm:gap-7">
            <div
              className={cn(
                'shrink-0 rounded-full',
                ringsCelebrate && 'animate-[pulseRing_1.15s_ease-out_2]'
              )}
            >
              <ActivityRings rings={activityRingsData} size={196} />
            </div>

            <div className="flex-1 min-w-[12.5rem] space-y-4">
              {activityRingsData.map((ring) => {
                const ringPct = ring.isNegative
                  ? 100
                  : Math.min(100, Math.max(0, Math.round((ring.value / Math.max(1, ring.target)) * 100)));
                return (
                  <div key={ring.id}>
                    <div className="flex items-center justify-between text-xs font-bold text-[var(--text-secondary)] mb-1.5 gap-2">
                      <span className="inline-flex items-center gap-2 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ background: ring.colorFrom }}
                        />
                        <span className="truncate">{ring.label}</span>
                      </span>
                      <span
                        className="tabular-nums shrink-0"
                        style={{ color: ring.colorTo }}
                      >
                        {ring.displayValue} / {ring.target}
                        {ring.unit === 'units' ? ' units' : ''}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${ringPct}%`,
                          background: `linear-gradient(90deg, ${ring.colorFrom}, ${ring.colorTo})`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </article>

        {/* Right: Today's Point Balance */}
        <article className="surface-card p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="kicker">Today&apos;s Point Balance</div>
            <div
              key={scorePopKey}
              className={cn(
                'font-display text-[clamp(2.4rem,4vw,3.3rem)] leading-none tabular-nums mt-2 inline-block',
                scorePopKey > 0 && 'score-pop',
                todayScore >= 0 ? 'text-[var(--positive)]' : 'text-[var(--negative)]'
              )}
            >
              {formatSigned(todayScore)} pts
            </div>
            <p className="text-sm text-[var(--text-secondary)] mt-2">
              {todayEff !== null ? (
                <>
                  <strong>{todayEff}% efficiency</strong>
                </>
              ) : (
                'Start logging to see efficiency'
              )}
              {todayRate !== null && (
                <> · {todayRate} pts/hr ({todayHours}h active)</>
              )}
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              <Badge variant="neutral" className="bg-[var(--cat-study-soft)] text-[var(--cat-study)] border-transparent tabular-nums">
                {Math.round(streakStats.consistencyScore)}% weekly consistency
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[var(--positive-soft)] border border-[var(--positive-border)] px-4 py-3.5">
              <div className="kicker text-[var(--positive)]">Wins</div>
              <div
                key={`pos-${scorePopKey}`}
                className={cn(
                  'font-display text-3xl text-[var(--positive)] tabular-nums mt-1',
                  scorePopKey > 0 && 'score-pop'
                )}
              >
                +{todayPos}
              </div>
            </div>
            <div className="rounded-2xl bg-[var(--negative-soft)] border border-[var(--negative-border)] px-4 py-3.5">
              <div className="kicker text-[var(--negative)]">Penalties</div>
              <div className="font-display text-3xl text-[var(--negative)] tabular-nums mt-1">
                {todayNeg}
              </div>
            </div>
          </div>
        </article>
      </section>

      {/* MIDDLE ROW: Quick Log Wins + This Week's Rhythm */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <article className="surface-card p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-xl text-[var(--text-primary)]">
              Quick Log Wins
            </h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openTrackerForDate(todayKey)}
            >
              Open full log →
            </Button>
          </div>
          {positiveActivities.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] py-8 text-center">
              No positive activities yet — add some in Activities.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-[22rem] overflow-y-auto pr-0.5">
              {positiveActivities.map((act) => {
                const current = countByActivity.get(act.id) ?? 0;
                return (
                  <div
                    key={act.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-card-hover)] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                        {act.name}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        <strong className="text-[var(--positive)]">
                          +{act.points} pts
                        </strong>{' '}
                        each
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleQuickAdjust(act.id, -1)}
                        disabled={incrementingId === act.id || current <= 0}
                        aria-label={`Decrease ${act.name}`}
                        className="w-9 h-9 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)] font-bold text-base flex items-center justify-center hover:border-[var(--positive-border)] active:scale-90 transition-all cursor-pointer disabled:opacity-35"
                      >
                        −
                      </button>
                      <span
                        aria-live="polite"
                        className="min-w-[1.6rem] text-center font-bold text-sm tabular-nums text-[var(--text-primary)]"
                      >
                        {current}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleQuickAdjust(act.id, 1)}
                        disabled={incrementingId === act.id}
                        aria-label={`Increase ${act.name}`}
                        className="w-9 h-9 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[var(--text-primary)] font-bold text-base flex items-center justify-center hover:bg-[#30d158] hover:text-[#041308] hover:border-[#30d158] active:scale-90 transition-all cursor-pointer disabled:opacity-45"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </article>

        <article className="surface-card p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-xl text-[var(--text-primary)]">
                This Week&apos;s Rhythm
              </h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 tabular-nums">
                {formatSigned(weekReport.totalScore)} pts total ·{' '}
                {formatSigned(Math.round(paceBuffer.buffer))} pts vs pace
              </p>
            </div>
            <Badge variant={paceBuffer.buffer >= 0 ? 'positive' : 'amber'}>
              {paceBuffer.buffer >= 0 ? 'On Track' : 'Behind Pace'}
            </Badge>
          </div>

          <SampleWeekCapsuleChart
            bars={weekBars}
            dailyTarget={settings.dailyMinTarget}
            onSelectDate={openTrackerForDate}
          />

          <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
            <span>
              {frozenLabels.length > 0
                ? `${frozenLabels.join(', ')} marked as Freeze`
                : 'No freeze days this week'}
            </span>
            <Button variant="ghost" size="sm" onClick={() => setRoute('history')}>
              Browse history →
            </Button>
          </div>
        </article>
      </section>

      {/* BOTTOM ROW: Your Focus Tracks */}
      <section>
        <div className="mb-3.5">
          <h2 className="font-display text-xl text-[var(--text-primary)]">
            Your Focus Tracks
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Personalize your Activities, Rings, and Daily Target in seconds.
          </p>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {FOCUS_TRACKS.map((p) => {
            const Icon = p.icon;
            const active = activePresetSet.has(p.id as never);
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                onClick={onOpenPersonalize}
                className={cn(
                  'surface-card p-5 flex flex-col items-center text-center gap-2.5 cursor-pointer group hover:-translate-y-1 transition-all',
                  active && 'border-[var(--positive-border)] ring-2 ring-[var(--positive-soft)]'
                )}
              >
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center transition-transform group-hover:scale-105 group-hover:-rotate-3"
                  style={{ background: p.bg, color: p.color }}
                >
                  <Icon className="w-8 h-8" />
                </div>
                <div className="font-display text-base text-[var(--text-primary)]">
                  {p.title}
                </div>
                <Badge variant="neutral">{p.cat}</Badge>
              </button>
            );
          })}
        </div>
      </section>

      {goalsOpen && (
        <GoalsModal open={goalsOpen} onClose={() => setGoalsOpen(false)} />
      )}
    </div>
  );
}

function SampleWeekCapsuleChart({
  bars,
  dailyTarget,
  onSelectDate,
}: {
  bars: WeekBarDatum[];
  dailyTarget: number;
  onSelectDate: (dateKey: string) => void;
}) {
  const tipRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<{
    idx: number;
    pctX: number;
    lbl: string;
    valText: string;
    status: string;
    color: string;
  } | null>(null);

  const W = 460;
  const H = 220;
  const pL = 28;
  const pR = 6;
  const pT = 16;
  const pB = 26;

  const vals = bars.map((d) => (d.frozen ? 0 : d.score));
  const maxV = Math.max(15, dailyTarget + 2, ...vals);
  const minV = Math.min(-4, ...vals);
  const span = Math.max(1, maxV - minV);
  const yOf = (v: number) => pT + ((maxV - v) / span) * (H - pT - pB);
  const zeroY = yOf(0);
  const colW = (W - pL - pR) / 7;
  const barW = Math.min(38, colW * 0.62);
  const gridLines = [maxV, dailyTarget, 0, minV].filter(
    (v, i, arr) => arr.indexOf(v) === i
  );

  const tipLeft = hovered ? computeTooltipLeftStyle(tipRef.current, hovered.pctX) : '50%';

  return (
    <div
      className="chart-stage flex-1 flex items-center"
      onMouseLeave={() => setHovered(null)}
    >
      <div
        ref={tipRef}
        role="tooltip"
        style={{ left: tipLeft }}
        className={cn('glass-tooltip', hovered && 'visible')}
      >
        {hovered && (
          <>
            <div className="kicker text-[0.65rem]">{hovered.lbl}</div>
            <div
              className="font-display text-xl tabular-nums leading-tight my-0.5"
              style={{ color: hovered.color }}
            >
              {hovered.valText}
            </div>
            <div className="text-[11px] font-bold text-[var(--text-secondary)]">
              {hovered.status}
            </div>
          </>
        )}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        className="pro-bars-stage block w-full h-auto max-h-68 overflow-visible"
        role="img"
        aria-label="Interactive weekly CBE capsule bar chart"
      >
        <defs>
          <linearGradient id="dash-wk-pos" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#92e82a" />
            <stop offset="100%" stopColor="#30d158" />
          </linearGradient>
          <linearGradient id="dash-wk-neg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ff6961" />
            <stop offset="100%" stopColor="#ff453a" />
          </linearGradient>
          <linearGradient id="dash-wk-today" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(48,209,88,0.45)" />
            <stop offset="100%" stopColor="rgba(48,209,88,0.12)" />
          </linearGradient>
        </defs>

        {gridLines.map((gv) => {
          const gy = yOf(gv);
          const isTarget = gv === dailyTarget;
          const isZero = gv === 0;
          return (
            <g key={gv}>
              <line
                x1={pL}
                y1={gy}
                x2={W - pR}
                y2={gy}
                stroke={
                  isTarget
                    ? 'rgba(48,209,88,0.42)'
                    : isZero
                      ? 'var(--border-strong)'
                      : 'var(--border-subtle)'
                }
                strokeWidth={isZero ? 1.2 : 1}
                strokeDasharray={isTarget ? '4 4' : isZero ? undefined : '2 4'}
              />
              <text
                x={pL - 6}
                y={gy + 3.5}
                textAnchor="end"
                style={{
                  fontSize: '9.5px',
                  fontWeight: 700,
                  fill: isTarget ? 'var(--positive)' : 'var(--text-muted)',
                }}
              >
                {gv > 0 ? `+${gv}` : gv}
              </text>
            </g>
          );
        })}

        {bars.map((d, i) => {
          const v = vals[i];
          const cx = pL + colW * i + colW / 2;
          const bx = cx - barW / 2;
          const status = d.frozen
            ? 'Rest Freeze'
            : !d.hasEntry
              ? d.today
                ? 'Today (unlogged)'
                : 'No entry'
              : v >= dailyTarget
                ? 'Goal Met'
                : v < 0
                  ? 'Penalty Day'
                  : d.today
                    ? 'Today (live)'
                    : 'Logged';
          const statusColor = d.frozen
            ? 'var(--cat-study)'
            : v >= dailyTarget
              ? 'var(--positive)'
              : v < 0
                ? 'var(--negative)'
                : 'var(--text-secondary)';
          const barTop = v >= 0 ? yOf(v) : zeroY;
          const barH = d.frozen
            ? 6
            : v === 0
              ? 4
              : Math.max(5, Math.abs(yOf(v) - zeroY));
          const fill = d.frozen
            ? 'rgba(50,173,230,0.48)'
            : d.today && v >= 0
              ? 'url(#dash-wk-today)'
              : v < 0
                ? 'url(#dash-wk-neg)'
                : d.hasEntry
                  ? 'url(#dash-wk-pos)'
                  : 'var(--bg-elevated)';
          const yRect = d.frozen ? zeroY - 3 : v === 0 ? zeroY - 4 : barTop;
          const stroke = d.today ? (v < 0 ? '#ff6961' : '#30d158') : 'none';
          const showTip = () =>
            setHovered({
              idx: i,
              pctX: (cx / W) * 100,
              lbl: d.lbl,
              valText: d.frozen ? 'Rest Day' : `${formatSigned(v)} pts`,
              status,
              color: statusColor,
            });

          return (
            <g
              key={d.date}
              className="bar-slot"
              tabIndex={0}
              role="button"
              aria-label={`${d.lbl}: ${d.frozen ? 'Rest freeze' : `${formatSigned(v)} pts`}, ${status}`}
              onClick={() => onSelectDate(d.date)}
              onMouseEnter={showTip}
              onFocus={showTip}
              onBlur={() => setHovered(null)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectDate(d.date);
                }
              }}
            >
              <rect
                x={cx - colW / 2 + 2}
                y={pT}
                width={colW - 4}
                height={H - pT - pB}
                rx={8}
                fill="transparent"
              />
              <rect
                className={v < 0 ? 'pro-bar-pill-neg' : 'pro-bar-pill'}
                x={bx}
                y={yRect}
                width={barW}
                height={barH}
                rx={7}
                fill={fill}
                stroke={stroke}
                strokeWidth={d.today ? 1.6 : 0}
                strokeDasharray={d.today ? '4 3' : undefined}
                style={{ animationDelay: `${i * 45}ms` }}
              />
              {v >= dailyTarget && !d.frozen && (
                <circle
                  cx={cx}
                  cy={yRect + 5}
                  r={2}
                  fill="rgba(255,255,255,0.65)"
                />
              )}
              <text
                x={cx}
                y={H - 8}
                textAnchor="middle"
                style={{
                  fontSize: '10.5px',
                  fontWeight: 700,
                  fill: d.today ? 'var(--positive)' : 'var(--text-muted)',
                }}
              >
                {d.lbl}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
