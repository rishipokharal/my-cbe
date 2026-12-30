import { useMemo, useState } from 'react';
import {
  PencilLine,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useCBE } from '../context/CBEContext';
import type {
  Activity,
  ActivityCategory,
  ActivityType,
  MetricTag,
} from '../types/cbe';
import {
  CATEGORY_LABELS,
  METRIC_TAG_LABELS,
  formatBrandName,
} from '../lib/defaults';
import { cn } from '../lib/cn';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Modal } from '../components/ui/Modal';

interface FormState {
  name: string;
  type: ActivityType;
  points: string;
  category: ActivityCategory;
  unitLabel: string;
  dailyGoal: string;
  metricTag: MetricTag;
}

const EMPTY_FORM: FormState = {
  name: '',
  type: 'positive',
  points: '1',
  category: 'custom',
  unitLabel: 'time',
  dailyGoal: '',
  metricTag: 'none',
};

export function ActivitiesPage({
  onOpenPersonalize,
}: {
  onOpenPersonalize?: () => void;
} = {}) {
  const {
    activities,
    addActivity,
    updateActivity,
    deleteActivity,
    settings,
    resetDefaultActivities,
  } = useCBE();
  const brandName = formatBrandName(settings.userName);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');
  const [pendingDelete, setPendingDelete] = useState<Activity | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const positiveActivities = useMemo(
    () =>
      activities
        .filter((a) => a.type === 'positive')
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [activities]
  );

  const negativeActivities = useMemo(
    () =>
      activities
        .filter((a) => a.type === 'negative')
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [activities]
  );

  const openCreate = (type: ActivityType = 'positive') => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      type,
      category: type === 'negative' ? 'distraction' : 'study',
    });
    setError('');
    setModalOpen(true);
  };

  const openEdit = (act: Activity) => {
    setEditing(act);
    setForm({
      name: act.name,
      type: act.type,
      points: String(Math.abs(act.points)),
      category: act.category,
      unitLabel: act.unitLabel,
      dailyGoal: act.dailyGoal ? String(act.dailyGoal) : '',
      metricTag: act.metricTag ?? 'none',
    });
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = form.name.trim();
    if (!trimmed) {
      setError('Activity name is required.');
      return;
    }
    const pts = Math.abs(Number(form.points));
    if (!Number.isInteger(pts) || pts < 1 || pts > 100) {
      setError('Point value must be a whole number between 1 and 100.');
      return;
    }
    const goalNum = form.dailyGoal.trim() ? Number(form.dailyGoal) : undefined;
    if (
      goalNum !== undefined &&
      (!Number.isInteger(goalNum) || goalNum < 1 || goalNum > 999)
    ) {
      setError('Daily goal must be a positive whole number or left blank.');
      return;
    }

    const signedPoints = form.type === 'negative' ? -pts : pts;

    if (editing) {
      await updateActivity(editing.id, {
        name: trimmed,
        type: form.type,
        points: signedPoints,
        category: form.category,
        unitLabel: form.unitLabel.trim() || 'time',
        dailyGoal: form.type === 'positive' ? goalNum : undefined,
        metricTag: form.metricTag,
      });
    } else {
      await addActivity({
        name: trimmed,
        type: form.type,
        points: signedPoints,
        category: form.category,
        unitLabel: form.unitLabel.trim() || 'time',
        dailyGoal: form.type === 'positive' ? goalNum : undefined,
        metricTag: form.metricTag,
      });
    }

    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="surface-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">CBE Point System</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
            Customize activities, point values, and daily goals. Past saved days keep their original point snapshots so historical scores never shift unexpectedly.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenPersonalize && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenPersonalize}
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--cat-study)]" />
              Presets
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setConfirmReset(true)}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restore Defaults
          </Button>
          <Button
            variant="positive"
            size="sm"
            onClick={() => openCreate('positive')}
          >
            <Plus className="w-3.5 h-3.5" />
            New Activity
          </Button>
        </div>
      </div>

      {/* Positive Activities */}
      <section className="surface-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[var(--positive-soft)] text-[var(--positive)] flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Positive Activities</h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                {positiveActivities.length} configured
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openCreate('positive')}
          >
            <Plus className="w-3.5 h-3.5" />
            Add Positive
          </Button>
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
          {positiveActivities.map((act) => (
            <ActivityRow
              key={act.id}
              activity={act}
              onEdit={() => openEdit(act)}
              onDelete={() => setPendingDelete(act)}
            />
          ))}
        </div>
      </section>

      {/* Negative Activities */}
      <section className="surface-card overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-[var(--negative-soft)] text-[var(--negative)] flex items-center justify-center">
              <TrendingDown className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Negative Activities</h3>
              <p className="text-[11px] text-[var(--text-muted)]">
                {negativeActivities.length} configured
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => openCreate('negative')}
          >
            <Plus className="w-3.5 h-3.5" />
            Add Negative
          </Button>
        </div>

        <div className="divide-y divide-[var(--border-subtle)]">
          {negativeActivities.map((act) => (
            <ActivityRow
              key={act.id}
              activity={act}
              onEdit={() => openEdit(act)}
              onDelete={() => setPendingDelete(act)}
            />
          ))}
        </div>
      </section>

      {/* Create / Edit Activity Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Activity' : 'Create Activity'}
        subtitle="Configure point value, unit label, and optional daily target."
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Type Switch */}
          <div>
            <span
              id="activity-type-label"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Type
            </span>
            <div
              role="radiogroup"
              aria-labelledby="activity-type-label"
              className="grid grid-cols-2 gap-2"
            >
              <button
                type="button"
                role="radio"
                aria-checked={form.type === 'positive'}
                onClick={() => setForm((f) => ({ ...f, type: 'positive' }))}
                className={cn(
                  'h-10 rounded-xl border text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5',
                  form.type === 'positive'
                    ? 'bg-[var(--positive-soft)] border-[var(--positive-border)] text-[var(--positive)]'
                    : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                )}
              >
                <TrendingUp className="w-4 h-4" />
                Positive (+)
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={form.type === 'negative'}
                onClick={() => setForm((f) => ({ ...f, type: 'negative' }))}
                className={cn(
                  'h-10 rounded-xl border text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-1.5',
                  form.type === 'negative'
                    ? 'bg-[var(--negative-soft)] border-[var(--negative-border)] text-[var(--negative)]'
                    : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)]'
                )}
              >
                <TrendingDown className="w-4 h-4" />
                Negative (-)
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor="activity-name"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Activity Name
            </label>
            <input
              id="activity-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="e.g., 45-minute deep reading session"
              className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="activity-points"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Points ({form.type === 'negative' ? 'subtracted' : 'awarded'})
              </label>
              <div className="relative flex items-center">
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute left-3 text-sm font-bold',
                    form.type === 'negative'
                      ? 'text-[var(--negative)]'
                      : 'text-[var(--positive)]'
                  )}
                >
                  {form.type === 'negative' ? '-' : '+'}
                </span>
                <input
                  id="activity-points"
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  required
                  value={form.points}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, points: e.target.value }))
                  }
                  className="w-full h-10 pl-7 pr-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] tabular-nums"
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="activity-unit"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Unit Label
              </label>
              <input
                id="activity-unit"
                type="text"
                value={form.unitLabel}
                onChange={(e) =>
                  setForm((f) => ({ ...f, unitLabel: e.target.value }))
                }
                placeholder="block, problem, day..."
                className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="activity-category"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Category
              </label>
              <select
                id="activity-category"
                value={form.category}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    category: e.target.value as ActivityCategory,
                  }))
                }
                className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
              >
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="activity-metric-tag"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Weekly Report Counter
              </label>
              <select
                id="activity-metric-tag"
                value={form.metricTag}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    metricTag: e.target.value as MetricTag,
                  }))
                }
                className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
              >
                {Object.entries(METRIC_TAG_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {form.type === 'positive' && (
            <div>
              <label
                htmlFor="activity-daily-goal"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Daily Activity Goal (optional)
              </label>
              <input
                id="activity-daily-goal"
                type="number"
                min={1}
                max={999}
                step={1}
                value={form.dailyGoal}
                onChange={(e) =>
                  setForm((f) => ({ ...f, dailyGoal: e.target.value }))
                }
                placeholder="e.g., 4 blocks per day"
                className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] tabular-nums"
              />
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="text-xs text-[var(--negative)] bg-[var(--negative-soft)] border border-[var(--negative-border)] rounded-lg px-3 py-2"
            >
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="positive">
              {editing ? 'Save Changes' : 'Add Activity'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) void deleteActivity(pendingDelete.id);
        }}
        title="Delete Activity?"
        description={
          pendingDelete
            ? `Delete "${pendingDelete.name}" from your active tracker? Past saved entries that already logged this activity keep their historical snapshots.`
            : ''
        }
        confirmLabel="Delete Activity"
        variant="danger"
      />

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => void resetDefaultActivities()}
        title="Restore Default CBE Activities?"
        description={`Restores all 14 original ${brandName} activities and their default point values. Any custom activities you added will be kept.`}
        confirmLabel="Restore Defaults"
        variant="primary"
      />
    </div>
  );
}

