import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  Copy,
  Download,
  Puzzle,
  Share2,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  Video,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useCBE } from '../context/CBEContext';
import {
  buildWeeklyReport,
  calculateCbeRate,
  calculateEfficiencyPercent,
  calculateNextWeekTarget,
  calculateWeeklyPaceBuffer,
} from '../lib/calculations';
import {
  daysBetween,
  formatShortDate,
  getWeekBounds,
  shiftWeekStart,
} from '../lib/dates';
import { formatBrandName, formatBrandSlug } from '../lib/defaults';
import { cn } from '../lib/cn';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';

function formatSigned(n: number) {
  return n > 0 ? `+${n}` : String(n);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function WeeklyReportsPage() {
  const { entries, settings, todayKey, updateSettings, openTrackerForDate, pushToast } =
    useCBE();
  const brandName = formatBrandName(settings.userName);
  const brandSlug = formatBrandSlug(settings.userName);
  const currentWeekStart = getWeekBounds(todayKey).weekStart;
  const [weekStart, setWeekStart] = useState<string>(currentWeekStart);
  const [shareOpen, setShareOpen] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const report = useMemo(
    () => buildWeeklyReport(entries, weekStart, settings, todayKey),
    [entries, weekStart, settings, todayKey]
  );

  const nextTargetCalc = useMemo(
    () =>
      calculateNextWeekTarget(
        report.totalScore,
        settings.nextWeekGrowthPercent,
        settings.dailyMinTarget
      ),
    [report.totalScore, settings.nextWeekGrowthPercent, settings.dailyMinTarget]
  );

  const isCurrentWeek = weekStart === currentWeekStart;

  const daysElapsed = useMemo(() => {
    if (weekStart > currentWeekStart) return 0;
    if (weekStart < currentWeekStart) return 7;
    return Math.min(7, Math.max(1, daysBetween(weekStart, todayKey) + 1));
  }, [weekStart, currentWeekStart, todayKey]);

  const pace = useMemo(
    () =>
      calculateWeeklyPaceBuffer(
        report.totalScore,
        settings.weeklyTarget,
        daysElapsed
      ),
    [report.totalScore, settings.weeklyTarget, daysElapsed]
  );

  const totalPlannedHours = useMemo(() => {
    let sum = 0;
    for (const d of report.days) {
      if (d.entry?.plannedHours && d.entry.plannedHours > 0) {
        sum += d.entry.plannedHours;
      }
    }
    return Number(sum.toFixed(1));
  }, [report.days]);

  const weeklyCbeRate = calculateCbeRate(report.totalScore, totalPlannedHours);
  const weeklyCbePerHour =
    weeklyCbeRate !== null ? String(weeklyCbeRate) : null;
  const weeklyEfficiency = calculateEfficiencyPercent(
    report.positiveTotal,
    report.negativeTotal
  );

  // Dynamic top positive activities & top penalty so Weekly Reports fit ANY interest preset
  const topPositiveHighlights = useMemo(
    () =>
      report.activityBreakdown
        .filter((a) => a.type === 'positive' && a.totalPoints > 0)
        .slice(0, 4),
    [report.activityBreakdown]
  );

  const topPenaltyHighlight = useMemo(() => {
    const negatives = report.activityBreakdown
      .filter((a) => a.type === 'negative' && a.totalPoints < 0)
      .sort((a, b) => a.totalPoints - b.totalPoints);
    return negatives[0] ?? null;
  }, [report.activityBreakdown]);

  const shareText = useMemo(() => {
    const highlightSummary =
      topPositiveHighlights.length > 0
        ? topPositiveHighlights
            .map((h) => `${h.activityName}: ${h.totalCount} (+${h.totalPoints})`)
            .join(' • ')
        : 'No positive activities logged yet';
    const lines = [
      `${brandName} — Weekly Scorecard`,
      `Week: ${report.label}`,
      `Score: ${formatSigned(report.totalScore)} pts (+${report.positiveTotal} / ${report.negativeTotal})`,
      `Logged: ${report.daysLogged}/7 days • CBE Average: ${report.daysLogged > 0 ? report.dailyAveragePace : '—'} (${report.dailyAverageActiveLogged} active avg)`,
      `Pace vs ${settings.weeklyTarget} target: ${formatSigned(Math.round(pace.buffer))} pts`,
      ...(weeklyEfficiency !== null
        ? [`Efficiency: ${weeklyEfficiency}%`]
        : []),
      ...(weeklyCbePerHour
        ? [`CBE Rate: ${weeklyCbePerHour} pts/hr (${totalPlannedHours}h active)`]
        : []),
      `Top Highlights: ${highlightSummary}`,
      ...(report.bestDay
        ? [`Best Day: ${formatSigned(report.bestDay.score)} (${formatShortDate(report.bestDay.date)})`]
        : []),
      `Next Week Target (+${settings.nextWeekGrowthPercent}%): ${nextTargetCalc.target} pts`,
    ];
    return lines.join('\n');
  }, [
    brandName,
    report,
    topPositiveHighlights,
    settings.weeklyTarget,
    settings.nextWeekGrowthPercent,
    pace.buffer,
    weeklyEfficiency,
    weeklyCbePerHour,
    totalPlannedHours,
    nextTargetCalc.target,
  ]);

  const handleCopyShareText = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopiedSummary(true);
      pushToast({ title: 'Scorecard summary copied', variant: 'success' });
      window.setTimeout(() => setCopiedSummary(false), 2000);
    } catch {
      pushToast({
        title: 'Copy failed',
        description: 'Select the text manually to copy.',
        variant: 'error',
      });
    }
  };

  const handleDownloadCardPng = () => {
    const canvas = document.createElement('canvas');
    const width = 960;
    const height = 560;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      pushToast({
        title: 'Export unavailable',
        description: 'Canvas 2D context is not supported in this browser.',
        variant: 'error',
      });
      return;
    }

    // Background
    ctx.fillStyle = '#08080a';
    ctx.fillRect(0, 0, width, height);

    // Card shell
    drawRoundedRect(ctx, 32, 32, width - 64, height - 64, 24);
    ctx.fillStyle = '#111114';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Accent strip
    drawRoundedRect(ctx, 32, 32, width - 64, 6, 3);
    ctx.fillStyle = report.totalScore >= 0 ? '#22c55e' : '#ef4444';
    ctx.fill();

    // Header
    ctx.fillStyle = '#22c55e';
    ctx.font = '700 16px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${brandName} • WEEKLY SCORECARD`, 68, 84);

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '500 18px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(report.label, width - 68, 84);
    ctx.textAlign = 'left';

    // Big score
    ctx.fillStyle = report.totalScore > 0 ? '#22c55e' : report.totalScore < 0 ? '#f87171' : '#f4f4f5';
    ctx.font = '800 84px system-ui, -apple-system, sans-serif';
    ctx.fillText(formatSigned(report.totalScore), 68, 192);

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '500 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `+${report.positiveTotal} positive  •  ${report.negativeTotal} negative  •  ${report.daysLogged}/7 days logged`,
      68,
      228
    );

    // Day-by-day mini bars
    const barAreaX = 560;
    const barAreaY = 128;
    const barW = 36;
    const barGap = 12;
    const maxAbs = Math.max(settings.dailyMinTarget, 10, ...report.days.map((d) => Math.abs(d.score)));
    const baselineY = barAreaY + 92;

    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(barAreaX - 8, baselineY);
    ctx.lineTo(barAreaX + 7 * barW + 6 * barGap + 8, baselineY);
    ctx.stroke();

    report.days.forEach((d, i) => {
      const bx = barAreaX + i * (barW + barGap);
      const bh = Math.max(d.entry ? 6 : 2, Math.round((Math.abs(d.score) / maxAbs) * 76));
      ctx.fillStyle = !d.entry
        ? 'rgba(161,161,170,0.2)'
        : d.score < 0
          ? '#ef4444'
          : d.goalMet
            ? '#22c55e'
            : '#34d399';
      if (d.score < 0) {
        drawRoundedRect(ctx, bx, baselineY + 1, barW, Math.min(bh, 36), 6);
      } else {
        drawRoundedRect(ctx, bx, baselineY - bh, barW, bh, 6);
      }
      ctx.fill();

      ctx.fillStyle = '#94949e';
      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(d.dayLabel.slice(0, 2), bx + barW / 2, barAreaY + 148);
    });
    ctx.textAlign = 'left';

    // Dynamic top-activity stat tiles row
    const truncateLabel = (s: string) => {
      const upper = s.toUpperCase();
      return upper.length > 15 ? `${upper.slice(0, 14)}…` : upper;
    };
    const dynamicStats = topPositiveHighlights.map((h) => ({
      label: truncateLabel(h.activityName),
      val: String(h.totalCount),
    }));
    while (dynamicStats.length < 4) {
      dynamicStats.push(
        dynamicStats.length === 0
          ? { label: 'POSITIVE PTS', val: `+${report.positiveTotal}` }
          : { label: 'DAYS LOGGED', val: `${report.daysLogged}/7` }
      );
      if (dynamicStats.length >= 2 && dynamicStats[dynamicStats.length - 1].label === 'DAYS LOGGED') {
        break;
      }
    }
    const stats = [
      ...dynamicStats.slice(0, 4),
      {
        label: weeklyCbePerHour ? 'CBE / HOUR' : 'NEXT TARGET',
        val: weeklyCbePerHour ?? `${nextTargetCalc.target}`,
      },
    ];
    const tileY = 320;
    const tileGap = 16;
    const totalInnerW = width - 136;
    const tileW = Math.floor(
      (totalInnerW - tileGap * Math.max(0, stats.length - 1)) /
        Math.max(1, stats.length)
    );
    stats.forEach((st, i) => {
      const tx = 68 + i * (tileW + tileGap);
      drawRoundedRect(ctx, tx, tileY, tileW, 108, 14);
      ctx.fillStyle = '#18181d';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#94949e';
      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.fillText(st.label, tx + 16, tileY + 34);

      ctx.fillStyle = '#f4f4f5';
      ctx.font = '800 34px system-ui, -apple-system, sans-serif';
      ctx.fillText(st.val, tx + 16, tileY + 80);
    });

    // Footer
    ctx.fillStyle = '#94949e';
    ctx.font = '500 14px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `Pace vs ${settings.weeklyTarget} target: ${formatSigned(Math.round(pace.buffer))} pts  •  Next week target (+${settings.nextWeekGrowthPercent}%): ${nextTargetCalc.target} pts`,
      68,
      478
    );

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const filename = `${brandSlug}-cbe-week-${weekStart}.png`;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      pushToast({
        title: 'Scorecard PNG downloaded',
        description: `Saved ${filename}`,
        variant: 'success',
      });
    }, 'image/png');
  };

  const handleApplyTarget = async () => {
    await updateSettings({ weeklyTarget: nextTargetCalc.target });
  };

  return (
    <div className="space-y-5">
      {/* Week Navigation */}
      <div className="surface-card p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <Button
            variant="secondary"
            size="icon"
            onClick={() => setWeekStart(shiftWeekStart(weekStart, -1))}
            aria-label="Previous week"
          >
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <div className="px-1.5 sm:px-3 flex items-center gap-1.5 sm:gap-2 min-w-0">
            <CalendarRange className="w-4 h-4 text-[var(--positive)] shrink-0" />
            <span className="text-xs sm:text-sm font-semibold whitespace-nowrap">
              {report.label}
            </span>
          </div>
          <Button
            variant="secondary"
            size="icon"
            onClick={() => setWeekStart(shiftWeekStart(weekStart, 1))}
            aria-label="Next week"
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
          {!isCurrentWeek && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setWeekStart(currentWeekStart)}
              className="whitespace-nowrap"
            >
              This Week
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShareOpen(true)}
          >
            <Share2 className="w-3.5 h-3.5" />
            Share / Copy Card
          </Button>
          <Badge
            variant={
              report.daysLogged === 7
                ? 'positive'
                : report.daysLogged > 0
                  ? 'amber'
                  : 'neutral'
            }
          >
            {report.daysLogged}/7 logged
          </Badge>
        </div>
      </div>

      {/* Hero Summary Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 surface-card p-6 relative overflow-hidden flex flex-col justify-between gap-6">
          <div
            aria-hidden="true"
            className="ambient-glow"
            style={{
              background:
                report.totalScore < 0
                  ? 'radial-gradient(circle, #ff453a 0%, transparent 70%)'
                  : 'radial-gradient(circle, #30d158 0%, transparent 70%)',
            }}
          />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="kicker">
                Total Weekly Score
              </p>
              <div
                className={cn(
                  'font-display text-5xl sm:text-6xl tabular-nums mt-2 leading-none',
                  report.totalScore > 0
                    ? 'text-[var(--positive)]'
                    : report.totalScore < 0
                      ? 'text-[var(--negative)]'
                      : 'text-[var(--text-primary)]'
                )}
              >
                {formatSigned(report.totalScore)} pts
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-2 tabular-nums">
                Positive: <span className="text-[var(--positive)]">+{report.positiveTotal}</span>{' '}
                • Negative: <span className="text-[var(--negative)]">{report.negativeTotal}</span>
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-3">
                {weekStart <= currentWeekStart && (
                  <Badge variant={pace.buffer >= 0 ? 'positive' : 'amber'}>
                    Pace: {formatSigned(Number(pace.buffer.toFixed(1)))} pts vs{' '}
                    {Number(pace.expectedByNow.toFixed(1))} expected
                  </Badge>
                )}
                {weekStart <= currentWeekStart && pace.daysRemaining > 0 && (
                  <Badge variant="neutral">
                    Need {Number(pace.dailyNeeded.toFixed(1))}/day ({pace.daysRemaining}d left)
                  </Badge>
                )}
                {weeklyEfficiency !== null && (
                  <Badge variant={weeklyEfficiency >= 70 ? 'positive' : 'amber'}>
                    {weeklyEfficiency}% Efficiency
                  </Badge>
                )}
                {weeklyCbePerHour !== null && (
                  <Badge variant="neutral">
                    <Clock className="w-3 h-3" />
                    {weeklyCbePerHour} pts/hr ({totalPlannedHours}h)
                  </Badge>
                )}
              </div>
            </div>

            <div className="text-left sm:text-right">
              <div className="text-xs text-[var(--text-muted)]">
                Vs Previous Week
              </div>
              {report.previousWeekLoggedDays === 0 ? (
                <div className="text-sm font-medium text-[var(--text-secondary)] mt-1">
                  No prior week data
                </div>
              ) : (
                <>
                  <div
                    className={cn(
                      'text-xl font-bold tabular-nums mt-1 inline-flex items-center gap-1',
                      report.scoreDiff > 0
                        ? 'text-[var(--positive)]'
                        : report.scoreDiff < 0
                          ? 'text-[var(--negative)]'
                          : ''
                    )}
                  >
                    {report.scoreDiff > 0 ? (
                      <TrendingUp className="w-4 h-4" />
                    ) : report.scoreDiff < 0 ? (
                      <TrendingDown className="w-4 h-4" />
                    ) : null}
                    {report.improvementPercent !== null
                      ? `${report.improvementPercent > 0 ? '+' : ''}${report.improvementPercent}%`
                      : `${formatSigned(report.scoreDiff)} pts`}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    Prev week: {formatSigned(report.previousWeekScore)} pts ({formatSigned(report.scoreDiff)})
                  </div>
                </>
              )}
            </div>
          </div>

          {/* 3-stat strip */}
          <div className="relative grid grid-cols-3 gap-3 pt-4 border-t border-[var(--border-subtle)]">
            <div>
              <div className="text-[11px] text-[var(--text-muted)]">
                CBE Average
              </div>
              <div className="text-xl font-bold tabular-nums mt-0.5">
                {report.daysLogged > 0 ? report.dailyAveragePace : '—'}
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                {report.daysLogged > 0
                  ? `${report.dailyAverageActiveLogged} active avg`
                  : 'Pace average'}
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                report.bestDay && openTrackerForDate(report.bestDay.date)
              }
              className="text-left cursor-pointer group"
            >
              <div className="text-[11px] text-[var(--positive)] flex items-center gap-1">
                <Trophy className="w-3 h-3" />
                Best Day
              </div>
              <div className="text-xl font-bold tabular-nums text-[var(--positive)] mt-0.5 group-hover:underline">
                {report.bestDay ? formatSigned(report.bestDay.score) : '—'}
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                {report.bestDay ? formatShortDate(report.bestDay.date) : '—'}
              </div>
            </button>
            <button
              type="button"
              onClick={() =>
                report.worstDay && openTrackerForDate(report.worstDay.date)
              }
              className="text-left cursor-pointer group"
            >
              <div className="text-[11px] text-[var(--negative)] flex items-center gap-1">
                <TrendingDown className="w-3 h-3" />
                Worst Day
              </div>
              <div className="text-xl font-bold tabular-nums text-[var(--negative)] mt-0.5 group-hover:underline">
                {report.worstDay ? formatSigned(report.worstDay.score) : '—'}
              </div>
              <div className="text-[10px] text-[var(--text-muted)]">
                {report.worstDay ? formatShortDate(report.worstDay.date) : '—'}
              </div>
            </button>
          </div>
        </div>

        {/* Next Week Target Calculator (1-5%) */}
        <div className="lg:col-span-5 surface-card p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[var(--positive)]" />
              <h2 className="text-sm font-semibold">Next Week&apos;s Target</h2>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Compound productivity by raising your target 1–5% each week.
            </p>

            <div className="mt-5 rounded-2xl border border-[var(--positive-border)] bg-[var(--positive-soft)] p-4 text-center">
              <div className="text-[11px] uppercase tracking-[0.14em] text-[var(--positive)] font-semibold">
                Suggested Weekly Target
              </div>
              <div className="text-4xl font-extrabold tabular-nums text-[var(--positive)] mt-1">
                {nextTargetCalc.target} pts
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] mt-1.5 tabular-nums">
                +{settings.nextWeekGrowthPercent}% above this week
              </div>
            </div>

            <div className="mt-4">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-[var(--text-secondary)]">
                  Weekly Growth Rate
                </span>
                <span className="font-semibold text-[var(--positive)] tabular-nums">
                  +{settings.nextWeekGrowthPercent}%
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                step={1}
                value={settings.nextWeekGrowthPercent}
                onChange={(e) =>
                  void updateSettings({
                    nextWeekGrowthPercent: Number(e.target.value),
                  })
                }
                className="w-full cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-[var(--text-muted)] tabular-nums">
                <span>1%</span>
                <span>2%</span>
                <span>3%</span>
                <span>4%</span>
                <span>5%</span>
              </div>
            </div>
          </div>

          <Button
            variant={
              settings.weeklyTarget === nextTargetCalc.target
                ? 'secondary'
                : 'positive'
            }
            onClick={handleApplyTarget}
            disabled={settings.weeklyTarget === nextTargetCalc.target}
          >
            {settings.weeklyTarget === nextTargetCalc.target ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-[var(--positive)]" />
                Active Weekly Target
              </>
            ) : (
              <>
                Apply {nextTargetCalc.target} pts as Weekly Target
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Dynamic Weekly Activity Highlights */}
      <section className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-3.5">
        {topPositiveHighlights.map((item, idx) => {
          const IconComp =
            idx === 0
              ? Trophy
              : idx === 1
                ? BookOpen
                : idx === 2
                  ? Code2
                  : idx === 3
                    ? Video
                    : Puzzle;
          return (
            <HighlightStat
              key={item.activityId}
              icon={<IconComp className="w-4 h-4" />}
              label={item.activityName}
              value={String(item.totalCount)}
              sub={`+${item.totalPoints} pts • ${item.daysPresent}d logged`}
            />
          );
        })}
        {topPositiveHighlights.length === 0 && (
          <HighlightStat
            icon={<TrendingUp className="w-4 h-4" />}
            label="Positive Points"
            value={`+${report.positiveTotal}`}
            sub={
              report.daysLogged > 0
                ? 'Log positive activities to see top highlights'
                : 'No entries logged this week'
            }
          />
        )}
        <HighlightStat
          icon={<TrendingDown className="w-4 h-4" />}
          label="Negative Points"
          value={String(report.negativeTotal)}
          sub={
            topPenaltyHighlight
              ? `Top drag: ${topPenaltyHighlight.activityName} (${topPenaltyHighlight.totalPoints})`
              : 'Zero penalties this week'
          }
          accent="negative"
        />
      </section>

      {/* Day-by-Day Chart & Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 surface-card p-5">
          <h3 className="text-sm font-semibold">Day-by-Day Breakdown</h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 mb-4">
            Click any day to open or edit in Daily Tracker
          </p>
          <div
            className="h-64 w-full"
            role="img"
            aria-label={`Daily breakdown bar chart for week ${report.label}`}
          >
            <ResponsiveContainer width="100%" height="100%" debounce={100}>
              <BarChart
                data={report.days}
                margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
              >
                <CartesianGrid
                  stroke="var(--chart-grid)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="dayLabel"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                />
                <YAxis
                  domain={[
                    (dataMin: number) => Math.min(0, dataMin),
                    (dataMax: number) =>
                      Math.max(dataMax, settings.dailyMinTarget + 2),
                  ]}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload as (typeof report.days)[number];
                    return (
                      <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--tooltip-bg)] px-3 py-2 text-xs shadow-xl">
                        <div className="font-semibold">
                          {formatShortDate(d.date)} ({d.dayLabel})
                        </div>
                        {d.entry ? (
                          <div className="mt-1 tabular-nums">
                            Score: {formatSigned(d.score)} (+{d.positiveTotal} /{' '}
                            {d.negativeTotal})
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
                <Bar
                  dataKey="score"
                  radius={[6, 6, 3, 3]}
                  maxBarSize={42}
                  className="cursor-pointer"
                  onClick={(d) => {
                    if (d?.date) openTrackerForDate(String(d.date));
                  }}
                >
                  {report.days.map((d) => (
                    <Cell
                      key={d.date}
                      fill={
                        !d.entry
                          ? 'rgba(161,161,170,0.14)'
                          : d.score < 0
                            ? '#ef4444'
                            : d.goalMet
                              ? '#22c55e'
                              : '#34d399'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 surface-card p-5 overflow-x-auto">
          <h3 className="text-sm font-semibold mb-3">Daily Scorecard Table</h3>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                <th className="text-left font-medium pb-2.5">Day</th>
                <th className="text-right font-medium pb-2.5">Pos</th>
                <th className="text-right font-medium pb-2.5">Neg</th>
                <th className="text-right font-medium pb-2.5">CBE</th>
                <th className="text-right font-medium pb-2.5">Growth</th>
                <th className="text-right font-medium pb-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {report.days.map((d) => (
                <tr
                  key={d.date}
                  tabIndex={0}
                  onClick={() => openTrackerForDate(d.date)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openTrackerForDate(d.date);
                    }
                  }}
                  aria-label={`Open ${d.dayLabel} ${formatShortDate(d.date)} in Daily Tracker`}
                  className="hover:bg-[var(--bg-elevated)]/60 focus-visible:outline-2 focus-visible:outline-[var(--positive)] cursor-pointer transition-colors"
                >
                  <td className="py-2.5 font-medium">
                    {d.dayLabel}{' '}
                    <span className="text-[var(--text-muted)] font-normal">
                      {formatShortDate(d.date)}
                    </span>
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-[var(--positive)]">
                    {d.entry ? `+${d.positiveTotal}` : '—'}
                  </td>
                  <td className="py-2.5 text-right tabular-nums text-[var(--negative)]">
                    {d.entry ? d.negativeTotal : '—'}
                  </td>
                  <td
                    className={cn(
                      'py-2.5 text-right font-bold tabular-nums',
                      !d.entry
                        ? 'text-[var(--text-muted)]'
                        : d.score > 0
                          ? 'text-[var(--positive)]'
                          : d.score < 0
                            ? 'text-[var(--negative)]'
                            : ''
                    )}
                  >
                    {d.entry ? formatSigned(d.score) : '—'}
                  </td>
                  <td
                    className={cn(
                      'py-2.5 text-right font-semibold tabular-nums whitespace-nowrap',
                      !d.entry || d.dailyDiff === null
                        ? 'text-[var(--text-muted)]'
                        : d.dailyDiff > 0
                          ? 'text-[var(--positive)]'
                          : d.dailyDiff < 0
                            ? 'text-[var(--negative)]'
                            : 'text-[var(--text-muted)]'
                    )}
                  >
                    {!d.entry || d.dailyDiff === null
                      ? '—'
                      : d.dailyGrowthPercent !== null
                        ? `${d.dailyGrowthPercent > 0 ? '+' : ''}${d.dailyGrowthPercent}%`
                        : `${formatSigned(d.dailyDiff)} pts`}
                  </td>
                  <td className="py-2.5 text-right">
                    {!d.entry ? (
                      <span className="text-[var(--text-muted)]">Not logged</span>
                    ) : d.goalMet ? (
                      <Badge variant="positive">Met</Badge>
                    ) : (
                      <Badge variant="amber">Below min</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Activity Totals for this Week */}
      {report.activityBreakdown.length > 0 && (
        <div className="surface-card p-5">
          <h3 className="text-sm font-semibold mb-3">
            Activity Contribution This Week
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {report.activityBreakdown.map((item) => (
              <div
                key={item.activityId}
                className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)]"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium leading-snug">
                    {item.activityName}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                    {item.totalCount}× across {item.daysPresent}{' '}
                    {item.daysPresent === 1 ? 'day' : 'days'}
                  </div>
                </div>
                <Badge
                  variant={item.totalPoints >= 0 ? 'positive' : 'negative'}
                >
                  {formatSigned(item.totalPoints)}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Shareable Weekly Scorecard Modal */}
      <Modal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title="Share Weekly Scorecard"
        subtitle={`Copy text summary or download a clean dark PNG card for ${report.label}.`}
      >
        <div className="space-y-4">
          <pre className="rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-3.5 text-xs text-[var(--text-secondary)] whitespace-pre-wrap font-mono leading-relaxed">
            {shareText}
          </pre>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={handleDownloadCardPng}>
              <Download className="w-3.5 h-3.5" />
              Download PNG Card
            </Button>
            <Button variant="positive" onClick={() => void handleCopyShareText()}>
              {copiedSummary ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy Summary
                </>
              )}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function HighlightStat({
  icon,
  label,
  value,
  sub,
  accent = 'neutral',
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  accent?: 'neutral' | 'negative';
}) {
  return (
    <div className="surface-card p-4">
      <div
        className={cn(
          'flex items-center gap-1.5 text-xs',
          accent === 'negative'
            ? 'text-[var(--negative)]'
            : 'text-[var(--text-muted)]'
        )}
      >
        <span className="shrink-0">{icon}</span>
        <span className="leading-snug">{label}</span>
      </div>
      <div
        className={cn(
          'text-2xl font-bold tabular-nums mt-2',
          accent === 'negative' && 'text-[var(--negative)]'
        )}
      >
        {value}
      </div>
      <div className="text-[11px] text-[var(--text-muted)] mt-0.5 leading-snug">
        {sub}
      </div>
    </div>
  );
}
