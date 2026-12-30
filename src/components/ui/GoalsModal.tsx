import { useEffect, useId, useState } from 'react';
import { useCBE } from '../../context/CBEContext';
import type { StreakRule } from '../../types/cbe';
import { Button } from './Button';
import { Modal } from './Modal';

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
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setDailyMinTarget(String(settings.dailyMinTarget));
      setWeeklyTarget(String(settings.weeklyTarget));
      setGrowthPercent(settings.nextWeekGrowthPercent);
      setStreakRule(settings.streakRule);
      setError('');
    }
  }, [open, settings]);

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
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Goals & Streak Rules"
      subtitle="Define what counts as a completed day and set weekly targets."
      maxWidth="max-w-md"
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