function ActivityRow({
  activity,
  onEdit,
  onDelete,
}: {
  activity: Activity;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const isPositive = activity.type === 'positive';
  return (
    <div className="px-4 sm:px-5 py-3 flex items-start sm:items-center justify-between gap-2.5 sm:gap-3 hover:bg-[var(--bg-elevated)]/40 transition-colors">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="text-[13px] sm:text-sm font-medium text-[var(--text-primary)] leading-snug">
            {activity.name}
          </span>
          <Badge
            variant={isPositive ? 'positive' : 'negative'}
            className="sm:hidden"
          >
            {activity.points > 0 ? `+${activity.points}` : activity.points} pts
          </Badge>
          {activity.isDefault && (
            <Badge variant="neutral" className="hidden sm:inline-flex">
              Default
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-muted)] mt-0.5 sm:mt-1">
          <span>{CATEGORY_LABELS[activity.category] ?? 'Custom'}</span>
          <span aria-hidden="true">•</span>
          <span>Unit: {activity.unitLabel}</span>
          {activity.dailyGoal && isPositive && (
            <>
              <span aria-hidden="true">•</span>
              <span className="tabular-nums">
                Goal: {activity.dailyGoal}/day
              </span>
            </>
          )}
          {activity.isDefault && (
            <span className="sm:hidden">• Default</span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
        <Badge
          variant={isPositive ? 'positive' : 'negative'}
          className="hidden sm:inline-flex mr-1"
        >
          {activity.points > 0 ? `+${activity.points}` : activity.points} pts
        </Badge>
        <Button
          variant="secondary"
          size="icon"
          onClick={onEdit}
          aria-label={`Edit ${activity.name}`}
          className="sm:w-auto sm:px-2.5 sm:h-8 sm:gap-1.5"
        >
          <PencilLine className="w-3.5 h-3.5" />
          <span className="hidden sm:inline text-xs">Edit</span>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={onDelete}
          aria-label={`Delete ${activity.name}`}
        >
          <Trash2 className="w-4 h-4 text-[var(--negative)]" />
        </Button>
      </div>
    </div>
  );
}
