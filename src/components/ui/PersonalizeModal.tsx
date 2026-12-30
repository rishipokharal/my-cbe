import { useEffect, useId, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Code2,
  Dumbbell,
  GraduationCap,
  SlidersHorizontal,
  Sparkles,
  Video,
} from 'lucide-react';
import { useCBE } from '../../context/CBEContext';
import type { InterestPresetId } from '../../types/cbe';
import {
  INTEREST_PRESETS,
  buildActivitiesFromPresets,
  getRecommendedDailyTarget,
} from '../../lib/presets';
import { cn } from '../../lib/cn';
import { Badge } from './Badge';
import { Button } from './Button';
import { Modal } from './Modal';

const PRESET_ICONS: Record<
  InterestPresetId,
  React.ComponentType<{ className?: string }>
> = {
  student: GraduationCap,
  creator: Video,
  fitness: Dumbbell,
  coding: Code2,
  balanced: Sparkles,
  blank: SlidersHorizontal,
};

const PRESET_COLORS: Record<InterestPresetId, { bg: string; text: string }> = {
  student: { bg: 'var(--cat-study-soft)', text: 'var(--cat-study)' },
  creator: { bg: 'var(--cat-content-soft)', text: 'var(--cat-content)' },
  fitness: { bg: 'var(--positive-soft)', text: 'var(--positive)' },
  coding: { bg: 'var(--cat-study-soft)', text: 'var(--cat-study)' },
  balanced: { bg: 'var(--cat-discipline-soft)', text: 'var(--cat-discipline)' },
  blank: { bg: 'var(--bg-elevated)', text: 'var(--text-secondary)' },
};

