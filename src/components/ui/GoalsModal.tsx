import { useEffect, useId, useState } from 'react';
import { useCBE } from '../../context/CBEContext';
import type {
  ActivityCategory,
  RingColorKey,
  RingConfig,
  StreakRule,
} from '../../types/cbe';
import {
  CATEGORY_LABELS,
  RING_COLOR_PRESETS,
  createDefaultRingConfig,
  normalizeRingConfig,
} from '../../lib/defaults';
import { cn } from '../../lib/cn';
import { Button } from './Button';
import { Modal } from './Modal';

const RING_CATEGORIES: ActivityCategory[] = [
  'study',
  'content',
  'chess',
  'discipline',
  'custom',
];

const RING_COLORS: RingColorKey[] = [
  'blue',
  'purple',
  'orange',
  'teal',
  'pink',
  'green',
];

export function GoalsModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { settings, updateSettings } = useCBE();
  const baseId = useId();
  const dailyId = `${baseId}-daily-min`;
  const weeklyId = `${baseId}-weekly-target`;
  const growthId = `${baseId}-growth-percent`;
  const ruleMeetsId = `${baseId}-rule-meets-min`;
  const ruleAnyId = `${baseId}-rule-any-entry`;
  const errorId = `${baseId}-error`;

  const [dailyMinTarget, setDailyMinTarget] = useState(
    String(settings.dailyMinTarget)
  );
  const [weeklyTarget, setWeeklyTarget] = useState(String(settings.weeklyTarget));
  const [growthPercent, setGrowthPercent] = useState(
    settings.nextWeekGrowthPercent
  );
  const [streakRule, setStreakRule] = useState<StreakRule>(settings.streakRule);
  const [ringConfig, setRingConfig] = useState<[RingConfig, RingConfig]>(() =>
    normalizeRingConfig(settings.ringConfig)
  );
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setDailyMinTarget(String(settings.dailyMinTarget));
      setWeeklyTarget(String(settings.weeklyTarget));
      setGrowthPercent(settings.nextWeekGrowthPercent);
      setStreakRule(settings.streakRule);
      setRingConfig(normalizeRingConfig(settings.ringConfig));
      setError('');
    }
  }, [open, settings]);

  const updateRing = (idx: 0 | 1, patch: Partial<RingConfig>) => {
    setRingConfig((prev) => {
      const next: [RingConfig, RingConfig] = [{ ...prev[0] }, { ...prev[1] }];
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
  };

  const toggleRingCategory = (idx: 0 | 1, cat: ActivityCategory) => {
    setRingConfig((prev) => {
      const current = prev[idx].categories;
      const exists = current.includes(cat);
      const updated = exists
        ? current.filter((c) => c !== cat)
        : [...current, cat];
      if (updated.length === 0) return prev;
      const next: [RingConfig, RingConfig] = [{ ...prev[0] }, { ...prev[1] }];
      next[idx] = { ...next[idx], categories: updated };
      return next;
    });
  };

  const handleSave = async () => {
    const dm = Number(dailyMinTarget);
    const wt = Number(weeklyTarget);
    if (!Number.isFinite(dm) || dm < 1) {
      setError('Daily minimum target must be at least 1 point.');
      return;
    }
    if (!Number.isFinite(wt) || wt < 1) {
      setError('Weekly score target must be at least 1 point.');
      return;
    }
    await updateSettings({
      dailyMinTarget: Math.round(dm),
      weeklyTarget: Math.round(wt),
      nextWeekGrowthPercent: growthPercent,
      streakRule,
      ringConfig: normalizeRingConfig(ringConfig),
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Goals, Rings & Streaks"
      subtitle="Set daily/weekly targets and personalize Activity Rings 2 & 3."
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <div>
          <label
            htmlFor={dailyId}
            className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Daily Minimum Score Target
          </label>
          <input
            id={dailyId}
            type="number"
            min={1}
            step={1}
            value={dailyMinTarget}
            onChange={(e) => setDailyMinTarget(e.target.value)}
            aria-describedby={error ? errorId : undefined}
            className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] tabular-nums"
          />
          <p className="text-[11px] text-[var(--text-muted)] mt-1">
            Used for the Today ring and streak completion check.
          </p>
        </div>

        <div>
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
            aria-describedby={error ? errorId : undefined}
            className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] tabular-nums"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label
              htmlFor={growthId}
              className="font-medium text-[var(--text-secondary)]"
            >
              Next Week Target Growth
            </label>
            <span className="font-semibold text-[var(--positive)] tabular-nums">
              +{growthPercent}%
            </span>
          </div>
          <input
            id={growthId}
            type="range"
            min={1}
            max={5}
            step={1}
            value={growthPercent}
            onChange={(e) => setGrowthPercent(Number(e.target.value))}
            className="w-full cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-[var(--text-muted)] mt-0.5 tabular-nums">
            <span>1%</span>
            <span>2%</span>
            <span>3%</span>
            <span>4%</span>
            <span>5%</span>
          </div>
        </div>

        <fieldset>
          <legend className="block text-xs font-medium text-[var(--text-secondary)] mb-2">
            What counts as a completed day?
          </legend>
          <div className="space-y-2">
            <label
              htmlFor={ruleMeetsId}
              className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] cursor-pointer hover:border-[var(--border-strong)]"
            >
              <input
                id={ruleMeetsId}
                type="radio"
                name="streakRule"
                checked={streakRule === 'meets_min'}
                onChange={() => setStreakRule('meets_min')}
                className="mt-0.5 accent-[#22c55e]"
              />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Meets daily minimum score
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Day counts only when CBE Score ≥ {Number(dailyMinTarget) || settings.dailyMinTarget} pts.
                </div>
              </div>
            </label>
            <label
              htmlFor={ruleAnyId}
              className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] cursor-pointer hover:border-[var(--border-strong)]"
            >
              <input
                id={ruleAnyId}
                type="radio"
                name="streakRule"
                checked={streakRule === 'any_entry'}
                onChange={() => setStreakRule('any_entry')}
                className="mt-0.5 accent-[#22c55e]"
              />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Any saved daily entry
                </div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Every night you honestly log counts toward your streak.
                </div>
              </div>
            </label>
          </div>
        </fieldset>

        {/* Customizable Activity Rings 2 & 3 */}
        <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Activity Rings (Rings 2 &amp; 3)
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Outer ring stays CBE Average. Customize your two focus rings below.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRingConfig(createDefaultRingConfig())}
              className="text-[11px] font-medium text-[var(--cat-study)] hover:underline cursor-pointer shrink-0"
            >
              Reset Rings
            </button>
          </div>

          {([0, 1] as const).map((idx) => {
            const ring = ringConfig[idx];
            const palette = RING_COLOR_PRESETS[ring.color];
            const labelId = `${baseId}-ring-${idx}-label`;
            const targetId = `${baseId}-ring-${idx}-target`;
            return (
              <div
                key={idx}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3.5 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-full shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${palette.from}, ${palette.to})`,
                    }}
                  />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Ring {idx + 2}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor={labelId}
                      className="block text-[11px] text-[var(--text-secondary)] mb-1"
                    >
                      Ring Name
                    </label>
                    <input
                      id={labelId}
                      type="text"
                      maxLength={28}
                      value={ring.label}
                      onChange={(e) => updateRing(idx, { label: e.target.value })}
                      className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={targetId}
                      className="block text-[11px] text-[var(--text-secondary)] mb-1"
                    >
                      Daily Target (opt.)
                    </label>
                    <input
                      id={targetId}
                      type="number"
                      min={1}
                      max={999}
                      placeholder="Auto"
                      value={ring.dailyTarget ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        if (!raw) {
                          updateRing(idx, { dailyTarget: undefined });
                          return;
                        }
                        const num = Number(raw);
                        if (Number.isFinite(num) && num >= 1) {
                          updateRing(idx, { dailyTarget: Math.round(num) });
                        }
                      }}
                      className="w-full h-9 px-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <div className="text-[11px] text-[var(--text-secondary)] mb-1.5">
                    Included Categories
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {RING_CATEGORIES.map((cat) => {
                      const active = ring.categories.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => toggleRingCategory(idx, cat)}
                          aria-pressed={active}
                          className={cn(
                            'px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer',
                            active
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border-[var(--border-strong)]'
                              : 'bg-transparent text-[var(--text-muted)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                          )}
                        >
                          {CATEGORY_LABELS[cat]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[var(--text-secondary)] mr-1">
                    Color
                  </span>
                  {RING_COLORS.map((colorKey) => {
                    const p = RING_COLOR_PRESETS[colorKey];
                    const selected = ring.color === colorKey;
                    return (
                      <button
                        key={colorKey}
                        type="button"
                        onClick={() => updateRing(idx, { color: colorKey })}
                        aria-label={`${p.label} ring color`}
                        aria-pressed={selected}
                        className={cn(
                          'w-6 h-6 rounded-full cursor-pointer transition-transform',
                          selected
                            ? 'ring-2 ring-white ring-offset-2 ring-offset-[var(--bg-input)] scale-110'
                            : 'opacity-75 hover:opacity-100'
                        )}
                        style={{
                          background: `linear-gradient(135deg, ${p.from}, ${p.to})`,
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {error && (
          <p
            id={errorId}
            role="alert"
            className="text-xs text-[var(--negative)] bg-[var(--negative-soft)] border border-[var(--negative-border)] rounded-lg px-3 py-2"
          >
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2.5 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="positive" onClick={handleSave}>
            Save Goals
          </Button>
        </div>
      </div>
    </Modal>
  );
}
