import { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, Plus } from 'lucide-react';
import { useCBE } from '../context/CBEContext';
import {
  buildAnalyticsSeries,
  calculateActivityCorrelations,
  calculateDomainBalance,
  calculateEfficiencyPercent,
} from '../lib/calculations';
import {
  buildSmoothBezierPath,
  computeTooltipLeftStyle,
  type CurvePoint,
} from '../lib/charts';
import {
  formatShortDate,
  getWeekBounds,
  parseDateKey,
  shiftDateKey,
  shiftWeekStart,
} from '../lib/dates';
import { isMotionReduced } from '../lib/motion';
import { cn } from '../lib/cn';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';

type RangeDays = 7 | 30 | 90;

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

function formatSigned(n: number) {
  return n > 0 ? `+${n}` : String(n);
}

const DOMAIN_COLOR: Record<string, string> = {
  study: '#32ade6',
  content: '#ff9f0a',
  chess: '#30b0c7',
  discipline: '#30d158',
  distraction: '#ff453a',
  custom: '#bf5af2',
};

export function AnalyticsPage() {
  const { entries, settings, streakStats, todayKey, openTrackerForDate } =
    useCBE();
  const [rangeDays, setRangeDays] = useState<RangeDays>(30);

  const analytics = useMemo(
    () => buildAnalyticsSeries(entries, rangeDays, todayKey),
    [entries, rangeDays, todayKey]
  );

  const efficiencyPct = useMemo(
    () =>
      calculateEfficiencyPercent(
        analytics.totalPositive,
        analytics.totalNegative
      ),
    [analytics.totalPositive, analytics.totalNegative]
  );

  const domainBalance = useMemo(
    () => calculateDomainBalance(analytics.rangeEntries),
    [analytics.rangeEntries]
  );

  const correlations = useMemo(
    () => calculateActivityCorrelations(entries),
    [entries]
  );

  // Real last 8 weeks (oldest -> current week)
  const weekly8Data = useMemo(() => {
    const currentWeekStart = getWeekBounds(todayKey).weekStart;
    return Array.from({ length: 8 }, (_, idx) => {
      const offset = idx - 7;
      const ws = shiftWeekStart(currentWeekStart, offset);
      const we = shiftDateKey(ws, 6);
      const wkEntries = entries.filter((e) => e.date >= ws && e.date <= we);
      const score = wkEntries.reduce((s, e) => s + e.score, 0);
      return {
        lbl: offset === 0 ? 'Now' : `W${idx + 1}`,
        range: `${formatShortDate(ws)} – ${formatShortDate(we)}`,
        score,
        days: wkEntries.length,
        current: offset === 0,
      };
    });
  }, [entries, todayKey]);

  const wkTarget = settings.weeklyTarget;
  const wkGoalHits = weekly8Data.filter((w) => w.score >= wkTarget).length;

  // Real Strongest & Watch-Out weekday averages
  const weekdayInsights = useMemo(() => {
    const buckets = Array.from({ length: 7 }, () => ({ sum: 0, count: 0 }));
    for (const e of entries) {
      if (e.dayTag && e.dayTag !== 'normal') continue;
      const d = parseDateKey(e.date).getDay();
      buckets[d].sum += e.score;
      buckets[d].count += 1;
    }
    const ranked = buckets
      .map((b, idx) => ({
        name: WEEKDAY_NAMES[idx],
        avg: b.count > 0 ? b.sum / b.count : null,
        count: b.count,
      }))
      .filter((x): x is { name: string; avg: number; count: number } => x.avg !== null)
      .sort((a, b) => b.avg - a.avg);
    return {
      strongest: ranked[0] ?? null,
      weakest: ranked.length > 1 ? ranked[ranked.length - 1] : null,
    };
  }, [entries]);

  // Smooth curve series built from real daily entries in range
  const curveValues = useMemo(() => {
    const sorted = [...analytics.rangeEntries].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    return sorted.map((e) => ({
      value: e.score,
      label: formatShortDate(e.date),
      date: e.date,
    }));
  }, [analytics.rangeEntries]);

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={<BarChart3 className="w-5 h-5" />}
        title="No analytics data yet"
        description="Your trend curve, last 8 weeks, domain balance, and activity impact populate strictly from real saved daily records."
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
      {/* Range pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--text-muted)]">
          {analytics.daysLogged} logged days in the last {rangeDays} days · Real saved data
        </p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Trends time range">
          {([7, 30, 90] as RangeDays[]).map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={rangeDays === r}
              onClick={() => setRangeDays(r)}
              className={cn(
                'min-h-[36px] px-3.5 rounded-full text-xs font-bold border transition-all cursor-pointer tabular-nums',
                rangeDays === r
                  ? 'bg-[#30d158] text-[#041308] border-[#30d158]'
                  : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-strong)] hover:text-[var(--text-primary)]'
              )}
            >
              {r}d
            </button>
          ))}
        </div>
      </div>

      {/* 3 clean KPI cards matching sample-ui.html */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <article className="surface-card p-5">
          <div className="kicker">Average CBE</div>
          <div
            className={cn(
              'font-display text-4xl tabular-nums mt-1.5',
              analytics.averageScore >= 0
                ? 'text-[var(--positive)]'
                : 'text-[var(--negative)]'
            )}
          >
            {analytics.daysLogged > 0
              ? formatSigned(analytics.averageScore)
              : '—'}
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Per active day ({rangeDays}d window)
          </p>
        </article>
        <article className="surface-card p-5">
          <div className="kicker">Efficiency</div>
          <div className="font-display text-4xl tabular-nums text-[var(--cat-study)] mt-1.5">
            {efficiencyPct !== null ? `${efficiencyPct}%` : '—'}
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Wins vs. total point volume
          </p>
        </article>
        <article className="surface-card p-5">
          <div className="kicker">Consistency Score</div>
          <div className="font-display text-4xl tabular-nums text-[var(--cat-chess)] mt-1.5">
            {Math.round(streakStats.consistencyScore)}%
          </div>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Smoothed streak momentum
          </p>
        </article>
      </section>

      {/* Net Score Trend (Smooth Gradient Area Chart + Magnetic Crosshair) */}
      <section className="surface-card p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="font-display text-xl text-[var(--text-primary)]">
              Net Score Trend
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Scrub across the curve to inspect exact daily scores (last {rangeDays} days).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="neutral">
              Dashed = Target ({formatSigned(settings.dailyMinTarget)})
            </Badge>
          </div>
        </div>
        {curveValues.length < 2 ? (
          <p className="text-sm text-[var(--text-muted)] py-10 text-center">
            Log at least 2 days in this window to draw your trend curve.
          </p>
        ) : (
          <SmoothTrendChart
            key={`trend-${rangeDays}-${curveValues.length}`}
            values={curveValues}
            dailyTarget={settings.dailyMinTarget}
            onSelectDate={openTrackerForDate}
          />
        )}
      </section>

      {/* Weekly Progress (Last 8 Weeks Capsule Bars + 3 live insights) */}
      <section className="surface-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div>
            <h2 className="font-display text-xl text-[var(--text-primary)]">
              Weekly Progress (Last 8 Weeks)
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Green bars hit your weekly target ({formatSigned(wkTarget)} pts).
            </p>
          </div>
          <Badge variant="positive" className="tabular-nums">
            {wkGoalHits} / 8 Weeks Hit Goal
          </Badge>
        </div>

        <Weekly8CapsuleChart data={weekly8Data} wkTarget={wkTarget} />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
          <div className="rounded-xl px-4 py-3 bg-[var(--positive-soft)] border border-[var(--positive-border)]">
            <div className="kicker text-[var(--positive)]">Strongest Day</div>
            <div className="text-sm font-bold mt-1">
              {weekdayInsights.strongest ? (
                <>
                  {weekdayInsights.strongest.name}{' '}
                  <span className="tabular-nums text-[var(--positive)]">
                    {formatSigned(Number(weekdayInsights.strongest.avg.toFixed(1)))} avg
                  </span>
                </>
              ) : (
                '—'
              )}
            </div>
          </div>
          <div className="rounded-xl px-4 py-3 bg-[var(--amber-soft)]">
            <div className="kicker text-[var(--amber)]">Watch Out Day</div>
            <div className="text-sm font-bold mt-1">
              {weekdayInsights.weakest ? (
                <>
                  {weekdayInsights.weakest.name}{' '}
                  <span className="tabular-nums text-[var(--amber)]">
                    {formatSigned(Number(weekdayInsights.weakest.avg.toFixed(1)))} avg
                  </span>
                </>
              ) : (
                '—'
              )}
            </div>
          </div>
          <div className="rounded-xl px-4 py-3 bg-[var(--cat-study-soft)]">
            <div className="kicker text-[var(--cat-study)]">Goal Hit Rate</div>
            <div className="text-sm font-bold tabular-nums mt-1">
              {wkGoalHits} of 8 weeks ({Math.round((wkGoalHits / 8) * 100)}%)
            </div>
          </div>
        </div>
      </section>

      {/* Domain Balance + Activity Impact Correlations */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <article className="surface-card p-5 sm:p-6">
          <h2 className="font-display text-xl text-[var(--text-primary)] mb-4">
            Domain Balance
          </h2>
          {domainBalance.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Log an activity in this window to see domain balance.
            </p>
          ) : (
            <div className="space-y-4">
              {domainBalance.map((d) => (
                <div key={d.category}>
                  <div className="flex items-center justify-between text-xs font-bold text-[var(--text-secondary)] mb-1.5">
                    <span>{d.label}</span>
                    <span className="tabular-nums">
                      {formatSigned(d.net)} pts ({Math.round(d.share)}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.min(100, Math.round(d.share))}%`,
                        background:
                          d.net < 0
                            ? '#ff453a'
                            : (DOMAIN_COLOR[d.category] ?? '#30d158'),
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="surface-card p-5 sm:p-6">
          <h2 className="font-display text-xl text-[var(--text-primary)] mb-4">
            Activity Impact Correlations
          </h2>
          {correlations.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Log a few more days to unlock real impact correlations.
            </p>
          ) : (
            <div className="space-y-2.5">
              {correlations.slice(0, 6).map((c) => (
                <div
                  key={c.activityId}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-subtle)]"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                      {c.activityName}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                      With: {formatSigned(c.avgWith)} · Without:{' '}
                      {formatSigned(c.avgWithout)}
                    </div>
                  </div>
                  <Badge
                    variant={c.delta >= 0 ? 'positive' : 'negative'}
                    className="tabular-nums shrink-0"
                  >
                    {formatSigned(c.delta)} pts
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </article>
      </section>
    </div>
  );
}

function SmoothTrendChart({
  values,
  dailyTarget,
  onSelectDate,
}: {
  values: Array<{ value: number; label: string; date: string }>;
  dailyTarget: number;
  onSelectDate: (date: string) => void;
}) {
  const pathRef = useRef<SVGPathElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<CurvePoint | null>(null);

  const W = 680;
  const H = 220;
  const pL = 36;
  const pR = 18;
  const pT = 22;
  const pB = 30;

  const { pts, linePath, areaPath, ticks, lastPt } = useMemo(() => {
    const raw = values.map((v) => v.value);
    const maxV = Math.max(16, dailyTarget + 2, ...raw);
    const minV = Math.min(-4, ...raw);
    const span = Math.max(1, maxV - minV);
    const xOf = (i: number) =>
      pL + (i / Math.max(1, values.length - 1)) * (W - pL - pR);
    const yOf = (v: number) => pT + ((maxV - v) / span) * (H - pT - pB);

    const points: CurvePoint[] = values.map((v, i) => ({
      x: xOf(i),
      y: yOf(v.value),
      value: v.value,
      label: v.label,
      date: v.date,
    }));

    const line = buildSmoothBezierPath(points);
    const bottomY = yOf(minV);
    const area = `${line} L ${points[points.length - 1].x.toFixed(1)},${bottomY.toFixed(1)} L ${points[0].x.toFixed(1)},${bottomY.toFixed(1)} Z`;
    const grid = [maxV, dailyTarget, 0, minV]
      .filter((v, i, arr) => arr.indexOf(v) === i)
      .map((v) => ({ v, y: yOf(v) }));
    return {
      pts: points,
      linePath: line,
      areaPath: area,
      ticks: grid,
      lastPt: points[points.length - 1],
    };
  }, [values, dailyTarget]);

  useEffect(() => {
    const path = pathRef.current;
    if (!path || typeof path.getTotalLength !== 'function') return;
    const len = path.getTotalLength();
    path.style.strokeDasharray = `${len}`;
    path.style.strokeDashoffset = isMotionReduced() ? '0' : `${len}`;
  }, [linePath]);

  const handleScrub = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || pts.length === 0) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / Math.max(1, rect.width)) * W;
    let nearest = pts[0];
    let minDist = Infinity;
    for (const p of pts) {
      const dist = Math.abs(p.x - relX);
      if (dist < minDist) {
        minDist = dist;
        nearest = p;
      }
    }
    setHovered(nearest);
  };

  const tipLeft = hovered
    ? computeTooltipLeftStyle(tipRef.current, (hovered.x / W) * 100)
    : '50%';
  const tickIndices = [
    0,
    Math.floor((pts.length - 1) / 3),
    Math.floor(((pts.length - 1) * 2) / 3),
    pts.length - 1,
  ].filter((idx, i, arr) => arr.indexOf(idx) === i);

  return (
    <div
      className="chart-stage"
      onMouseMove={(e) => handleScrub(e.clientX)}
      onTouchMove={(e) => {
        const touch = e.touches[0];
        if (touch) handleScrub(touch.clientX);
      }}
      onMouseLeave={() => setHovered(null)}
      onTouchEnd={() => setHovered(null)}
      onClick={() => {
        if (hovered?.date) onSelectDate(hovered.date);
      }}
    >
      <div
        ref={tipRef}
        role="tooltip"
        style={{ left: tipLeft }}
        className={cn('glass-tooltip', hovered && 'visible')}
      >
        {hovered && (
          <>
            <div className="kicker text-[0.65rem]">{hovered.label}</div>
            <div
              className="font-display text-xl tabular-nums leading-tight my-0.5"
              style={{
                color: hovered.value < 0 ? 'var(--negative)' : 'var(--positive)',
              }}
            >
              {formatSigned(hovered.value)} pts
            </div>
            <div
              className="text-[11px] font-bold"
              style={{
                color:
                  hovered.value - dailyTarget >= 0
                    ? 'var(--positive)'
                    : 'var(--text-muted)',
              }}
            >
              {formatSigned(hovered.value - dailyTarget)} vs target
            </div>
          </>
        )}
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-56 overflow-visible cursor-crosshair"
        role="img"
        aria-label="Smooth gradient area chart of net scores"
      >
        <defs>
          <linearGradient id="live-trend-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#30d158" stopOpacity="0.32" />
            <stop offset="55%" stopColor="#30d158" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#30d158" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="live-trend-stroke" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#32ade6" />
            <stop offset="45%" stopColor="#30d158" />
            <stop offset="100%" stopColor="#92e82a" />
          </linearGradient>
          <filter id="live-line-glow" x="-10%" y="-25%" width="120%" height="150%">
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {ticks.map((g) => {
          const isTarget = g.v === dailyTarget;
          const isZero = g.v === 0;
          return (
            <g key={g.v}>
              <line
                x1={pL}
                y1={g.y}
                x2={W - pR}
                y2={g.y}
                stroke={
                  isTarget
                    ? 'rgba(48,209,88,0.42)'
                    : isZero
                      ? 'var(--border-strong)'
                      : 'var(--border-subtle)'
                }
                strokeDasharray={isTarget ? '5 4' : isZero ? undefined : '2 4'}
              />
              <text
                x={pL - 7}
                y={g.y + 3.5}
                textAnchor="end"
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  fill: isTarget ? 'var(--positive)' : 'var(--text-muted)',
                }}
              >
                {g.v > 0 ? `+${g.v}` : g.v}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#live-trend-area)" className="area-fade" />
        <path
          ref={pathRef}
          d={linePath}
          fill="none"
          stroke="url(#live-trend-stroke)"
          strokeWidth="2.6"
          strokeLinecap="round"
          filter="url(#live-line-glow)"
          className="line-draw"
        />

        <circle
          className="live-dot-halo"
          cx={lastPt.x}
          cy={lastPt.y}
          r="6"
          fill="#30d158"
        />
        <circle
          cx={lastPt.x}
          cy={lastPt.y}
          r="4.2"
          fill="#92e82a"
          stroke="#000"
          strokeWidth="1.6"
        />

        {hovered && (
          <g pointerEvents="none">
            <line
              x1={hovered.x}
              y1={pT}
              x2={hovered.x}
              y2={H - pB}
              stroke="var(--text-primary)"
              strokeOpacity="0.26"
              strokeDasharray="3 3"
            />
            <circle
              cx={hovered.x}
              cy={hovered.y}
              r="8"
              fill="rgba(48,209,88,0.22)"
            />
            <circle
              cx={hovered.x}
              cy={hovered.y}
              r="4.4"
              fill="#ffffff"
              stroke="#30d158"
              strokeWidth="2.2"
            />
          </g>
        )}

        {tickIndices.map((idx) => (
          <text
            key={idx}
            x={pts[idx].x}
            y={H - 8}
            textAnchor={
              idx === 0 ? 'start' : idx === pts.length - 1 ? 'end' : 'middle'
            }
            style={{
              fontSize: '10px',
              fontWeight: 700,
              fill: 'var(--text-muted)',
            }}
          >
            {pts[idx].label}
          </text>
        ))}
      </svg>
    </div>
  );
}

function Weekly8CapsuleChart({
  data,
  wkTarget,
}: {
  data: Array<{ lbl: string; range: string; score: number; days: number; current: boolean }>;
  wkTarget: number;
}) {
  const tipRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<{
    pctX: number;
    range: string;
    score: number;
    hit: boolean;
    days: number;
  } | null>(null);

  const BW = 680;
  const BH = 205;
  const bL = 38;
  const bR = 16;
  const bT = 22;
  const bB = 28;
  const bMax = Math.max(wkTarget + 10, ...data.map((w) => w.score), 20);
  const bY = (v: number) => bT + ((bMax - Math.max(0, v)) / bMax) * (BH - bT - bB);
  const base = bY(0);
  const tY = bY(wkTarget);
  const slot = (BW - bL - bR) / data.length;
  const barW = Math.min(44, slot * 0.56);
  const tipLeft = hovered
    ? computeTooltipLeftStyle(tipRef.current, hovered.pctX)
    : '50%';

  return (
    <div className="chart-stage" onMouseLeave={() => setHovered(null)}>
      <div
        ref={tipRef}
        role="tooltip"
        style={{ left: tipLeft }}
        className={cn('glass-tooltip', hovered && 'visible')}
      >
        {hovered && (
          <>
            <div className="kicker text-[0.65rem]">{hovered.range}</div>
            <div
              className="font-display text-xl tabular-nums leading-tight my-0.5"
              style={{
                color: hovered.hit ? 'var(--positive)' : 'var(--text-primary)',
              }}
            >
              {formatSigned(hovered.score)} pts
            </div>
            <div className="text-[11px] font-bold text-[var(--text-secondary)]">
              {hovered.days}/7 days · {hovered.hit ? 'Goal Met' : 'Below Target'}
            </div>
          </>
        )}
      </div>

      <svg
        viewBox={`0 0 ${BW} ${BH}`}
        className="pro-bars-stage w-full h-52 overflow-visible"
        role="img"
        aria-label="Weekly progress bar chart for last 8 weeks"
      >
        <defs>
          <linearGradient id="live-w8-hit" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#92e82a" />
            <stop offset="100%" stopColor="#30d158" />
          </linearGradient>
          <linearGradient id="live-w8-miss" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5ac8fa" />
            <stop offset="100%" stopColor="#0a84ff" />
          </linearGradient>
        </defs>

        <line x1={bL} y1={base} x2={BW - bR} y2={base} stroke="var(--border-strong)" />
        <line
          x1={bL}
          y1={tY}
          x2={BW - bR}
          y2={tY}
          stroke="rgba(48,209,88,0.5)"
          strokeDasharray="5 4"
        />
        <text
          x={bL - 6}
          y={tY + 3.5}
          textAnchor="end"
          style={{ fontSize: '9.5px', fontWeight: 700, fill: 'var(--positive)' }}
        >
          {wkTarget}
        </text>
        <text
          x={bL - 6}
          y={base + 3.5}
          textAnchor="end"
          style={{ fontSize: '9.5px', fontWeight: 700, fill: 'var(--text-muted)' }}
        >
          0
        </text>

        {data.map((w, i) => {
          const cx = bL + slot * i + slot / 2;
          const bx = cx - barW / 2;
          const hit = w.score >= wkTarget;
          const yTop = bY(Math.max(0, w.score));
          const bh = Math.max(6, base - yTop);
          const showTip = () =>
            setHovered({
              pctX: (cx / BW) * 100,
              range: w.range,
              score: w.score,
              hit,
              days: w.days,
            });

          return (
            <g
              key={w.lbl + w.range}
              className="bar-slot"
              tabIndex={0}
              role="button"
              aria-label={`${w.range}: ${w.score} points, ${hit ? 'goal met' : 'below target'}`}
              onMouseEnter={showTip}
              onFocus={showTip}
              onBlur={() => setHovered(null)}
            >
              <rect
                x={cx - slot / 2 + 2}
                y={bT}
                width={slot - 4}
                height={BH - bT - bB}
                rx={10}
                fill="transparent"
              />
              <rect
                className="pro-bar-pill"
                x={bx}
                y={yTop}
                width={barW}
                height={bh}
                rx={9}
                fill={hit ? 'url(#live-w8-hit)' : 'url(#live-w8-miss)'}
                stroke={w.current ? 'var(--text-primary)' : 'none'}
                strokeWidth={w.current ? 1.5 : 0}
                strokeDasharray={w.current ? '4 3' : undefined}
                style={{ animationDelay: `${i * 45}ms` }}
              />
              <text
                x={cx}
                y={yTop - 6}
                textAnchor="middle"
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  fill: hit ? 'var(--positive)' : 'var(--text-secondary)',
                }}
              >
                {w.score}
              </text>
              <text
                x={cx}
                y={BH - 8}
                textAnchor="middle"
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  fill: w.current ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                {w.lbl}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
