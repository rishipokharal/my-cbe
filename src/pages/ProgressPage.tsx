import { lazy, Suspense } from 'react';
import { useCBE } from '../context/CBEContext';
import { cn } from '../lib/cn';

const WeeklyReportsPage = lazy(() =>
  import('./WeeklyReportsPage').then((m) => ({
    default: m.WeeklyReportsPage,
  }))
);

const AnalyticsPage = lazy(() =>
  import('./AnalyticsPage').then((m) => ({
    default: m.AnalyticsPage,
  }))
);

function ProgressTabSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="surface-card p-5">
          <div className="skeleton-shimmer h-36 w-full" />
        </div>
        <div className="surface-card p-5">
          <div className="skeleton-shimmer h-36 w-full" />
        </div>
      </div>
      <div className="surface-card p-5">
        <div className="skeleton-shimmer h-48 w-full" />
      </div>
      <span className="sr-only">Loading progress view…</span>
    </div>
  );
}

export function ProgressPage({
  activeTab,
}: {
  activeTab: 'week' | 'trends';
}) {
  const { setRoute } = useCBE();
  const isWeek = activeTab === 'week';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.09em] text-[var(--text-muted)]">
            {isWeek ? 'Weekly Scorecard' : 'Multi-Week Insights'}
          </div>
          <h2 className="font-display text-2xl sm:text-3xl text-[var(--text-primary)] mt-0.5 leading-tight">
            Progress
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1">
            {isWeek
              ? 'This week’s live score, highlights, PNG scorecard, and next-week target.'
              : '7/30/90-day trend curve, weekly & monthly charts, domain balance, and correlations.'}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Progress view"
          className="inline-flex p-1 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={isWeek}
            onClick={() => setRoute('reports')}
            className={cn(
              'min-h-[36px] px-4 rounded-full text-xs font-bold transition-all cursor-pointer',
              isWeek
                ? 'bg-[var(--positive)] text-[#041308] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            )}
          >
            This Week
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isWeek}
            onClick={() => setRoute('analytics')}
            className={cn(
              'min-h-[36px] px-4 rounded-full text-xs font-bold transition-all cursor-pointer',
              !isWeek
                ? 'bg-[var(--positive)] text-[#041308] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            )}
          >
            Trends
          </button>
        </div>
      </div>

      <Suspense fallback={<ProgressTabSkeleton />}>
        {isWeek ? <WeeklyReportsPage /> : <AnalyticsPage />}
      </Suspense>
    </div>
  );
}
