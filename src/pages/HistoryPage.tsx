import { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileJson,
  FileSpreadsheet,
  PencilLine,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCBE } from '../context/CBEContext';
import type { DailyEntry } from '../types/cbe';
import {
  calculateCbeRate,
  calculateEfficiencyPercent,
  isDayCompleted,
} from '../lib/calculations';
import { formatFullDate, getMonthKey } from '../lib/dates';
import {
  exportAsCSV,
  exportAsJSON,
  parseImportFile,
  type ParsedImportResult,
} from '../lib/exportImport';
import { cn } from '../lib/cn';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';

type ScoreFilter = 'all' | 'positive' | 'negative' | 'goal_met';
type SortMode = 'date_desc' | 'date_asc' | 'score_desc' | 'score_asc';

function formatSigned(n: number) {
  return n > 0 ? `+${n}` : String(n);
}

const DAY_TAG_BADGE: Record<
  'rest' | 'exam' | 'sick',
  { label: string; variant: 'neutral' | 'amber' | 'negative' }
> = {
  rest: { label: 'Rest', variant: 'neutral' },
  exam: { label: 'Exam', variant: 'amber' },
  sick: { label: 'Sick', variant: 'negative' },
};

export function HistoryPage() {
  const {
    entries,
    activities,
    settings,
    todayKey,
    weeklySummaries,
    monthlySummaries,
    openTrackerForDate,
    deleteDailyEntry,
    importData,
    pushToast,
  } = useCBE();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ScoreFilter>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [sortMode, setSortMode] = useState<SortMode>('date_desc');
  const [expandedDates, setExpandedDates] = useState<Set<string>>(new Set());
  const [pendingDelete, setPendingDelete] = useState<DailyEntry | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importPreview, setImportPreview] = useState<ParsedImportResult | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');

  const availableMonths = useMemo(() => {
    const set = new Set(entries.map((e) => getMonthKey(e.date)));
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = entries.filter((entry) => {
      if (monthFilter !== 'all' && getMonthKey(entry.date) !== monthFilter) {
        return false;
      }
      if (filter === 'positive' && entry.score <= 0) return false;
      if (filter === 'negative' && entry.score >= 0) return false;
      if (
        filter === 'goal_met' &&
        !isDayCompleted(entry, settings.dailyMinTarget, settings.streakRule)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        entry.date.includes(q) ||
        formatFullDate(entry.date).toLowerCase().includes(q) ||
        (entry.note ?? '').toLowerCase().includes(q) ||
        (entry.winNote ?? '').toLowerCase().includes(q) ||
        (entry.distractionNote ?? '').toLowerCase().includes(q) ||
        (entry.tomorrowFocus ?? '').toLowerCase().includes(q) ||
        (entry.dayTag ?? '').toLowerCase().includes(q) ||
        entry.items.some((i) => i.activityName.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      switch (sortMode) {
        case 'date_asc':
          return a.date.localeCompare(b.date);
        case 'score_desc':
          return b.score - a.score || b.date.localeCompare(a.date);
        case 'score_asc':
          return a.score - b.score || b.date.localeCompare(a.date);
        case 'date_desc':
        default:
          return b.date.localeCompare(a.date);
      }
    });
  }, [entries, filter, monthFilter, query, sortMode, settings]);

  const toggleExpand = (date: string) => {
    setExpandedDates((prev) => {
      const next = new Set(prev);
      if (next.has(date)) next.delete(date);
      else next.add(date);
      return next;
    });
  };

  const summaryStats = useMemo(() => {
    if (filteredEntries.length === 0) {
      return { count: 0, total: 0, positive: 0, negative: 0, avg: 0 };
    }
    const total = filteredEntries.reduce((s, e) => s + e.score, 0);
    const positive = filteredEntries.reduce((s, e) => s + e.positiveTotal, 0);
    const negative = filteredEntries.reduce((s, e) => s + e.negativeTotal, 0);
    return {
      count: filteredEntries.length,
      total,
      positive,
      negative,
      avg: Number((total / filteredEntries.length).toFixed(1)),
    };
  }, [filteredEntries]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportFile(file.name, text, activities);
      setImportPreview(parsed);
      setImportMode('merge');
    } catch (err) {
      pushToast({
        title: 'Import failed',
        description: err instanceof Error ? err.message : 'Invalid file format.',
        variant: 'error',
      });
    }
  };

  const confirmImport = async () => {
    if (!importPreview) return;
    await importData({
      entries: importPreview.entries,
      activities: importPreview.activities,
      settings: importPreview.settings,
      mode: importMode,
    });
    setImportPreview(null);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar: Export / Import + Search */}
      <div className="surface-card p-4 space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search date, activity, or note..."
              className="w-full h-9.5 pl-9 pr-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.csv,application/json,text/csv"
              className="hidden"
              onChange={handleFileSelected}
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="w-3.5 h-3.5" />
              Import
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={entries.length === 0}
              onClick={() => exportAsCSV(entries, settings.userName)}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export CSV
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                exportAsJSON(
                  activities,
                  entries,
                  settings,
                  weeklySummaries,
                  monthlySummaries
                )
              }
            >
              <FileJson className="w-3.5 h-3.5" />
              Export JSON
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {(['all', 'positive', 'negative', 'goal_met'] as ScoreFilter[]).map(
            (key) => {
              const label =
                key === 'all'
                  ? 'All Days'
                  : key === 'positive'
                    ? 'Positive (>0)'
                    : key === 'negative'
                      ? 'Negative (<0)'
                      : 'Goal Met';
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={cn(
                    'px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer',
                    filter === key
                      ? 'bg-[var(--bg-elevated)] border-[var(--border-strong)] text-[var(--text-primary)]'
                      : 'bg-transparent border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  )}
                >
                  {label}
                </button>
              );
            }
          )}

          {availableMonths.length > 0 && (
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label="Filter by month"
              className="h-8 px-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
            >
              <option value="all">All months</option>
              {availableMonths.map((mk) => (
                <option key={mk} value={mk}>
                  {mk}
                </option>
              ))}
            </select>
          )}

          <select
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            aria-label="Sort entries"
            className="h-8 px-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] ml-auto"
          >
            <option value="date_desc">Newest first</option>
            <option value="date_asc">Oldest first</option>
            <option value="score_desc">Highest score</option>
            <option value="score_asc">Lowest score</option>
          </select>
        </div>
      </div>

      {/* Filtered Summary Strip */}
      {entries.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="surface-card px-4 py-3">
            <div className="text-[11px] text-[var(--text-muted)]">Records</div>
            <div className="text-xl font-bold tabular-nums mt-0.5">
              {summaryStats.count}
            </div>
          </div>
          <div className="surface-card px-4 py-3">
            <div className="text-[11px] text-[var(--text-muted)]">Net Total</div>
            <div
              className={cn(
                'text-xl font-bold tabular-nums mt-0.5',
                summaryStats.total > 0
                  ? 'text-[var(--positive)]'
                  : summaryStats.total < 0
                    ? 'text-[var(--negative)]'
                    : ''
              )}
            >
              {formatSigned(summaryStats.total)}
            </div>
          </div>
          <div className="surface-card px-4 py-3">
            <div className="text-[11px] text-[var(--text-muted)]">
              Positive / Negative
            </div>
            <div className="text-sm font-semibold tabular-nums mt-1.5">
              <span className="text-[var(--positive)]">
                +{summaryStats.positive}
              </span>
              <span className="text-[var(--text-muted)] mx-1.5">/</span>
              <span className="text-[var(--negative)]">
                {summaryStats.negative}
              </span>
            </div>
          </div>
          <div className="surface-card px-4 py-3">
            <div className="text-[11px] text-[var(--text-muted)]">Average</div>
            <div className="text-xl font-bold tabular-nums mt-0.5">
              {summaryStats.avg}
            </div>
          </div>
        </div>
      )}

      {/* History List */}
      {entries.length === 0 ? (
        <EmptyState
          icon={<Download className="w-5 h-5" />}
          title="No saved history yet"
          description="Every nightly entry you save is stored permanently in your browser's IndexedDB. Start logging today or import an existing CSV/JSON backup."
          action={
            <div className="flex flex-wrap gap-2 justify-center">
              <Button
                variant="positive"
                onClick={() => openTrackerForDate(todayKey)}
              >
                <Plus className="w-4 h-4" />
                Log Today
              </Button>
              <Button
                variant="secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="w-4 h-4" />
                Import Backup
              </Button>
            </div>
          }
        />
      ) : filteredEntries.length === 0 ? (
        <EmptyState
          icon={<Search className="w-5 h-5" />}
          title="No matching entries"
          description="Try clearing your search query or adjusting the score/month filters."
          action={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setQuery('');
                setFilter('all');
                setMonthFilter('all');
              }}
            >
              Reset Filters
            </Button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {filteredEntries.map((entry) => {
            const expanded = expandedDates.has(entry.date);
            const completed = isDayCompleted(
              entry,
              settings.dailyMinTarget,
              settings.streakRule
            );
            const tagInfo =
              entry.dayTag && entry.dayTag !== 'normal'
                ? DAY_TAG_BADGE[entry.dayTag]
                : null;
            const cbeRate = calculateCbeRate(entry.score, entry.plannedHours);
            const effPct = calculateEfficiencyPercent(
              entry.positiveTotal,
              entry.negativeTotal
            );
            const hasShutdownNotes = Boolean(
              entry.winNote || entry.distractionNote || entry.tomorrowFocus
            );
            return (
              <div
                key={entry.date}
                className="surface-card overflow-hidden transition-colors"
              >
                <div className="p-3 sm:p-4 flex items-start sm:items-center justify-between gap-2 sm:gap-3">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => toggleExpand(entry.date)}
                    className="flex items-start sm:items-center gap-2.5 sm:gap-3.5 text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <div
                      className={cn(
                        'w-12 h-11 sm:w-14 sm:h-12 rounded-xl flex items-center justify-center font-bold text-base sm:text-lg tabular-nums shrink-0 border',
                        entry.score > 0
                          ? 'bg-[var(--positive-soft)] text-[var(--positive)] border-[var(--positive-border)]'
                          : entry.score < 0
                            ? 'bg-[var(--negative-soft)] text-[var(--negative)] border-[var(--negative-border)]'
                            : 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-subtle)]'
                      )}
                    >
                      {formatSigned(entry.score)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13px] sm:text-sm font-semibold text-[var(--text-primary)] leading-snug">
                          {formatFullDate(entry.date)}
                        </span>
                        {completed && (
                          <Badge variant="positive" className="px-2 py-0 text-[11px]">
                            Goal met
                          </Badge>
                        )}
                        {tagInfo && (
                          <Badge
                            variant={tagInfo.variant}
                            className="px-2 py-0 text-[11px]"
                          >
                            {tagInfo.label}
                          </Badge>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] sm:text-xs text-[var(--text-muted)] mt-0.5 sm:mt-1 tabular-nums">
                        <span className="text-[var(--positive)]">
                          +{entry.positiveTotal}
                        </span>
                        <span className="text-[var(--negative)]">
                          {entry.negativeTotal}
                        </span>
                        <span>
                          {entry.items.length}{' '}
                          {entry.items.length === 1 ? 'item' : 'items'}
                        </span>
                        {cbeRate !== null && (
                          <span className="text-[var(--cat-study)] font-medium">
                            {formatSigned(cbeRate)}/hr ({entry.plannedHours}h)
                          </span>
                        )}
                        {effPct !== null && (
                          <span className="text-[var(--text-secondary)] font-medium">
                            {effPct}% eff
                          </span>
                        )}
                        {typeof entry.mood === 'number' && (
                          <span className="inline-flex items-center rounded-md bg-[var(--bg-elevated)] px-1.5 py-0 text-[10px] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                            M:{entry.mood}/5
                          </span>
                        )}
                        {typeof entry.energy === 'number' && (
                          <span className="inline-flex items-center rounded-md bg-[var(--bg-elevated)] px-1.5 py-0 text-[10px] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
                            E:{entry.energy}/5
                          </span>
                        )}
                      </div>
                      {(entry.note || entry.winNote) && (
                        <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] truncate mt-0.5 sm:mt-1">
                          “{entry.winNote || entry.note}”
                        </p>
                      )}
                    </div>
                    <span className="text-[var(--text-muted)] shrink-0 mt-1 sm:mt-0">
                      {expanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </span>
                  </button>

                  <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
                    <Button
                      variant="secondary"
                      size="icon"
                      aria-label={`Edit entry for ${entry.date}`}
                      onClick={() => openTrackerForDate(entry.date)}
                      className="h-9 w-9 sm:h-8 sm:w-auto sm:px-2.5 sm:gap-1.5"
                    >
                      <PencilLine className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline text-xs">Edit</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete entry for ${entry.date}`}
                      onClick={() => setPendingDelete(entry)}
                      className="h-9 w-9"
                    >
                      <Trash2 className="w-4 h-4 text-[var(--negative)]" />
                    </Button>
                  </div>
                </div>

                {expanded && (
                  <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-input)]/70 px-3.5 sm:px-4 py-3 space-y-2.5">
                    {entry.items.length === 0 ? (
                      <p className="text-xs text-[var(--text-muted)]">
                        No individual activities logged for this day.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {entry.items.map((item) => (
                          <div
                            key={item.activityId}
                            className="flex items-center justify-between gap-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] px-3 py-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-[var(--text-primary)] leading-snug">
                                {item.activityName}
                              </div>
                              <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                                {item.count} × {formatSigned(item.pointsPerUnit)} pts
                              </div>
                            </div>
                            <span
                              className={cn(
                                'font-semibold tabular-nums shrink-0',
                                item.subtotal >= 0
                                  ? 'text-[var(--positive)]'
                                  : 'text-[var(--negative)]'
                              )}
                            >
                              {formatSigned(item.subtotal)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {hasShutdownNotes && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                        {entry.winNote && (
                          <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--positive-border)] px-3 py-2 text-xs">
                            <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--positive)] mb-0.5">
                              Win of the day
                            </div>
                            <div className="text-[var(--text-secondary)]">
                              {entry.winNote}
                            </div>
                          </div>
                        )}
                        {entry.distractionNote && (
                          <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--negative-border)] px-3 py-2 text-xs">
                            <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--negative)] mb-0.5">
                              Distraction trigger
                            </div>
                            <div className="text-[var(--text-secondary)]">
                              {entry.distractionNote}
                            </div>
                          </div>
                        )}
                        {entry.tomorrowFocus && (
                          <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] px-3 py-2 text-xs">
                            <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)] mb-0.5">
                              Tomorrow&apos;s focus
                            </div>
                            <div className="text-[var(--text-secondary)]">
                              {entry.tomorrowFocus}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {entry.note && (
                      <div className="text-xs text-[var(--text-secondary)] pt-0.5">
                        <strong className="text-[var(--text-primary)]">
                          Note:{' '}
                        </strong>
                        {entry.note}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Confirm Delete Entry */}
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) void deleteDailyEntry(pendingDelete.date);
        }}
        title="Delete Saved Record?"
        description={
          pendingDelete
            ? `Permanently delete your CBE entry (${formatSigned(
                pendingDelete.score
              )} pts) for ${formatFullDate(pendingDelete.date)}?`
            : ''
        }
        confirmLabel="Delete"
        variant="danger"
      />

      {/* Import Preview Modal */}
      <Modal
        open={Boolean(importPreview)}
        onClose={() => setImportPreview(null)}
        title="Import Backup Data"
        subtitle={
          importPreview
            ? `Detected ${importPreview.format.toUpperCase()} file with ${importPreview.entries.length} valid daily entries.`
            : ''
        }
      >
        {importPreview && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3.5 text-xs space-y-1">
              <div>
                Daily entries found:{' '}
                <strong className="tabular-nums">
                  {importPreview.entries.length}
                </strong>
              </div>
              {importPreview.activities && (
                <div>
                  Activities included:{' '}
                  <strong className="tabular-nums">
                    {importPreview.activities.length}
                  </strong>
                </div>
              )}
              {importPreview.settings && (
                <div>Settings & goals included: <strong>Yes</strong></div>
              )}
            </div>

            {importPreview.warnings.length > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-[#f59e0b]/30 bg-[var(--amber-soft)] p-3 text-xs text-[var(--amber)] space-y-1 max-h-28 overflow-y-auto"
              >
                {importPreview.warnings.map((w, i) => (
                  <div key={i}>{w}</div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <label
                htmlFor="history-import-merge"
                className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] cursor-pointer"
              >
                <input
                  id="history-import-merge"
                  type="radio"
                  name="importMode"
                  checked={importMode === 'merge'}
                  onChange={() => setImportMode('merge')}
                  className="mt-0.5 accent-[#22c55e]"
                />
                <div>
                  <div className="text-xs font-semibold">
                    Merge with existing data
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Keeps your existing records and updates any matching dates.
                  </div>
                </div>
              </label>
              <label
                htmlFor="history-import-replace"
                className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--negative-border)] bg-[var(--negative-soft)]/50 cursor-pointer"
              >
                <input
                  id="history-import-replace"
                  type="radio"
                  name="importMode"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                  className="mt-0.5 accent-[#ef4444]"
                />
                <div>
                  <div className="text-xs font-semibold text-[var(--negative)]">
                    Replace all existing data
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    Overwrites your current database with the imported backup.
                  </div>
                </div>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setImportPreview(null)}>
                Cancel
              </Button>
              <Button
                variant={importMode === 'replace' ? 'danger' : 'positive'}
                onClick={confirmImport}
                disabled={importPreview.entries.length === 0}
              >
                Confirm Import
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