export function PersonalizeModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { settings, entries, activities, applyPersonalization, setRoute } =
    useCBE();
  const baseId = useId();
  const nameId = `${baseId}-name`;
  const dailyId = `${baseId}-daily`;
  const weeklyId = `${baseId}-weekly`;

  const [step, setStep] = useState<1 | 2>(1);
  const [selected, setSelected] = useState<InterestPresetId[]>(['student']);
  const [userName, setUserName] = useState(settings.userName);
  const [dailyMin, setDailyMin] = useState(String(settings.dailyMinTarget));
  const [weeklyTarget, setWeeklyTarget] = useState(String(settings.weeklyTarget));
  const [mode, setMode] = useState<'replace' | 'merge'>('replace');
  const [saving, setSaving] = useState(false);

  const hasExistingData = entries.length > 0 || activities.some((a) => !a.isDefault);

  useEffect(() => {
    if (!open) return;
    setStep(1);
    const saved = settings.interestPresets?.filter((id) =>
      INTEREST_PRESETS.some((p) => p.id === id)
    );
    setSelected(saved && saved.length > 0 ? saved : ['student']);
    setUserName(settings.userName);
    setDailyMin(String(settings.dailyMinTarget));
    setWeeklyTarget(String(settings.weeklyTarget));
    setMode(hasExistingData ? 'merge' : 'replace');
  }, [open, settings, hasExistingData]);

  const togglePreset = (id: InterestPresetId) => {
    setSelected((prev) => {
      if (id === 'blank') return ['blank'];
      const withoutBlank = prev.filter((item) => item !== 'blank');
      if (withoutBlank.includes(id)) {
        const next = withoutBlank.filter((item) => item !== id);
        return next.length > 0 ? next : [id];
      }
      if (withoutBlank.length >= 3) {
        return [...withoutBlank.slice(1), id];
      }
      return [...withoutBlank, id];
    });
  };

  const previewActivities = useMemo(
    () => buildActivitiesFromPresets(selected),
    [selected]
  );

  const previewWins = useMemo(
    () => previewActivities.filter((a) => a.type === 'positive'),
    [previewActivities]
  );
  const previewPenalties = useMemo(
    () => previewActivities.filter((a) => a.type === 'negative'),
    [previewActivities]
  );

  const handleNext = () => {
    const rec = getRecommendedDailyTarget(selected);
    setDailyMin(String(rec));
    setWeeklyTarget(String(rec * 7));
    setStep(2);
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const dm = Math.max(1, Math.round(Number(dailyMin) || 8));
      const wt = Math.max(1, Math.round(Number(weeklyTarget) || dm * 7));
      await applyPersonalization({
        userName: userName.trim() || settings.userName,
        presetIds: selected,
        dailyMinTarget: dm,
        weeklyTarget: wt,
        mode: hasExistingData ? mode : 'replace',
      });
      onClose();
      if (selected.includes('blank')) {
        setRoute('activities');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={step === 1 ? 'Personalize Your Focus' : 'Name & Daily Goals'}
      subtitle={
        step === 1
          ? 'Pick 1–3 focus areas so your tracker fits your life — or start blank.'
          : 'Confirm your name, targets, and activity preview. Everything stays editable later.'
      }
      maxWidth="max-w-xl"
    >
      {step === 1 ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {INTEREST_PRESETS.map((preset) => {
              const Icon = PRESET_ICONS[preset.id];
              const color = PRESET_COLORS[preset.id];
              const active = selected.includes(preset.id);
              const winsCount = preset.activities.filter(
                (a) => a.type === 'positive'
              ).length;
              const penCount = preset.activities.filter(
                (a) => a.type === 'negative'
              ).length;

              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => togglePreset(preset.id)}
                  aria-pressed={active}
                  className={cn(
                    'relative text-left p-3.5 rounded-2xl border transition-all cursor-pointer flex flex-col gap-2',
                    active
                      ? 'bg-[var(--bg-elevated)] border-[var(--positive-border)] ring-1 ring-[var(--positive)]/40'
                      : 'bg-[var(--bg-input)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div
                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: color.bg, color: color.text }}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span
                      className={cn(
                        'w-5 h-5 rounded-full flex items-center justify-center border shrink-0 transition-colors',
                        active
                          ? 'bg-[var(--positive)] border-[var(--positive)] text-black'
                          : 'border-[var(--border-strong)]'
                      )}
                    >
                      {active && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-primary)] leading-tight">
                      {preset.title}
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] mt-1 leading-relaxed">
                      {preset.tagline}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {preset.id === 'blank' ? (
                      <Badge variant="neutral">0 pre-filled</Badge>
                    ) : (
                      <>
                        <Badge variant="positive">+{winsCount} wins</Badge>
                        <Badge variant="negative">{penCount} penalties</Badge>
                      </>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <span className="text-[11px] text-[var(--text-muted)]">
              {selected.includes('blank')
                ? 'Starting with an empty activity list'
                : `${selected.length}/3 selected • ${previewActivities.length} unique activities`}
            </span>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button variant="positive" size="sm" onClick={handleNext}>
                Continue
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-3">
              <label
                htmlFor={nameId}
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Display Name
              </label>
              <input
                id={nameId}
                type="text"
                maxLength={40}
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="What should we call you?"
                className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
              />
            </div>
            <div>
              <label
                htmlFor={dailyId}
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Daily Minimum
              </label>
              <input
                id={dailyId}
                type="number"
                min={1}
                step={1}
                value={dailyMin}
                onChange={(e) => {
                  setDailyMin(e.target.value);
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 1) {
                    setWeeklyTarget(String(Math.round(n) * 7));
                  }
                }}
                className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor={weeklyId}
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Weekly Score Target
              </label>
              <input
                id={weeklyId}
                type="number"
                min={1}
                step={1}
                value={weeklyTarget}
                onChange={(e) => setWeeklyTarget(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] tabular-nums"
              />
            </div>
          </div>

          {hasExistingData && !selected.includes('blank') && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                How should we apply these activities?
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMode('merge')}
                  className={cn(
                    'p-3 rounded-xl border text-left transition-colors cursor-pointer',
                    mode === 'merge'
                      ? 'bg-[var(--bg-elevated)] border-[var(--positive-border)]'
                      : 'bg-[var(--bg-input)] border-[var(--border-subtle)]'
                  )}
                >
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Add to existing
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    Keep current list &amp; add new ones
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('replace')}
                  className={cn(
                    'p-3 rounded-xl border text-left transition-colors cursor-pointer',
                    mode === 'replace'
                      ? 'bg-[var(--bg-elevated)] border-[var(--positive-border)]'
                      : 'bg-[var(--bg-input)] border-[var(--border-subtle)]'
                  )}
                >
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Replace activity list
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    Past daily scores stay safe
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* Preview */}
          <div className="rounded-2xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-3.5 space-y-2.5 max-h-48 overflow-y-auto">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <span>Preview</span>
              <span>
                {selected.includes('blank')
                  ? 'Empty list'
                  : `${previewWins.length} wins • ${previewPenalties.length} penalties`}
              </span>
            </div>
            {selected.includes('blank') ? (
              <p className="text-xs text-[var(--text-secondary)]">
                After saving, we&apos;ll take you straight to the Activities page so you can create your own Wins and Penalties.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {previewWins.map((w) => (
                  <Badge key={w.id} variant="positive">
                    {w.name} +{w.points}
                  </Badge>
                ))}
                {previewPenalties.map((p) => (
                  <Badge key={p.id} variant="negative">
                    {p.name} {p.points}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <Button variant="ghost" size="sm" onClick={() => setStep(1)}>
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </Button>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button
                variant="positive"
                size="sm"
                onClick={() => void handleSave()}
                disabled={saving}
              >
                <Check className="w-3.5 h-3.5" />
                Save &amp; Apply
              </Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
