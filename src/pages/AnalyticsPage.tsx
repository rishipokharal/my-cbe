import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Layers,
  PencilLine,
  Plus,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useCBE } from '../context/CBEContext';
import {
  buildAnalyticsSeries,
  calculateActivityCorrelations,
  calculateDomainBalance,
} from '../lib/calculations';
import {
  formatFullDate,
  formatShortDate,
  getWeekBounds,
  shiftDateKey,
  shiftWeekStart,
} from '../lib/dates';
import { cn } from '../lib/cn';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';

type RangeDays = 7 | 30 | 90;

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_TAG_BADGE: Record<
  'rest' | 'exam' | 'sick',
  { label: string; variant: 'neutral' | 'amber' | 'negative' }
> = {
  rest: { label: 'Rest', variant: 'neutral' },
  exam: { label: 'Exam', variant: 'amber' },
  sick: { label: 'Sick', variant: 'negative' },
};

function formatSigned(n: number) {
  return n > 0 ? `+${n}` : String(n);
}

function formatShortMonth(label: string) {
  return label.split(' ')[0]?.slice(0, 3) ?? label;
}

export function AnalyticsPage() {
  const { entries, entriesMap, settings, streakStats, todayKey, openTrackerForDate } =
    useCBE();
  const [rangeDays, setRangeDays] = useState<RangeDays>(30);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);

  const analytics = useMemo(
    () => buildAnalyticsSeries(entries, rangeDays, todayKey),
    [entries, rangeDays, todayKey]
  );

  const domainBalance = useMemo(
    () => calculateDomainBalance(analytics.rangeEntries),
    [analytics.rangeEntries]
  );

  const correlations = useMemo(
    () => calculateActivityCorrelations(entries),
    [entries]
  );

  // True Mon–Sun × 12-week Calendar Heatmap (7 rows × 12 week columns)
  const heatmapWeeks = useMemo(() => {
    const currentWeekStart = getWeekBounds(todayKey).weekStart;
    return Array.from({ length: 12 }, (_, colIdx) => {
      const weekStart = shiftWeekStart(currentWeekStart, colIdx - 11);
      const days = Array.from({ length: 7 }, (_, rowIdx) => {
        const date = shiftDateKey(weekStart, rowIdx);
        const isFuture = date > todayKey;
        const entry = isFuture ? null : (entriesMap.get(date) ?? null);
        return { date, entry, isFuture };
      });
      return {
        weekStart,
        label: formatShortDate(weekStart),
        days,
      };
    });
  }, [entriesMap, todayKey]);

  const activeSelectedDate =
    selectedDate <= todayKey ? selectedDate : todayKey;
  const selectedEntry = entriesMap.get(activeSelectedDate) ?? null;
  const selectedTag =
    selectedEntry?.dayTag && selectedEntry.dayTag !== 'normal'
      ? DAY_TAG_BADGE[selectedEntry.dayTag]
      : null;

  const monthlyChartData = useMemo(
    () =>
      analytics.monthlySeries.map((m) => ({
        ...m,
        shortLabel: formatShortMonth(m.label),
      })),
    [analytics.monthlySeries]
  );

  const heatmapColor = (score: number | null) => {
    if (score === null) return 'var(--bg-elevated)';
    if (score <= -5) return '#dc2626';
    if (score < 0) return 'rgba(239, 68, 68, 0.55)';
    if (score === 0) return 'rgba(161, 161, 170, 0.35)';
    if (score < settings.dailyMinTarget * 0.6) return 'rgba(34, 197, 94, 0.28)';
    if (score < settings.dailyMinTarget) return 'rgba(34, 197, 94, 0.5)';
    if (score < settings.dailyMinTarget * 1.6) return 'rgba(34, 197, 94, 0.78)';
    return '#22c55e';
  };

  const heatmapScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = heatmapScrollRef.current;
    if (el) {
      el.scrollLeft = el.scrollWidth;
    }
  }, [entries.length]);

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={<BarChart3 className="w-5 h-5" />}
        title="No analytics data yet"
        description="Analytics charts, comparisons, activity contributions, and your consistency heatmap populate strictly from real saved daily records."
        action={
          <Button
            variant="positive"
            onClick={() => openTrackerForDate(todayKey)}
          >
            <Plus className="w-4 h-4" />
            Log Your First Day
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Range Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">Performance Window</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            {analytics.daysLogged} logged days in the last {rangeDays} days • Real saved data only
          </p>
        </div>
        <div className="inline-flex rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-1 self-start">
          {([7, 30, 90] as RangeDays[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setRangeDays(d)}
              className={cn(
                'px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer tabular-nums',
                rangeDays === d
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              )}
            >
              {d} Days
            </button>
          ))}
        </div>
      </div>

      {/* KPI Summary Strip — paired 2 / 3 / 6 grid (no orphan card) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-3">
        <div className="surface-card p-3.5 sm:p-4">
          <div className="text-xs text-[var(--text-muted)]">Period Total</div>
          <div
            className={cn(
              'text-2xl font-bold tabular-nums mt-1',
              analytics.totalScore > 0
                ? 'text-[var(--positive)]'
                : analytics.totalScore < 0
                  ? 'text-[var(--negative)]'
                  : ''
            )}
          >
            {formatSigned(analytics.totalScore)}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-1 tabular-nums">
            +{analytics.totalPositive} / {analytics.totalNegative}
          </div>
        </div>
        <div className="surface-card p-3.5 sm:p-4">
          <div className="text-xs text-[var(--text-muted)]">Daily Average</div>
          <div className="text-2xl font-bold tabular-nums mt-1">
            {analytics.daysLogged > 0 ? analytics.averageScore : '—'}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-1">
            Across {analytics.daysLogged} logged days
          </div>
        </div>
        <div className="surface-card p-3.5 sm:p-4">
          <div className="flex items-center gap-1.5 text-xs text-[var(--positive)]">
            <Activity className="w-3.5 h-3.5" />
            Consistency
          </div>
          <div className="text-2xl font-bold tabular-nums mt-1">
            {Math.round(streakStats.consistencyScore)}%
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-1 tabular-nums">
            Loop score
            {streakStats.frozenDaysCount > 0
              ? ` • ${streakStats.frozenDaysCount} frozen`
              : ''}
          </div>
        </div>
        <div className="surface-card p-3.5 sm:p-4">
          <div className="text-xs text-[var(--text-muted)]">Vs Prior {rangeDays}d</div>
          <div
            className={cn(
              'text-2xl font-bold tabular-nums mt-1',
              analytics.improvementPercent !== null
                ? analytics.improvementPercent > 0
                  ? 'text-[var(--positive)]'
                  : analytics.improvementPercent < 0
                    ? 'text-[var(--negative)]'
                    : ''
                : ''
            )}
          >
            {analytics.prevLogged === 0
              ? '—'
              : analytics.improvementPercent !== null
                ? `${analytics.improvementPercent > 0 ? '+' : ''}${analytics.improvementPercent}%`
                : formatSigned(analytics.totalScore - analytics.prevTotal)}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-1">
            {analytics.prevLogged === 0
              ? 'No prior window data'
              : `Prev: ${formatSigned(analytics.prevTotal)}`}
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            analytics.bestDay && openTrackerForDate(analytics.bestDay.date)
          }
          className="surface-card surface-card-interactive p-3.5 sm:p-4 text-left cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-xs text-[var(--positive)]">
            <Trophy className="w-3.5 h-3.5" />
            Best Day
          </div>
          <div className="text-2xl font-bold tabular-nums text-[var(--positive)] mt-1">
            {analytics.bestDay ? formatSigned(analytics.bestDay.score) : '—'}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-1">
            {analytics.bestDay ? formatShortDate(analytics.bestDay.date) : '—'}
          </div>
        </button>
        <button
          type="button"
          onClick={() =>
            analytics.worstDay && openTrackerForDate(analytics.worstDay.date)
          }
          className="surface-card surface-card-interactive p-3.5 sm:p-4 text-left cursor-pointer"
        >
          <div className="flex items-center gap-1.5 text-xs text-[var(--negative)]">
            <TrendingDown className="w-3.5 h-3.5" />
            Worst Day
          </div>
          <div className="text-2xl font-bold tabular-nums text-[var(--negative)] mt-1">
            {analytics.worstDay ? formatSigned(analytics.worstDay.score) : '—'}
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-1">
            {analytics.worstDay ? formatShortDate(analytics.worstDay.date) : '—'}
          </div>
        </button>
      </div>

      {/* Daily Score History (Area/Line Chart) */}
      <div className="surface-card p-5">
        <div className="flex items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-semibold">Daily CBE Score History</h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Last {rangeDays} calendar days • Green dashed line = daily minimum ({settings.dailyMinTarget} pts)
            </p>
          </div>
        </div>
        <div
          className="h-68 w-full"
          role="img"
          aria-label={`Daily CBE score area chart for the last ${rangeDays} days`}
        >
          <ResponsiveContainer width="100%" height="100%" debounce={100}>
            <AreaChart
              data={analytics.dailySeries}
              margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
            >
              <defs>
                <linearGradient id="cbeScoreGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22c55e" stopOpacity={0.32} />
                  <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke="var(--chart-grid)"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                minTickGap={22}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload as (typeof analytics.dailySeries)[number];
                  return (
                    <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--tooltip-bg)] px-3 py-2 text-xs shadow-xl">
                      <div className="font-semibold">
                        {formatShortDate(d.date)}
                      </div>
                      {d.hasEntry ? (
                        <div className="mt-1 space-y-0.5 tabular-nums">
                          <div>
                            Score:{' '}
                            <span
                              className={
                                d.score >= 0
                                  ? 'text-[var(--positive)] font-semibold'
                                  : 'text-[var(--negative)] font-semibold'
                              }
                            >
                              {formatSigned(d.score)}
                            </span>
                          </div>
                          <div className="text-[var(--positive)]">
                            Positive: +{d.positiveTotal}
                          </div>
                          <div className="text-[var(--negative)]">
                            Negative: {d.negativeTotal}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-1 text-[var(--text-muted)]">
                          Not logged
                        </div>
                      )}
                    </div>
                  );
                }}
              />
              <ReferenceLine y={0} stroke="var(--border-strong)" />
              <ReferenceLine
                y={settings.dailyMinTarget}
                stroke="#22c55e"
                strokeDasharray="4 4"
                strokeOpacity={0.5}
              />
              <Area
                type="monotone"
                dataKey="score"
                stroke="#22c55e"
                strokeWidth={2}
                fill="url(#cbeScoreGrad)"
                activeDot={{ r: 5, fill: '#22c55e' }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Weekly + Monthly Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="surface-card p-5">
          <h3 className="text-sm font-semibold">Weekly CBE Score</h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 mb-4">
            Total score per week (Mon–Sun)
          </p>
          <div
            className="h-60 w-full"
            role="img"
            aria-label="Weekly CBE score bar chart"
          >
            <ResponsiveContainer width="100%" height="100%" debounce={100}>
              <BarChart
                data={analytics.weeklySeries}
                margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="var(--chart-grid)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const w = payload[0].payload as (typeof analytics.weeklySeries)[number];
                    return (
                      <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--tooltip-bg)] px-3 py-2 text-xs shadow-xl">
                        <div className="font-semibold">{w.rangeLabel}</div>
                        <div className="mt-1 tabular-nums space-y-0.5">
                          <div>Total: {formatSigned(w.score)}</div>
                          <div className="text-[var(--text-muted)]">
                            {w.daysLogged}/7 days • Avg {w.average}
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <ReferenceLine y={0} stroke="var(--border-strong)" />
                <Bar dataKey="score" radius={[6, 6, 3, 3]} maxBarSize={36}>
                  {analytics.weeklySeries.map((w) => (
                    <Cell
                      key={w.weekStart}
                      fill={
                        w.daysLogged === 0
                          ? 'rgba(161,161,170,0.14)'
                          : w.score < 0
                            ? '#ef4444'
                            : '#22c55e'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card p-5">
          <h3 className="text-sm font-semibold">Monthly Performance</h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 mb-4">
            Total score across the last 6 months
          </p>
          <div
            className="h-60 w-full"
            role="img"
            aria-label="Monthly performance bar chart for the last 6 months"
          >
            <ResponsiveContainer width="100%" height="100%" debounce={100}>
              <BarChart
                data={monthlyChartData}
                margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="var(--chart-grid)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="shortLabel"
                  interval={0}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const m = payload[0].payload as (typeof monthlyChartData)[number];
                    return (
                      <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--tooltip-bg)] px-3 py-2 text-xs shadow-xl">
                        <div className="font-semibold">{m.label}</div>
                        <div className="mt-1 tabular-nums space-y-0.5">
                          <div>Total: {formatSigned(m.score)}</div>
                          <div className="text-[var(--text-muted)]">
                            {m.daysLogged} days • Avg {m.average}
                          </div>
                        </div>
                      </div>
                    );
                  }}
                />
                <ReferenceLine y={0} stroke="var(--border-strong)" />
                <Bar dataKey="score" radius={[6, 6, 3, 3]} maxBarSize={42}>
                  {monthlyChartData.map((m) => (
                    <Cell
                      key={m.monthKey}
                      fill={
                        m.daysLogged === 0
                          ? 'rgba(161,161,170,0.14)'
                          : m.score < 0
                            ? '#ef4444'
                            : '#34d399'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Positive vs Negative Comparison */}
      <div className="surface-card p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-4">
          <div>
            <h3 className="text-sm font-semibold">
              Positive vs Negative Points
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Stacked comparison of earned output against distractions &amp; penalties
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="positive">
              <TrendingUp className="w-3 h-3" />+{analytics.totalPositive}
            </Badge>
            <Badge variant="negative">
              <TrendingDown className="w-3 h-3" />
              {analytics.totalNegative}
            </Badge>
          </div>
        </div>
        <div
          className="h-60 w-full"
          role="img"
          aria-label="Positive versus negative points stacked bar chart"
        >
          <ResponsiveContainer width="100%" height="100%" debounce={100}>
            <BarChart
              data={analytics.dailySeries}
              margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
            >
              <CartesianGrid
                stroke="var(--chart-grid)"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                minTickGap={22}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
              />
              <Tooltip
                cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                contentStyle={{
                  backgroundColor: 'var(--tooltip-bg)',
                  borderColor: 'var(--border-strong)',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar
                dataKey="positiveTotal"
                name="Positive Points"
                stackId="pn"
                fill="#22c55e"
                maxBarSize={20}
                radius={[0, 0, 0, 0]}
              />
              <Bar
                dataKey="negativeMagnitude"
                name="Negative Penalties (abs)"
                stackId="pn"
                fill="#ef4444"
                maxBarSize={20}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Domain Balance + Activity Impact Correlations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 surface-card p-5">
          <div className="flex items-center gap-2 mb-1">
            <Layers className="w-4 h-4 text-[var(--positive)]" />
            <h3 className="text-sm font-semibold">Domain Balance</h3>
          </div>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Point split across life domains in the last {rangeDays} days
          </p>
          {domainBalance.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">
              No domain points logged in this window.
            </p>
          ) : (
            <div className="space-y-3">
              {domainBalance.map((d) => {
                const absNet = Math.abs(d.net);
                const maxShare = Math.max(
                  1,
                  ...domainBalance.map((x) => Math.abs(x.share))
                );
                const barWidth = Math.max(
                  4,
                  Math.round((Math.abs(d.share) / maxShare) * 100)
                );
                const isNeg = d.net < 0;
                return (
                  <div key={d.category}>
                    <div className="flex items-baseline justify-between gap-2 text-xs mb-1">
                      <span className="font-medium text-[var(--text-primary)]">
                        {d.label}
                      </span>
                      <span className="tabular-nums shrink-0">
                        <span className="text-[var(--text-muted)] mr-2">
                          {Math.round(d.share)}%
                        </span>
                        <span
                          className={cn(
                            'font-semibold',
                            isNeg
                              ? 'text-[var(--negative)]'
                              : absNet === 0
                                ? 'text-[var(--text-muted)]'
                                : 'text-[var(--positive)]'
                          )}
                        >
                          {formatSigned(d.net)} pts
                        </span>
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-300',
                          isNeg ? 'bg-[var(--negative)]' : 'bg-[var(--positive)]'
                        )}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                    <div className="flex items-center gap-2.5 text-[10px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                      <span className="text-[var(--positive)]">
                        +{d.positive}
                      </span>
                      <span className="text-[var(--negative)]">
                        {d.negative}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 surface-card p-5">
          <div className="flex items-center gap-2 mb-1">
            <Sparkles className="w-4 h-4 text-[var(--positive)]" />
            <h3 className="text-sm font-semibold">
              Activity Impact Correlations
            </h3>
          </div>
          <p className="text-xs text-[var(--text-muted)] mb-4">
            Average daily CBE score on days <strong>with</strong> vs{' '}
            <strong>without</strong> each activity (all logged non-frozen days)
          </p>
          {correlations.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">
              Log a few more days to unlock impact correlations.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {correlations.slice(0, 8).map((c) => {
                const lowSample = c.daysWith < 3 || c.daysWithout < 3;
                return (
                  <div
                    key={c.activityId}
                    className="rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3 py-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-medium text-[var(--text-primary)] leading-snug">
                        {c.activityName}
                      </span>
                      <Badge
                        variant={
                          c.delta > 0
                            ? 'positive'
                            : c.delta < 0
                              ? 'negative'
                              : 'neutral'
                        }
                        className="shrink-0"
                      >
                        {c.delta > 0 ? `+${c.delta.toFixed(1)}` : c.delta.toFixed(1)}{' '}
                        avg
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-[var(--text-muted)] mt-1 tabular-nums">
                      <span>
                        With: <strong className="text-[var(--text-secondary)]">{c.avgWith.toFixed(1)}</strong> ({c.daysWith}d) • Without: <strong className="text-[var(--text-secondary)]">{c.avgWithout.toFixed(1)}</strong> ({c.daysWithout}d)
                      </span>
                      {lowSample && (
                        <span className="text-[var(--amber)] text-[10px]">
                          Low sample (&lt;3d)
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Activity-wise Contribution + True Mon–Sun Calendar Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 surface-card p-5">
          <h3 className="text-sm font-semibold">
            Activity-wise Point Contribution
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 mb-4">
            Net points contributed over the last {rangeDays} days
          </p>
          {analytics.activityContributions.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-8 text-center">
              No activities logged in this window.
            </p>
          ) : (
            <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
              {(() => {
                const maxAbs = Math.max(
                  1,
                  ...analytics.activityContributions.map((a) =>
                    Math.abs(a.totalPoints)
                  )
                );
                return analytics.activityContributions.map((c) => {
                  const pct = Math.max(
                    4,
                    Math.round((Math.abs(c.totalPoints) / maxAbs) * 100)
                  );
                  const isPos = c.totalPoints >= 0;
                  return (
                    <div key={c.activityId}>
                      <div className="flex items-start justify-between gap-2 text-xs mb-1">
                        <span className="text-[var(--text-primary)] font-medium leading-snug line-clamp-2">
                          {c.activityName}
                        </span>
                        <span className="shrink-0 tabular-nums whitespace-nowrap">
                          <span className="text-[var(--text-muted)] mr-1.5">
                            {c.totalCount}×
                          </span>
                          <span
                            className={cn(
                              'font-semibold',
                              isPos
                                ? 'text-[var(--positive)]'
                                : 'text-[var(--negative)]'
                            )}
                          >
                            {formatSigned(c.totalPoints)} pts
                          </span>
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                        <div
                          className={cn(
                            'h-full rounded-full transition-all duration-300',
                            isPos ? 'bg-[var(--positive)]' : 'bg-[var(--negative)]'
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </div>

        {/* True Mon–Sun × 12-week Calendar Heatmap */}
        <div className="lg:col-span-7 surface-card p-5 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold">Consistency Heatmap</h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Mon–Sun × 12 weeks • Tap any tile to inspect details
              </p>
            </div>
          </div>

          <div ref={heatmapScrollRef} className="overflow-x-auto pb-2 -mx-1 px-1">
            <div className="inline-flex flex-col gap-1.5 min-w-max">
              {/* Column grid: weekday labels + 12 week columns */}
              <div className="flex gap-1.5">
                <div className="flex flex-col gap-1.5 pr-1 shrink-0 w-7">
                  {WEEKDAY_LABELS.map((wd, rowIdx) => (
                    <div
                      key={wd}
                      className="h-[30px] sm:h-[32px] flex items-center text-[10px] font-medium text-[var(--text-muted)]"
                    >
                      {rowIdx === 0 || rowIdx === 2 || rowIdx === 4
                        ? wd.charAt(0)
                        : ''}
                    </div>
                  ))}
                </div>

                {heatmapWeeks.map((week) => (
                  <div key={week.weekStart} className="flex flex-col gap-1.5">
                    {week.days.map(({ date, entry, isFuture }) => {
                      const isToday = date === todayKey;
                      const isSelected = date === activeSelectedDate;
                      const label = isFuture
                        ? `${formatShortDate(date)}: Future date`
                        : entry
                          ? `${formatShortDate(date)}: ${formatSigned(entry.score)} pts (+${entry.positiveTotal} / ${entry.negativeTotal})`
                          : `${formatShortDate(date)}: Not logged`;
                      return (
                        <button
                          key={date}
                          type="button"
                          disabled={isFuture}
                          aria-label={label}
                          aria-pressed={isSelected}
                          onClick={() => setSelectedDate(date)}
                          className={cn(
                            'w-[30px] h-[30px] sm:w-[32px] sm:h-[32px] rounded-md border transition-transform cursor-pointer',
                            isFuture
                              ? 'opacity-25 cursor-default border-[var(--border-subtle)] bg-[var(--bg-elevated)]'
                              : 'hover:scale-105 border-[var(--border-subtle)]',
                            isToday &&
                              'ring-2 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-card)]',
                            isSelected &&
                              !isToday &&
                              'ring-2 ring-[var(--positive)] ring-offset-1 ring-offset-[var(--bg-card)]'
                          )}
                          style={
                            isFuture
                              ? undefined
                              : {
                                  backgroundColor: heatmapColor(
                                    entry ? entry.score : null
                                  ),
                                }
                          }
                        />
                      );
                    })}
                  </div>
                ))}
              </div>

              {/* Start/mid/end week captions */}
              <div className="flex justify-between pl-8 text-[10px] text-[var(--text-muted)] tabular-nums">
                <span>{heatmapWeeks[0]?.label}</span>
                <span>{heatmapWeeks[6]?.label}</span>
                <span>{heatmapWeeks[11]?.label}</span>
              </div>
            </div>
          </div>

          {/* Interactive Selected Tile Detail Bar */}
          <div className="mt-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {formatFullDate(activeSelectedDate)}
                </span>
                {activeSelectedDate === todayKey && (
                  <Badge variant="neutral" className="px-1.5 py-0 text-[10px]">
                    Today
                  </Badge>
                )}
                {selectedTag && (
                  <Badge
                    variant={selectedTag.variant}
                    className="px-1.5 py-0 text-[10px]"
                  >
                    {selectedTag.label}
                  </Badge>
                )}
              </div>
              {selectedEntry ? (
                <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                  Score:{' '}
                  <strong
                    className={
                      selectedEntry.score > 0
                        ? 'text-[var(--positive)]'
                        : selectedEntry.score < 0
                          ? 'text-[var(--negative)]'
                          : 'text-[var(--text-primary)]'
                    }
                  >
                    {formatSigned(selectedEntry.score)}
                  </strong>{' '}
                  • <span className="text-[var(--positive)]">+{selectedEntry.positiveTotal}</span>{' '}
                  / <span className="text-[var(--negative)]">{selectedEntry.negativeTotal}</span>
                </div>
              ) : (
                <div className="text-[11px] text-[var(--text-muted)]">
                  Not logged yet
                </div>
              )}
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => openTrackerForDate(activeSelectedDate)}
              className="shrink-0"
            >
              <PencilLine className="w-3.5 h-3.5" />
              Edit Day
            </Button>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] mt-3 pt-3 border-t border-[var(--border-subtle)]">
            <span>Negative</span>
            <div className="flex items-center gap-1.5">
              <span
                className="w-3 h-3 rounded-sm"
                style={{ backgroundColor: '#dc2626' }}
              />
              <span
                className="w-3 h-3 rounded-sm"
                style={{ backgroundColor: 'rgba(239, 68, 68, 0.55)' }}
              />
              <span
                className="w-3 h-3 rounded-sm border border-[var(--border-subtle)]"
                style={{ backgroundColor: 'var(--bg-elevated)' }}
              />
              <span
                className="w-3 h-3 rounded-sm"
                style={{ backgroundColor: 'rgba(34, 197, 94, 0.35)' }}
              />
              <span
                className="w-3 h-3 rounded-sm"
                style={{ backgroundColor: 'rgba(34, 197, 94, 0.72)' }}
              />
              <span
                className="w-3 h-3 rounded-sm"
                style={{ backgroundColor: '#22c55e' }}
              />
            </div>
            <span>High CBE</span>
          </div>
        </div>
      </div>
    </div>
  );
}
