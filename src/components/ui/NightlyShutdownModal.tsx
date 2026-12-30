import { useEffect, useId, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Flame,
  MoonStar,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useCBE } from '../../context/CBEContext';
import type { DayTag, EntryItem } from '../../types/cbe';
import { normalizeEnabledModules } from '../../lib/defaults';
import { cn } from '../../lib/cn';
import { Button } from './Button';
import { Modal } from './Modal';

interface NightlyShutdownModalProps {
  open: boolean;
  onClose: () => void;
}

const DAY_TAG_OPTIONS: Array<{
  id: DayTag;
  label: string;
  hint: string;
  isFreeze: boolean;
}> = [
  { id: 'normal', label: 'Normal', hint: 'Standard day', isFreeze: false },
  { id: 'rest', label: 'Rest', hint: 'Recovery freeze', isFreeze: true },
  { id: 'exam', label: 'Exam', hint: 'Exam week freeze', isFreeze: true },
  { id: 'sick', label: 'Sick', hint: 'Health freeze', isFreeze: true },
];

const MOOD_LABELS = ['Rough', 'Low', 'Okay', 'Good', 'Great'];
const ENERGY_LABELS = ['Drained', 'Low', 'Steady', 'High', 'Peak'];

export function NightlyShutdownModal({
  open,
  onClose,
}: NightlyShutdownModalProps) {
  const {
    entriesMap,
    activeActivities,
    settings,
    streakStats,
    saveDailyEntry,
    openTrackerForDate,
    todayKey,
  } = useCBE();
  const modules = normalizeEnabledModules(
    settings.enabledModules,
    settings.lichessUsername
  );

  const baseId = useId();
  const winId = `${baseId}-win-note`;
  const distractionId = `${baseId}-distraction-note`;
  const tomorrowId = `${baseId}-tomorrow-focus`;
  const noteId = `${baseId}-evening-note`;

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [dayTag, setDayTag] = useState<DayTag>('normal');
  const [mood, setMood] = useState<number | undefined>(undefined);
  const [energy, setEnergy] = useState<number | undefined>(undefined);
  const [winNote, setWinNote] = useState('');
  const [distractionNote, setDistractionNote] = useState('');
  const [tomorrowFocus, setTomorrowFocus] = useState('');
  const [note, setNote] = useState('');
  const [noPhoneChecked, setNoPhoneChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [finalScore, setFinalScore] = useState<number | null>(null);

  const todayEntry = entriesMap.get(todayKey);
  const noPhoneActivity = useMemo(
    () =>
      activeActivities.find(
        (a) => a.id === 'pos-no-phone' || a.metricTag === 'no_phone'
      ) ?? null,
    [activeActivities]
  );

  // Hydrate wizard state from today's saved entry whenever opened
  useEffect(() => {
    if (!open) return;
    setStep(1);
    setFinalScore(null);
    setDayTag(todayEntry?.dayTag ?? 'normal');
    setMood(todayEntry?.mood);
    setEnergy(todayEntry?.energy);
    setWinNote(todayEntry?.winNote ?? '');
    setDistractionNote(todayEntry?.distractionNote ?? '');
    setTomorrowFocus(todayEntry?.tomorrowFocus ?? '');
    setNote(todayEntry?.note ?? '');
    const hasNoPhone = Boolean(
      todayEntry?.items.some(
        (it) =>
          (noPhoneActivity && it.activityId === noPhoneActivity.id) ||
          it.activityId === 'pos-no-phone'
      )
    );
    setNoPhoneChecked(hasNoPhone);
  }, [open, todayEntry, noPhoneActivity]);

  // Compute preview items & score incorporating the Step 2 no-phone toggle
  const preview = useMemo(() => {
    const baseItems: EntryItem[] = todayEntry ? [...todayEntry.items] : [];
    const targetId = noPhoneActivity?.id ?? 'pos-no-phone';
    const existingIdx = baseItems.findIndex((it) => it.activityId === targetId);

    const updatedItems = [...baseItems];
    if (noPhoneChecked && existingIdx === -1 && noPhoneActivity) {
      updatedItems.push({
        activityId: noPhoneActivity.id,
        activityName: noPhoneActivity.name,
        type: 'positive',
        category: noPhoneActivity.category,
        unitLabel: noPhoneActivity.unitLabel,
        metricTag: noPhoneActivity.metricTag,
        pointsPerUnit: Math.abs(noPhoneActivity.points),
        count: 1,
        subtotal: Math.abs(noPhoneActivity.points),
      });
    } else if (!noPhoneChecked && existingIdx !== -1) {
      updatedItems.splice(existingIdx, 1);
    }

    const pos = updatedItems
      .filter((it) => it.pointsPerUnit >= 0)
      .reduce((sum, it) => sum + it.count * it.pointsPerUnit, 0);
    const neg = updatedItems
      .filter((it) => it.pointsPerUnit < 0)
      .reduce((sum, it) => sum + it.count * it.pointsPerUnit, 0);

    return {
      items: updatedItems,
      positiveTotal: pos,
      negativeTotal: neg,
      score: pos + neg,
      negativeItems: updatedItems.filter((it) => it.pointsPerUnit < 0),
    };
  }, [todayEntry, noPhoneActivity, noPhoneChecked]);

  const isFreezeDay = dayTag !== 'normal';
  const progressPct = Math.min(
    100,
    Math.max(0, Math.round((preview.score / Math.max(1, settings.dailyMinTarget)) * 100))
  );

  const handleComplete = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const saved = await saveDailyEntry(todayKey, preview.items, note, {
        dayTag,
        mood,
        energy,
        winNote: winNote.trim() || undefined,
        distractionNote: distractionNote.trim() || undefined,
        tomorrowFocus: tomorrowFocus.trim() || undefined,
      });
      setFinalScore(saved.score);
      setStep(4);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={step === 4 ? 'Nightly Check-in Complete' : 'Nightly Shutdown'}
      subtitle={
        step === 4
          ? `${todayKey} saved. Rest well and close the loop cleanly.`
          : `Step ${step} of 3 • Guided evening close-out for ${todayKey}`
      }
      maxWidth="max-w-lg"
    >
      {/* Stepper Bar */}
      {step < 4 && (
        <div className="flex items-center gap-2 mb-5" aria-hidden="true">
          {[
            { num: 1, label: 'Snapshot' },
            { num: 2, label: 'Reflect' },
            { num: 3, label: 'Tomorrow' },
          ].map((s) => (
            <div key={s.num} className="flex-1">
              <div
                className={cn(
                  'h-1.5 rounded-full transition-colors',
                  step >= s.num ? 'bg-[var(--positive)]' : 'bg-[var(--bg-elevated)]'
                )}
              />
              <div
                className={cn(
                  'text-[10px] font-medium mt-1',
                  step === s.num
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)]'
                )}
              >
                {s.num}. {s.label}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* STEP 1: Snapshot, Day Tag, Mood, Energy, Win */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Today&apos;s CBE Snapshot
                </div>
                <div className="flex items-baseline gap-2 mt-0.5 tabular-nums">
                  <span
                    className={cn(
                      'text-2xl font-extrabold',
                      preview.score < 0
                        ? 'text-[var(--negative)]'
                        : preview.score > 0
                          ? 'text-[var(--positive)]'
                          : 'text-[var(--text-primary)]'
                    )}
                  >
                    {preview.score > 0 ? `+${preview.score}` : preview.score}
                  </span>
                  <span className="text-xs text-[var(--text-secondary)]">
                    / {settings.dailyMinTarget} pt goal
                  </span>
                </div>
              </div>
              <div className="text-right text-xs tabular-nums">
                <div className="text-[var(--positive)] font-medium">
                  +{preview.positiveTotal} pos
                </div>
                <div className="text-[var(--negative)] font-medium">
                  {preview.negativeTotal} neg
                </div>
              </div>
            </div>
            <div className="h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden mt-3">
              <div
                className="h-full rounded-full bg-[var(--positive)] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <fieldset>
            <legend className="block text-xs font-medium text-[var(--text-secondary)] mb-2">
              Day Tag
            </legend>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {DAY_TAG_OPTIONS.map((opt) => {
                const active = dayTag === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setDayTag(opt.id)}
                    className={cn(
                      'p-2.5 rounded-xl border text-left transition-all cursor-pointer min-h-[54px]',
                      active
                        ? opt.isFreeze
                          ? 'bg-[var(--amber-soft)] border-[var(--amber)]/50 text-[var(--text-primary)]'
                          : 'bg-[var(--positive-soft)] border-[var(--positive-border)] text-[var(--text-primary)]'
                        : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                    )}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                      {opt.hint}
                    </div>
                  </button>
                );
              })}
            </div>
            {isFreezeDay && (
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-[var(--amber)] bg-[var(--amber-soft)] border border-[var(--amber)]/25 rounded-lg px-2.5 py-2">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                Streak freeze active: protects your streak without breaking it or
                skewing your consistency score.
              </p>
            )}
          </fieldset>

          {modules.wellbeing && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <fieldset>
                <legend className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)] mb-1.5 w-full">
                  <span>Mood (1–5)</span>
                  {mood && (
                    <span className="text-[11px] text-[var(--text-primary)]">
                      {MOOD_LABELS[mood - 1]}
                    </span>
                  )}
                </legend>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={mood === n}
                      onClick={() => setMood(mood === n ? undefined : n)}
                      className={cn(
                        'flex-1 h-10 rounded-xl border text-xs font-semibold tabular-nums transition-colors cursor-pointer',
                        mood === n
                          ? 'bg-[var(--positive-soft)] border-[var(--positive-border)] text-[var(--positive)]'
                          : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend className="flex items-center justify-between text-xs font-medium text-[var(--text-secondary)] mb-1.5 w-full">
                  <span>Energy (1–5)</span>
                  {energy && (
                    <span className="text-[11px] text-[var(--text-primary)]">
                      {ENERGY_LABELS[energy - 1]}
                    </span>
                  )}
                </legend>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={energy === n}
                      onClick={() => setEnergy(energy === n ? undefined : n)}
                      className={cn(
                        'flex-1 h-10 rounded-xl border text-xs font-semibold tabular-nums transition-colors cursor-pointer',
                        energy === n
                          ? 'bg-[var(--amber-soft)] border-[var(--amber)]/45 text-[var(--amber)]'
                          : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          )}

          <div>
            <label
              htmlFor={winId}
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Biggest win today
            </label>
            <input
              id={winId}
              type="text"
              value={winNote}
              onChange={(e) => setWinNote(e.target.value)}
              placeholder="e.g., Finished 3 distraction-free coding blocks"
              className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => setStep(2)}>
              Next
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 2: Distractions & No-Phone Morning Check */}
      {step === 2 && (
        <div className="space-y-4">
          {noPhoneActivity && (
            <button
              type="button"
              aria-pressed={noPhoneChecked}
              onClick={() => setNoPhoneChecked((v) => !v)}
              className={cn(
                'w-full flex items-center justify-between gap-3 p-3.5 rounded-xl border text-left transition-all cursor-pointer min-h-[60px]',
                noPhoneChecked
                  ? 'bg-[var(--positive-soft)] border-[var(--positive-border)]'
                  : 'bg-[var(--bg-input)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
              )}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={cn(
                    'w-9 h-9 rounded-xl flex items-center justify-center shrink-0',
                    noPhoneChecked
                      ? 'bg-[var(--positive)]/20 text-[var(--positive)]'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
                  )}
                >
                  <Smartphone className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    No-phone first 30 min?
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    {noPhoneChecked
                      ? `Checked! Included (+${Math.abs(noPhoneActivity.points)} pts)`
                      : `Tap to add +${Math.abs(noPhoneActivity.points)} pts to today`}
                  </div>
                </div>
              </div>
              <span
                className={cn(
                  'shrink-0 text-xs font-semibold px-2.5 py-1 rounded-lg border tabular-nums',
                  noPhoneChecked
                    ? 'bg-[var(--positive)] text-[#052e16] border-transparent'
                    : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                )}
              >
                {noPhoneChecked ? 'Done' : `+${Math.abs(noPhoneActivity.points)}`}
              </span>
            </button>
          )}

          {preview.negativeItems.length > 0 && (
            <div className="rounded-xl border border-[var(--negative-border)] bg-[var(--negative-soft)] p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--negative)] mb-1.5">
                Penalties Logged Today
              </div>
              <ul className="space-y-1">
                {preview.negativeItems.map((item) => (
                  <li
                    key={item.activityId}
                    className="flex items-center justify-between gap-2 text-xs text-[var(--text-primary)]"
                  >
                    <span className="truncate">
                      {item.activityName} × {item.count}
                    </span>
                    <span className="font-semibold text-[var(--negative)] tabular-nums shrink-0">
                      {item.count * item.pointsPerUnit}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <label
              htmlFor={distractionId}
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Distractions &amp; friction reflection
            </label>
            <textarea
              id={distractionId}
              rows={3}
              value={distractionNote}
              onChange={(e) => setDistractionNote(e.target.value)}
              placeholder="What pulled you off track today? One small fix for tomorrow..."
              className="w-full p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-none"
            />
          </div>

          <div className="flex justify-between gap-2.5 pt-2">
            <Button variant="secondary" onClick={() => setStep(1)}>
              <ArrowLeft className="w-4 h-4" />
              Back
            </Button>
            <Button variant="primary" onClick={() => setStep(3)}>
              Next
              <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 3: Tomorrow's #1 Priority */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3.5 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--amber-soft)] text-[var(--amber)] flex items-center justify-center shrink-0">
              <MoonStar className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Leave today on a win
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                Pick one clear #1 priority so tomorrow starts with momentum.
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor={tomorrowId}
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              One #1 priority for tomorrow
            </label>
            <textarea
              id={tomorrowId}
              rows={2}
              value={tomorrowFocus}
              onChange={(e) => setTomorrowFocus(e.target.value)}
              placeholder="e.g., Ship 1 YouTube Short draft before lunch"
              className="w-full p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] resize-none"
            />
          </div>

          <div>
            <label
              htmlFor={noteId}
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Optional evening note
            </label>
            <input
              id={noteId}
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Anything else worth remembering..."
              className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <div className="flex justify-between gap-2.5 pt-2">
            <Button variant="secondary" onClick={() => setStep(2)}>
              <ArrowLeft className="w-4 h-4" />
              Back
            </Button>
            <Button
              variant="positive"
              onClick={handleComplete}
              disabled={saving}
            >
              <CheckCircle2 className="w-4 h-4" />
              {saving ? 'Saving...' : 'Complete Nightly Check-in'}
            </Button>
          </div>
        </div>
      )}

      {/* STEP 4: Celebratory Completion Summary */}
      {step === 4 && (
        <div className="text-center space-y-5 py-2">
          <div className="mx-auto w-16 h-16 rounded-2xl bg-[var(--positive-soft)] border border-[var(--positive-border)] flex items-center justify-center shadow-[0_0_28px_rgba(34,197,94,0.2)]">
            <Sparkles className="w-8 h-8 text-[var(--positive)]" />
          </div>

          <div>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-[var(--text-primary)]">
              {(finalScore ?? preview.score) > 0
                ? `+${finalScore ?? preview.score}`
                : (finalScore ?? preview.score)}{' '}
              pts
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              {isFreezeDay
                ? `Logged as a ${dayTag} freeze day — streak protected.`
                : (finalScore ?? preview.score) >= settings.dailyMinTarget
                  ? 'Daily goal crushed! Consistency compounds.'
                  : 'Honestly logged. Every closed loop builds the habit.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-left">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <Flame className="w-3.5 h-3.5 text-[var(--positive)]" />
                Current Streak
              </div>
              <div className="text-lg font-bold tabular-nums mt-1 text-[var(--text-primary)]">
                {streakStats.currentStreak}d
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3">
              <div className="text-[11px] text-[var(--text-muted)]">Day Tag</div>
              <div className="text-lg font-bold capitalize mt-1 text-[var(--text-primary)]">
                {dayTag}
              </div>
            </div>
          </div>

          {tomorrowFocus.trim() && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3.5 text-left">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--amber)]">
                Tomorrow&apos;s #1 Focus
              </div>
              <p className="text-sm text-[var(--text-primary)] mt-1">
                {tomorrowFocus.trim()}
              </p>
            </div>
          )}

          <div className="flex flex-col sm:flex-row justify-center gap-2.5 pt-1">
            <Button
              variant="secondary"
              onClick={() => {
                onClose();
                openTrackerForDate(todayKey);
              }}
            >
              Open Daily Tracker
            </Button>
            <Button variant="positive" onClick={onClose} className="min-w-[120px]">
              Done
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
