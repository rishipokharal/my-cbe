import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useCBE } from '../context/CBEContext';
import type { Activity, DayTag, EntryItem } from '../types/cbe';
import {
  calculateCbeRate,
  calculateDailyGrowthPercent,
  calculateEfficiencyPercent,
  calculateEntryTotals,
  getDaysSinceLastActivity,
} from '../lib/calculations';
import {
  formatFullDate,
  getRelativeDateLabel,
  shiftDateKey,
} from '../lib/dates';
import {
  CATEGORY_LABELS,
  DAY_TAG_LABELS,
  normalizeEnabledModules,
} from '../lib/defaults';
import { cn } from '../lib/cn';
import { isMotionReduced } from '../lib/motion';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

function formatSigned(n: number) {
  return n > 0 ? `+${n}` : String(n);
}

const DAY_TAG_OPTIONS: DayTag[] = ['normal', 'rest', 'exam', 'sick'];
const RATING_SCALE = [1, 2, 3, 4, 5] as const;

export function DailyTrackerPage() {
  const {
    ready,
    todayKey,
    activeActivities,
    entries,
    entriesMap,
    selectedTrackerDate,
    setSelectedTrackerDate,
    setRoute,
    saveDailyEntry,
    deleteDailyEntry,
    settings,
    pushToast,
  } = useCBE();
  const modules = normalizeEnabledModules(
    settings.enabledModules,
    settings.lichessUsername
  );

  const savedEntry = entriesMap.get(selectedTrackerDate) ?? null;
  const yesterdayKey = useMemo(
    () => shiftDateKey(selectedTrackerDate, -1),
    [selectedTrackerDate]
  );
  const yesterdayEntry = entriesMap.get(yesterdayKey) ?? null;

  // Draft quantities keyed by activityId
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [historicalExtras, setHistoricalExtras] = useState<EntryItem[]>([]);
  const [note, setNote] = useState('');
  const [dayTag, setDayTag] = useState<DayTag>('normal');
  const [mood, setMood] = useState<number | undefined>(undefined);
  const [energy, setEnergy] = useState<number | undefined>(undefined);
  const [plannedHoursInput, setPlannedHoursInput] = useState<string>('');
  const [isDirty, setIsDirty] = useState(false);

  // Quick-add selector state
  const [quickActivityId, setQuickActivityId] = useState<string>('');
  const [quickCount, setQuickCount] = useState<string>('1');
  const [validationError, setValidationError] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmSwitchDate, setConfirmSwitchDate] = useState<string | null>(
    null
  );
  const [confirmCopyOpen, setConfirmCopyOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pullingChess, setPullingChess] = useState(false);
  const [milestonePulse, setMilestonePulse] = useState(false);

  // Refs for draft preservation & race-free Ctrl+S
  const loadedDateRef = useRef<string | null>(null);
  const isDirtyRef = useRef(false);
  const savingRef = useRef(false);
  const handleSaveRef = useRef<() => Promise<void>>(async () => {});
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    isDirtyRef.current = isDirty;
  }, [isDirty]);

  useEffect(() => {
    document.documentElement.style.setProperty('--toast-bottom', '5.5rem');
    return () => {
      document.documentElement.style.removeProperty('--toast-bottom');
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
    };
  }, []);

  const hydrateDraftFromEntry = useCallback(
    (entry: ReturnType<typeof entriesMap.get>) => {
      const activeIds = new Set(activeActivities.map((a) => a.id));
      const nextCounts: Record<string, number> = {};
      const extras: EntryItem[] = [];

      if (entry) {
        for (const item of entry.items) {
          if (activeIds.has(item.activityId)) {
            nextCounts[item.activityId] =
              (nextCounts[item.activityId] ?? 0) + item.count;
          } else {
            extras.push(item);
          }
        }
        setNote(entry.note ?? '');
        setDayTag(entry.dayTag ?? 'normal');
        setMood(entry.mood);
        setEnergy(entry.energy);
        setPlannedHoursInput(
          entry.plannedHours !== undefined && entry.plannedHours > 0
            ? String(entry.plannedHours)
            : ''
        );
      } else {
        setNote('');
        setDayTag('normal');
        setMood(undefined);
        setEnergy(undefined);
        setPlannedHoursInput('');
      }

      setCounts(nextCounts);
      setHistoricalExtras(extras);
      setIsDirty(false);
      isDirtyRef.current = false;
      setValidationError('');
    },
    [activeActivities]
  );

  // Load selected date's entry into draft once DB is ready and whenever selectedTrackerDate changes.
  // Skips resetting while staying on the same date so upstream context updates never wipe unsaved edits.
  useEffect(() => {
    if (!ready) return;
    if (loadedDateRef.current === selectedTrackerDate) {
      return;
    }
    loadedDateRef.current = selectedTrackerDate;
    hydrateDraftFromEntry(entriesMap.get(selectedTrackerDate));
  }, [ready, selectedTrackerDate, entriesMap, hydrateDraftFromEntry]);

  // Default quick-add selection
  useEffect(() => {
    if (!quickActivityId && activeActivities.length > 0) {
      setQuickActivityId(activeActivities[0].id);
    }
  }, [activeActivities, quickActivityId]);

  const positiveActivities = useMemo(
    () => activeActivities.filter((a) => a.type === 'positive'),
    [activeActivities]
  );
  const negativeActivities = useMemo(
    () => activeActivities.filter((a) => a.type === 'negative'),
    [activeActivities]
  );

  // Auto-flag badge: days since Short work or upload
  const daysSinceShortActivity = useMemo(() => {
    const workDays = getDaysSinceLastActivity(
      entries,
      'pos-short-work',
      selectedTrackerDate
    );
    const uploadDays = getDaysSinceLastActivity(
      entries,
      'pos-short-upload',
      selectedTrackerDate
    );
    if (workDays !== null && uploadDays !== null) {
      return Math.min(workDays, uploadDays);
    }
    return workDays ?? uploadDays;
  }, [entries, selectedTrackerDate]);

  // When editing an existing saved entry, preserve its snapshot pointsPerUnit
  const savedSnapshotPoints = useMemo(() => {
    const m = new Map<string, number>();
    if (savedEntry) {
      for (const it of savedEntry.items) {
        m.set(it.activityId, it.pointsPerUnit);
      }
    }
    return m;
  }, [savedEntry]);

  const draftItems: EntryItem[] = useMemo(() => {
    const list: EntryItem[] = [];
    for (const act of activeActivities) {
      const c = counts[act.id] ?? 0;
      if (c > 0) {
        const ppu = savedSnapshotPoints.get(act.id) ?? act.points;
        list.push({
          activityId: act.id,
          activityName: act.name,
          type: act.type,
          category: act.category,
          unitLabel: act.unitLabel,
          metricTag: act.metricTag,
          pointsPerUnit: ppu,
          count: c,
          subtotal: c * ppu,
        });
      }
    }
    for (const extra of historicalExtras) {
      const c = counts[extra.activityId] ?? extra.count;
      if (c > 0) {
        list.push({
          ...extra,
          count: c,
          subtotal: c * extra.pointsPerUnit,
        });
      }
    }
    return list;
  }, [activeActivities, counts, historicalExtras, savedSnapshotPoints]);

  const totals = useMemo(() => calculateEntryTotals(draftItems), [draftItems]);

  const parsedPlannedHours = useMemo(() => {
    const trimmed = plannedHoursInput.trim();
    if (!trimmed) return undefined;
    const num = Number(trimmed);
    if (!Number.isFinite(num) || num <= 0 || num > 24) return undefined;
    return num;
  }, [plannedHoursInput]);

  const cbeRate = useMemo(
    () => calculateCbeRate(totals.score, parsedPlannedHours),
    [parsedPlannedHours, totals.score]
  );

  const efficiencyPercent = useMemo(
    () => calculateEfficiencyPercent(totals.positiveTotal, totals.negativeTotal),
    [totals.positiveTotal, totals.negativeTotal]
  );

  const stepActiveHours = useCallback((delta: number) => {
    setPlannedHoursInput((prev) => {
      const current = Number(prev) || 0;
      const snapped = Math.round((current + delta) * 2) / 2;
      const clamped = Math.max(0, Math.min(24, snapped));
      return clamped === 0 ? '' : String(clamped);
    });
    setIsDirty(true);
  }, []);

  const liveDailyGrowth = useMemo(() => {
    if (!yesterdayEntry) return null;
    return {
      pct: calculateDailyGrowthPercent(totals.score, yesterdayEntry.score),
      diff: totals.score - yesterdayEntry.score,
      prevScore: yesterdayEntry.score,
    };
  }, [totals.score, yesterdayEntry]);

  const updateCount = useCallback((activityId: string, nextVal: number) => {
    const sanitized = Math.max(
      0,
      Math.min(999, Math.floor(Number(nextVal) || 0))
    );
    setCounts((prev) => ({
      ...prev,
      [activityId]: sanitized,
    }));
    setIsDirty(true);
    setValidationError('');
  }, []);

  const removeHistoricalExtra = useCallback((activityId: string) => {
    setHistoricalExtras((prev) =>
      prev.filter((e) => e.activityId !== activityId)
    );
    setIsDirty(true);
  }, []);

  const applyCopyFromYesterday = useCallback(() => {
    if (!yesterdayEntry || yesterdayEntry.items.length === 0) return;
    const activeIds = new Set(activeActivities.map((a) => a.id));
    const nextCounts: Record<string, number> = {};
    const extras: EntryItem[] = [];

    for (const item of yesterdayEntry.items) {
      if (activeIds.has(item.activityId)) {
        nextCounts[item.activityId] =
          (nextCounts[item.activityId] ?? 0) + item.count;
      } else {
        extras.push(item);
      }
    }

    setCounts(nextCounts);
    setHistoricalExtras(extras);
    setIsDirty(true);
    setValidationError('');
    pushToast({
      title: 'Copied from yesterday',
      description: `Loaded ${yesterdayEntry.items.length} activity items into draft. Review and save.`,
      variant: 'info',
    });
  }, [activeActivities, pushToast, yesterdayEntry]);

  const handlePullTodaysChess = async () => {
    const handle = settings.lichessUsername?.trim();
    if (!handle || pullingChess) return;
    setPullingChess(true);
    try {
      const [y, m, d] = selectedTrackerDate.split('-').map(Number);
      const startMs = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
      const endMs = new Date(y, m - 1, d, 23, 59, 59, 999).getTime();
      const res = await fetch(
        `https://lichess.org/api/games/user/${encodeURIComponent(handle)}?since=${startMs}&until=${endMs}&max=50&pgnInJson=false`,
        { headers: { Accept: 'application/x-ndjson' } }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      const gamesCount = text
        .split(/\r?\n/)
        .filter((line) => line.trim().length > 0).length;
      if (gamesCount === 0) {
        pushToast({
          title: 'No Lichess games found',
          description: `0 games played by @${handle} on ${selectedTrackerDate}.`,
          variant: 'info',
        });
        return;
      }
      const reviewAct = activeActivities.find(
        (a) => a.metricTag === 'chess_reviews' || a.id === 'pos-chess-review'
      );
      if (reviewAct) {
        updateCount(reviewAct.id, gamesCount);
        pushToast({
          title: `Imported ${gamesCount} Lichess ${gamesCount === 1 ? 'game' : 'games'}`,
          description: `Updated "${reviewAct.name}" count for ${selectedTrackerDate}.`,
          variant: 'success',
        });
      }
    } catch {
      pushToast({
        title: 'Could not reach Lichess',
        description: 'Check your connection or verify your handle in Settings.',
        variant: 'error',
      });
    } finally {
      setPullingChess(false);
    }
  };

  const handleCopyYesterdayClick = () => {
    if (!yesterdayEntry || yesterdayEntry.items.length === 0) return;
    if (totals.normalizedItems.length > 0) {
      setConfirmCopyOpen(true);
      return;
    }
    applyCopyFromYesterday();
  };

  const handleQuickAdd = () => {
    if (!quickActivityId) {
      setValidationError('Please select an activity first.');
      return;
    }
    const parsed = Number(quickCount);
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setValidationError('Quantity must be a positive whole number.');
      return;
    }
    const existing = counts[quickActivityId] ?? 0;
    updateCount(quickActivityId, existing + parsed);
    setQuickCount('1');
    const act = activeActivities.find((a) => a.id === quickActivityId);
    if (act) {
      pushToast({
        title: 'Activity added to draft',
        description: `+${parsed} × ${act.name}`,
        variant: 'info',
      });
    }
  };

  const handleSave = useCallback(async () => {
    if (savingRef.current) return;
    if (totals.normalizedItems.length === 0 && dayTag === 'normal') {
      setValidationError(
        'Add at least one activity count greater than 0 (or pick a freeze day tag) before saving.'
      );
      return;
    }

    const prevScore = savedEntry?.score ?? null;
    savingRef.current = true;
    setSaving(true);
    try {
      const saved = await saveDailyEntry(
        selectedTrackerDate,
        totals.normalizedItems,
        note,
        {
          dayTag,
          mood,
          energy,
          plannedHours: parsedPlannedHours,
        }
      );
      setIsDirty(false);
      isDirtyRef.current = false;
      setValidationError('');

      // Milestone pulse when crossing dailyMinTarget
      if (
        saved.score >= settings.dailyMinTarget &&
        (prevScore === null || prevScore < settings.dailyMinTarget)
      ) {
        setMilestonePulse(true);
        if (pulseTimerRef.current !== null) {
          window.clearTimeout(pulseTimerRef.current);
        }
        pulseTimerRef.current = window.setTimeout(() => {
          setMilestonePulse(false);
        }, 2400);
      }

      // Return to Summary top automatically after saving/updating so rings are visible
      setRoute('dashboard');
      window.scrollTo({
        top: 0,
        behavior: isMotionReduced() ? 'auto' : 'smooth',
      });
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }, [
    dayTag,
    energy,
    mood,
    note,
    parsedPlannedHours,
    saveDailyEntry,
    savedEntry?.score,
    selectedTrackerDate,
    setRoute,
    settings.dailyMinTarget,
    totals.normalizedItems,
  ]);

  // Keep latest handleSave ref without rebinding global keyboard listener
  useEffect(() => {
    handleSaveRef.current = handleSave;
  }, [handleSave]);

  // Stable global Ctrl/Cmd + S listener (never rebinds across renders)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (!savingRef.current) {
          void handleSaveRef.current();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleDateRequest = (nextDate: string) => {
    if (!nextDate || nextDate === selectedTrackerDate) return;
    if (isDirty) {
      setConfirmSwitchDate(nextDate);
      return;
    }
    setSelectedTrackerDate(nextDate);
  };

  const handleClearDraft = () => {
    setCounts({});
    setHistoricalExtras([]);
    setNote('');
    setDayTag('normal');
    setMood(undefined);
    setEnergy(undefined);
    setPlannedHoursInput('');
    setIsDirty(true);
    setValidationError('');
  };

  const handleConfirmDelete = async () => {
    await deleteDailyEntry(selectedTrackerDate);
    loadedDateRef.current = selectedTrackerDate;
    hydrateDraftFromEntry(undefined);
    setConfirmDeleteOpen(false);
  };

  const selectedQuickActivity: Activity | undefined = activeActivities.find(
    (a) => a.id === quickActivityId
  );
  const quickPreviewPts = selectedQuickActivity
    ? (savedSnapshotPoints.get(selectedQuickActivity.id) ??
        selectedQuickActivity.points) *
      Math.max(0, Math.floor(Number(quickCount) || 0))
    : 0;

  return (
    <div className="space-y-5 pb-24 xl:pb-0">
      {/* Date Navigation Bar */}
      <div className="surface-card p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="secondary"
            size="icon"
            className="w-10 h-10 shrink-0"
            onClick={() =>
              handleDateRequest(shiftDateKey(selectedTrackerDate, -1))
            }
            aria-label="Previous day"
          >
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <input
            id="tracker-date-input"
            type="date"
            value={selectedTrackerDate}
            onChange={(e) => handleDateRequest(e.target.value)}
            aria-label="Select date"
            className="h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm font-medium text-[var(--text-primary)] tabular-nums"
          />
          <Button
            variant="secondary"
            size="icon"
            className="w-10 h-10 shrink-0"
            onClick={() =>
              handleDateRequest(shiftDateKey(selectedTrackerDate, 1))
            }
            aria-label="Next day"
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
          {selectedTrackerDate !== todayKey && (
            <Button
              variant="ghost"
              size="sm"
              className="h-10 sm:h-8"
              onClick={() => handleDateRequest(todayKey)}
            >
              Jump to Today
            </Button>
          )}
          {yesterdayEntry && yesterdayEntry.items.length > 0 && (
            <Button
              variant="secondary"
              size="sm"
              className="h-10 sm:h-8"
              onClick={handleCopyYesterdayClick}
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Yesterday
            </Button>
          )}
          {modules.chessLichess && settings.lichessUsername && (
            <Button
              variant="secondary"
              size="sm"
              className="h-10 sm:h-8"
              disabled={pullingChess}
              onClick={() => void handlePullTodaysChess()}
            >
              {pullingChess ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              Pull Chess
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)]">
              {getRelativeDateLabel(selectedTrackerDate)}
            </strong>{' '}
            • {formatFullDate(selectedTrackerDate)}
          </span>
          {savedEntry && (
            <Badge variant="positive">
              <CheckCircle2 className="w-3 h-3" />
              Saved
            </Badge>
          )}
          {isDirty && <Badge variant="amber">Unsaved</Badge>}
        </div>
      </div>

      {/* Day Tag Pills (Freeze protection) */}
      <div className="surface-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
            <ShieldCheck className="w-3.5 h-3.5 text-[var(--positive)]" />
            Day Mode
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            Freeze tags (Rest, Exam, Sick) protect your streak without resetting or inflating it.
          </p>
        </div>
        <div
          role="group"
          aria-label="Day tag"
          className="flex flex-wrap gap-2"
        >
          {DAY_TAG_OPTIONS.map((tag) => {
            const active = dayTag === tag;
            const isFreeze = tag !== 'normal';
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setDayTag(tag);
                  setIsDirty(true);
                  setValidationError('');
                }}
                className={cn(
                  'h-9 sm:h-8 px-3 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap',
                  active
                    ? isFreeze
                      ? 'bg-[var(--amber-soft)] border-[#f59e0b]/40 text-[var(--amber)]'
                      : 'bg-[var(--positive-soft)] border-[var(--positive-border)] text-[var(--positive)]'
                    : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                )}
              >
                {DAY_TAG_LABELS[tag]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Duplicate prevention / edit mode banner */}
      {savedEntry && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[var(--positive-border)] bg-[var(--positive-soft)] px-4 py-3 text-xs text-[var(--text-secondary)]">
          <CheckCircle2 className="w-4 h-4 text-[var(--positive)] shrink-0 mt-0.5" />
          <span>
            <strong className="text-[var(--text-primary)]">
              Editing saved entry for {selectedTrackerDate}.
            </strong>{' '}
            Saving updates this record in place — duplicate entries for the same date are prevented automatically.
          </span>
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: Quick Add + Activity Steppers */}
        <div className="xl:col-span-8 space-y-5">
          {/* Quick-Add Form */}
          <div className="surface-card p-4 sm:p-5">
            <h2 className="text-sm font-semibold tracking-tight mb-3">
              Quick Add Activity
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_104px_auto] gap-2.5 items-end">
              <div className="min-w-0">
                <label
                  htmlFor="quick-activity-select"
                  className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                >
                  Activity
                </label>
                <select
                  id="quick-activity-select"
                  value={quickActivityId}
                  onChange={(e) => setQuickActivityId(e.target.value)}
                  className="w-full h-10 pl-3 pr-8 truncate rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
                >
                  <optgroup label="Positive Activities">
                    {positiveActivities.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} (+{savedSnapshotPoints.get(a.id) ?? a.points} pts)
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Negative Activities">
                    {negativeActivities.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({savedSnapshotPoints.get(a.id) ?? a.points} pts)
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
              <div>
                <label
                  htmlFor="quick-count-input"
                  className="block text-[11px] font-medium text-[var(--text-muted)] mb-1"
                >
                  Times
                </label>
                <input
                  id="quick-count-input"
                  type="number"
                  min={1}
                  max={999}
                  step={1}
                  value={quickCount}
                  onChange={(e) => {
                    setQuickCount(e.target.value);
                    setValidationError('');
                  }}
                  className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] tabular-nums"
                />
              </div>
              <Button variant="primary" className="h-10" onClick={handleQuickAdd}>
                <Plus className="w-4 h-4" />
                Add ({formatSigned(quickPreviewPts)})
              </Button>
            </div>
            {validationError && (
              <div
                role="alert"
                className="mt-3 flex items-center gap-2 text-xs text-[var(--negative)] bg-[var(--negative-soft)] border border-[var(--negative-border)] rounded-lg px-3 py-2"
              >
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {validationError}
              </div>
            )}
          </div>

          {/* Positive Activities List */}
          <div className="surface-card p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[var(--positive-soft)] text-[var(--positive)] flex items-center justify-center">
                  <TrendingUp className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold tracking-tight">
                    Positive Activities
                  </h2>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Tap + or enter exact count
                  </p>
                </div>
              </div>
              <Badge variant="positive">+{totals.positiveTotal} pts</Badge>
            </div>

            <div className="space-y-2.5">
              {positiveActivities.map((act) => {
                const count = counts[act.id] ?? 0;
                const ppu = savedSnapshotPoints.get(act.id) ?? act.points;
                return (
                  <ActivityStepperRow
                    key={act.id}
                    activity={act}
                    pointsPerUnit={ppu}
                    count={count}
                    subtotal={count * ppu}
                    onCountChange={updateCount}
                  />
                );
              })}
            </div>
          </div>

          {/* Negative Activities List */}
          <div className="surface-card p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-[var(--negative-soft)] text-[var(--negative)] flex items-center justify-center">
                  <TrendingDown className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold tracking-tight">
                    Negative Activities
                  </h2>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Penalties subtract directly from your CBE score
                  </p>
                </div>
              </div>
              <Badge variant="negative">{totals.negativeTotal} pts</Badge>
            </div>

            <div className="space-y-2.5">
              {negativeActivities.map((act) => {
                const count = counts[act.id] ?? 0;
                const ppu = savedSnapshotPoints.get(act.id) ?? act.points;
                const warningText =
                  act.id === 'neg-unfinished-short' &&
                  daysSinceShortActivity !== null &&
                  daysSinceShortActivity >= 3
                    ? `Short untouched for ${daysSinceShortActivity} days`
                    : undefined;
                return (
                  <ActivityStepperRow
                    key={act.id}
                    activity={act}
                    pointsPerUnit={ppu}
                    count={count}
                    subtotal={count * ppu}
                    warningBadge={warningText}
                    onCountChange={updateCount}
                  />
                );
              })}
            </div>
          </div>

          {/* Archived / deleted historical snapshots if editing an old day */}
          {historicalExtras.length > 0 && (
            <div className="surface-card p-4 sm:p-5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-3">
                Historical Snapshot Items (Archived/Deleted Activities)
              </h3>
              <div className="space-y-2">
                {historicalExtras.map((extra) => (
                  <div
                    key={extra.activityId}
                    className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 border border-[var(--border-subtle)] bg-[var(--bg-input)]"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">
                        {extra.activityName}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
                        {extra.count} × {formatSigned(extra.pointsPerUnit)} ={' '}
                        {formatSigned(extra.subtotal)} pts
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => removeHistoricalExtra(extra.activityId)}
                      aria-label="Remove snapshot item"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[var(--negative)]" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT: Sticky Live Score Calculator Summary */}
        <aside className="xl:col-span-4 xl:sticky xl:top-20 space-y-4">
          <div
            className={cn(
              'surface-card p-5 space-y-5 transition-shadow',
              milestonePulse && 'border-[var(--positive-border)]'
            )}
            style={
              milestonePulse
                ? { animation: 'pulseRing 1.1s ease-out 2' }
                : undefined
            }
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  Net CBE Score
                </div>
                {milestonePulse && (
                  <Badge variant="positive">
                    <Sparkles className="w-3 h-3" />
                    Target hit!
                  </Badge>
                )}
              </div>
              <div className="flex items-baseline justify-between gap-2 mt-2">
                <span
                  className={cn(
                    'text-5xl font-extrabold tracking-tight tabular-nums leading-none transition-colors duration-200',
                    totals.score > 0
                      ? 'text-[var(--positive)]'
                      : totals.score < 0
                        ? 'text-[var(--negative)]'
                        : 'text-[var(--text-primary)]'
                  )}
                >
                  {formatSigned(totals.score)}
                </span>
                <Badge
                  variant={
                    totals.score >= settings.dailyMinTarget
                      ? 'positive'
                      : totals.score < 0
                        ? 'negative'
                        : 'neutral'
                  }
                >
                  Goal: {settings.dailyMinTarget}
                </Badge>
              </div>
              {(cbeRate !== null || efficiencyPercent !== null) && (
                <div className="grid grid-cols-2 gap-2.5 mt-3">
                  <div className="rounded-xl p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)]">
                    <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                      CBE Rate
                    </div>
                    <div
                      className={cn(
                        'text-sm font-bold tabular-nums mt-0.5',
                        cbeRate === null
                          ? 'text-[var(--text-muted)]'
                          : cbeRate >= 0
                            ? 'text-[var(--cat-study)]'
                            : 'text-[var(--negative)]'
                      )}
                    >
                      {cbeRate !== null ? `${formatSigned(cbeRate)} / hr` : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl p-2.5 bg-[var(--bg-input)] border border-[var(--border-subtle)]">
                    <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                      Efficiency
                    </div>
                    <div
                      className={cn(
                        'text-sm font-bold tabular-nums mt-0.5',
                        efficiencyPercent === null
                          ? 'text-[var(--text-muted)]'
                          : efficiencyPercent >= 70
                            ? 'text-[var(--positive)]'
                            : efficiencyPercent >= 40
                              ? 'text-[var(--amber)]'
                              : 'text-[var(--negative)]'
                      )}
                    >
                      {efficiencyPercent !== null ? `${efficiencyPercent}%` : '—'}
                    </div>
                  </div>
                </div>
              )}
              {liveDailyGrowth && (
                <div className="mt-2.5 flex items-center gap-2 text-[11px] tabular-nums">
                  <Badge
                    variant={
                      liveDailyGrowth.diff > 0
                        ? 'positive'
                        : liveDailyGrowth.diff < 0
                          ? 'negative'
                          : 'neutral'
                    }
                  >
                    {liveDailyGrowth.pct !== null
                      ? `${liveDailyGrowth.pct > 0 ? '+' : ''}${liveDailyGrowth.pct}%`
                      : `${formatSigned(liveDailyGrowth.diff)} pts`}
                  </Badge>
                  <span className="text-[var(--text-muted)]">
                    vs yesterday ({formatSigned(liveDailyGrowth.prevScore)})
                  </span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl p-3 bg-[var(--positive-soft)] border border-[var(--positive-border)]">
                <div className="text-[11px] font-medium text-[var(--positive)]">
                  Wins
                </div>
                <div className="text-xl font-bold tabular-nums text-[var(--positive)] mt-0.5">
                  +{totals.positiveTotal}
                </div>
              </div>
              <div className="rounded-xl p-3 bg-[var(--negative-soft)] border border-[var(--negative-border)]">
                <div className="text-[11px] font-medium text-[var(--negative)]">
                  Penalties
                </div>
                <div className="text-xl font-bold tabular-nums text-[var(--negative)] mt-0.5">
                  {totals.negativeTotal}
                </div>
              </div>
            </div>

            {/* Selected line items preview */}
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-medium text-[var(--text-secondary)]">
                  Breakdown ({totals.normalizedItems.length})
                </span>
                {totals.normalizedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearDraft}
                    className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Clear
                  </button>
                )}
              </div>
              {totals.normalizedItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] px-3 py-5 text-center text-xs text-[var(--text-muted)]">
                  {dayTag !== 'normal'
                    ? `${DAY_TAG_LABELS[dayTag]} freeze tag selected — you can save as-is.`
                    : 'Select activities on the left to calculate today\'s score.'}
                </div>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {totals.normalizedItems.map((item) => (
                    <div
                      key={item.activityId}
                      className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-subtle)]"
                    >
                      <span className="truncate text-[var(--text-secondary)]">
                        <strong className="text-[var(--text-primary)] tabular-nums">
                          {item.count}×
                        </strong>{' '}
                        {item.activityName}
                      </span>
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
            </div>

            {/* Wellbeing & Efficiency Check-in */}
            <div className="space-y-3 pt-1 border-t border-[var(--border-subtle)]">
              {modules.wellbeing && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="block text-[11px] font-medium text-[var(--text-muted)] mb-1.5">
                      Mood (1–5)
                    </span>
                    <div
                      role="group"
                      aria-label="Mood rating 1 to 5"
                      className="flex items-center gap-1"
                    >
                      {RATING_SCALE.map((val) => (
                        <button
                          key={val}
                          type="button"
                          aria-pressed={mood === val}
                          aria-label={`Mood ${val} of 5`}
                          onClick={() => {
                            setMood((prev) => (prev === val ? undefined : val));
                            setIsDirty(true);
                          }}
                          className={cn(
                            'flex-1 h-8 rounded-lg text-xs font-semibold tabular-nums border transition-colors cursor-pointer',
                            mood === val
                              ? 'bg-[var(--positive-soft)] border-[var(--positive-border)] text-[var(--positive)]'
                              : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          )}
                        >
                          {val}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="block text-[11px] font-medium text-[var(--text-muted)] mb-1.5">
                      Energy (1–5)
                    </span>
                    <div
                      role="group"
                      aria-label="Energy rating 1 to 5"
                      className="flex items-center gap-1"
                    >
                      {RATING_SCALE.map((val) => (
                        <button
                          key={val}
                          type="button"
                          aria-pressed={energy === val}
                          aria-label={`Energy ${val} of 5`}
                          onClick={() => {
                            setEnergy((prev) => (prev === val ? undefined : val));
                            setIsDirty(true);
                          }}
                          className={cn(
                            'flex-1 h-8 rounded-lg text-xs font-semibold tabular-nums border transition-colors cursor-pointer',
                            energy === val
                              ? 'bg-[var(--amber-soft)] border-[#f59e0b]/40 text-[var(--amber)]'
                              : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          )}
                        >
                          {val}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="planned-hours-input"
                    className="text-[11px] font-medium text-[var(--text-muted)]"
                  >
                    Active Hours (0.5 hr step)
                  </label>
                  {cbeRate !== null && (
                    <span
                      className={cn(
                        'text-[11px] font-semibold tabular-nums',
                        cbeRate >= 0
                          ? 'text-[var(--cat-study)]'
                          : 'text-[var(--negative)]'
                      )}
                    >
                      {formatSigned(cbeRate)} / hr
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-1">
                  <button
                    type="button"
                    onClick={() => stepActiveHours(-0.5)}
                    disabled={!parsedPlannedHours || parsedPlannedHours <= 0}
                    aria-label="Decrease active hours by 0.5"
                    className="w-10 h-10 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-30 cursor-pointer transition-colors shrink-0"
                  >
                    <Minus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  </button>
                  <input
                    id="planned-hours-input"
                    type="number"
                    min={0}
                    max={24}
                    step={0.5}
                    value={plannedHoursInput}
                    onChange={(e) => {
                      setPlannedHoursInput(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="0.0 hrs"
                    className="flex-1 min-w-0 h-10 sm:h-8 text-center text-sm font-semibold bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] tabular-nums focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => stepActiveHours(0.5)}
                    disabled={(parsedPlannedHours ?? 0) >= 24}
                    aria-label="Increase active hours by 0.5"
                    className="w-10 h-10 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-30 cursor-pointer transition-colors shrink-0"
                  >
                    <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Note */}
            <div>
              <label
                htmlFor="nightly-note-input"
                className="block text-[11px] font-medium text-[var(--text-muted)] mb-1.5"
              >
                Nightly Note (optional)
              </label>
              <textarea
                id="nightly-note-input"
                rows={2}
                value={note}
                onChange={(e) => {
                  setNote(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="What went well? What caused distractions?"
                className="w-full px-3 py-2 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-none"
              />
            </div>

            <div className="space-y-2 pt-1">
              <Button
                variant="positive"
                size="lg"
                className="w-full"
                onClick={() => void handleSave()}
                disabled={saving}
              >
                <Save className="w-4 h-4" />
                {savedEntry ? 'Update Daily Entry' : 'Save Daily Entry'}
              </Button>
              {savedEntry && (
                <Button
                  variant="danger"
                  size="md"
                  className="w-full"
                  onClick={() => setConfirmDeleteOpen(true)}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Saved Entry
                </Button>
              )}
            </div>
            <p className="text-[10px] text-center text-[var(--text-muted)]">
              Tip: Press{' '}
              <kbd className="px-1 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                Ctrl+S
              </kbd>{' '}
              to save immediately
            </p>
          </div>
        </aside>
      </div>

      {/* Compact Sticky Mobile/Tablet Bottom Action Bar (< xl) */}
      <div
        className={cn(
          'fixed bottom-0 inset-x-0 z-20 xl:hidden pb-safe border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/95 backdrop-blur-md px-4 pt-3 shadow-2xl',
          milestonePulse && 'border-[var(--positive-border)]'
        )}
      >
        <div className="flex items-center justify-between gap-3 max-w-4xl mx-auto">
          <div className="min-w-0">
            <div className="flex items-baseline gap-2">
              <span
                className={cn(
                  'text-2xl font-extrabold tabular-nums leading-none',
                  totals.score > 0
                    ? 'text-[var(--positive)]'
                    : totals.score < 0
                      ? 'text-[var(--negative)]'
                      : 'text-[var(--text-primary)]'
                )}
              >
                {formatSigned(totals.score)}
              </span>
              <span className="text-[11px] text-[var(--text-muted)] tabular-nums truncate">
                <span className="text-[var(--positive)]">
                  +{totals.positiveTotal}
                </span>{' '}
                /{' '}
                <span className="text-[var(--negative)]">
                  {totals.negativeTotal}
                </span>
              </span>
            </div>
            <div className="text-[10px] text-[var(--text-muted)] tabular-nums mt-0.5">
              Goal {settings.dailyMinTarget}
              {cbeRate !== null ? ` • ${formatSigned(cbeRate)}/hr` : ''}
              {efficiencyPercent !== null ? ` • ${efficiencyPercent}% eff` : ''}
              {dayTag !== 'normal' ? ` • ${DAY_TAG_LABELS[dayTag]}` : ''}
            </div>
          </div>

          <Button
            variant="positive"
            size="md"
            className="h-11 px-5 shrink-0"
            onClick={() => void handleSave()}
            disabled={saving}
          >
            <Save className="w-4 h-4" />
            {savedEntry ? 'Update' : 'Save'}
          </Button>
        </div>
      </div>

      {/* Delete confirmation */}
      <ConfirmDialog
        open={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
        title="Delete Daily Entry?"
        description={`This permanently removes your saved CBE score and activity log for ${formatFullDate(selectedTrackerDate)}.`}
        confirmLabel="Delete Entry"
        variant="danger"
      />

      {/* Unsaved date switch confirmation */}
      <ConfirmDialog
        open={Boolean(confirmSwitchDate)}
        onClose={() => setConfirmSwitchDate(null)}
        onConfirm={() => {
          if (confirmSwitchDate) setSelectedTrackerDate(confirmSwitchDate);
          setConfirmSwitchDate(null);
        }}
        title="Discard Unsaved Changes?"
        description={`You have unsaved changes for ${selectedTrackerDate}. Switching dates will discard your current draft.`}
        confirmLabel="Discard & Switch"
        variant="primary"
      />

      {/* Copy yesterday overwrite confirmation */}
      <ConfirmDialog
        open={confirmCopyOpen}
        onClose={() => setConfirmCopyOpen(false)}
        onConfirm={() => {
          applyCopyFromYesterday();
          setConfirmCopyOpen(false);
        }}
        title="Replace Draft with Yesterday?"
        description={`Your draft already has ${totals.normalizedItems.length} activity items. Copying ${yesterdayKey} will replace your current draft counts.`}
        confirmLabel="Replace Draft"
        variant="primary"
      />
    </div>
  );
}

const ActivityStepperRow = React.memo(function ActivityStepperRow({
  activity,
  pointsPerUnit,
  count,
  subtotal,
  warningBadge,
  onCountChange,
}: {
  activity: Activity;
  pointsPerUnit: number;
  count: number;
  subtotal: number;
  warningBadge?: string;
  onCountChange: (activityId: string, nextVal: number) => void;
}) {
  const isPositive = activity.type === 'positive';
  const active = count > 0;
  const inputId = `activity-count-${activity.id}`;

  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl px-3.5 py-3 border transition-all duration-150',
        active
          ? isPositive
            ? 'bg-[var(--positive-soft)] border-[var(--positive-border)]'
            : 'bg-[var(--negative-soft)] border-[var(--negative-border)]'
          : 'bg-[var(--bg-input)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor={inputId}
            className="text-sm font-medium text-[var(--text-primary)] leading-snug cursor-pointer"
          >
            {activity.name}
          </label>
          {warningBadge && (
            <Badge variant="amber">
              <AlertTriangle className="w-3 h-3" />
              {warningBadge}
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-[var(--text-muted)]">
          <span
            className={cn(
              'font-semibold tabular-nums',
              isPositive ? 'text-[var(--positive)]' : 'text-[var(--negative)]'
            )}
          >
            {pointsPerUnit > 0 ? `+${pointsPerUnit}` : pointsPerUnit} pts /{' '}
            {activity.unitLabel}
          </span>
          <span>•</span>
          <span>{CATEGORY_LABELS[activity.category] ?? 'Custom'}</span>
          {activity.dailyGoal && isPositive && (
            <>
              <span>•</span>
              <span
                className={cn(
                  'tabular-nums',
                  count >= activity.dailyGoal &&
                    'text-[var(--positive)] font-medium'
                )}
              >
                Goal: {count}/{activity.dailyGoal}
              </span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
        <div
          className={cn(
            'text-xs font-bold tabular-nums min-w-[54px] text-right',
            subtotal > 0
              ? 'text-[var(--positive)]'
              : subtotal < 0
                ? 'text-[var(--negative)]'
                : 'text-[var(--text-muted)]'
          )}
        >
          {subtotal === 0 ? '0 pts' : `${formatSigned(subtotal)} pts`}
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] p-1">
          <button
            type="button"
            onClick={() => onCountChange(activity.id, count - 1)}
            disabled={count <= 0}
            aria-label={`Decrease ${activity.name}`}
            className="w-10 h-10 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] disabled:opacity-30 cursor-pointer transition-colors"
          >
            <Minus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>
          <input
            id={inputId}
            type="number"
            min={0}
            max={999}
            step={1}
            value={count}
            onChange={(e) => onCountChange(activity.id, Number(e.target.value))}
            aria-label={`Count for ${activity.name}`}
            className="w-12 h-10 sm:h-8 text-center text-sm font-semibold bg-transparent text-[var(--text-primary)] tabular-nums focus:outline-none"
          />
          <button
            type="button"
            onClick={() => onCountChange(activity.id, count + 1)}
            aria-label={`Increase ${activity.name}`}
            className="w-10 h-10 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
});
