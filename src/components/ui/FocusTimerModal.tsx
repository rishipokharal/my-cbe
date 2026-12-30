import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCBE } from '../../context/CBEContext';
import { cn } from '../../lib/cn';
import { Button } from './Button';
import { Modal } from './Modal';

interface FocusTimerModalProps {
  open: boolean;
  onClose: () => void;
}

type PresetId = 'study' | 'short' | 'custom';

interface PresetConfig {
  id: PresetId;
  label: string;
  sublabel: string;
  minutes: number;
  activityId: string;
}

const PRESETS: PresetConfig[] = [
  {
    id: 'study',
    label: 'Study / Coding',
    sublabel: '30 min (+2 pts)',
    minutes: 30,
    activityId: 'pos-study-block',
  },
  {
    id: 'short',
    label: 'YouTube Short',
    sublabel: '15 min (+1 pt)',
    minutes: 15,
    activityId: 'pos-short-work',
  },
  {
    id: 'custom',
    label: 'Custom',
    sublabel: '1–90 min',
    minutes: 25,
    activityId: 'pos-study-block',
  },
];

function playCompletionChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [
      { freq: 523.25, start: 0, dur: 0.28 }, // C5
      { freq: 659.25, start: 0.14, dur: 0.3 }, // E5
      { freq: 783.99, start: 0.28, dur: 0.55 }, // G5
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.start);
      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(0.14, now + note.start + 0.03);
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        now + note.start + note.dur
      );
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.dur + 0.04);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1500);
  } catch {
    // Web Audio API unavailable or blocked — fail silently
  }
}

function formatMMSS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function FocusTimerModal({ open, onClose }: FocusTimerModalProps) {
  const { activeActivities, quickIncrementActivity, todayKey } = useCBE();
  const baseId = useId();
  const customMinId = `${baseId}-custom-min`;
  const customActId = `${baseId}-custom-act`;

  const positiveActivities = useMemo(
    () => activeActivities.filter((a) => a.type === 'positive'),
    [activeActivities]
  );

  const [preset, setPreset] = useState<PresetId>('study');
  const [customMinutes, setCustomMinutes] = useState(25);
  const [customActivityId, setCustomActivityId] = useState('pos-study-block');
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [running, setRunning] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(30 * 60);
  const [loggedCount, setLoggedCount] = useState(0);
  const [logging, setLogging] = useState(false);

  const endTimeRef = useRef<number | null>(null);

  const selectedDurationSeconds = useMemo(() => {
    if (preset === 'study') return 30 * 60;
    if (preset === 'short') return 15 * 60;
    const clamped = Math.min(90, Math.max(1, Math.round(customMinutes || 25)));
    return clamped * 60;
  }, [preset, customMinutes]);

  const targetActivity = useMemo(() => {
    const preferredId =
      preset === 'study'
        ? 'pos-study-block'
        : preset === 'short'
          ? 'pos-short-work'
          : customActivityId;
    return (
      positiveActivities.find((a) => a.id === preferredId) ??
      positiveActivities[0] ??
      null
    );
  }, [preset, customActivityId, positiveActivities]);

  // Reset feedback banner when re-opening (keep running timer alive if user closed mid-session? Better to stay predictable: keep state unless user resets)
  useEffect(() => {
    if (open) {
      setLoggedCount(0);
    }
  }, [open]);

  // Accurate timestamp-based tick
  useEffect(() => {
    if (!running) return;
    if (endTimeRef.current === null) {
      endTimeRef.current = Date.now() + remainingSeconds * 1000;
    }

    const tick = () => {
      if (endTimeRef.current === null) return;
      const left = (endTimeRef.current - Date.now()) / 1000;
      if (left <= 0) {
        endTimeRef.current = null;
        setRemainingSeconds(0);
        setRunning(false);
        setCompleted(true);
        if (soundEnabled) {
          playCompletionChime();
        }
      } else {
        setRemainingSeconds(left);
      }
    };

    const id = window.setInterval(tick, 200);
    tick();
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, soundEnabled]);

  const selectPreset = useCallback((next: PresetId) => {
    setPreset(next);
    setRunning(false);
    setCompleted(false);
    setLoggedCount(0);
    endTimeRef.current = null;
    if (next === 'study') setRemainingSeconds(30 * 60);
    else if (next === 'short') setRemainingSeconds(15 * 60);
    else setRemainingSeconds(Math.min(90, Math.max(1, customMinutes)) * 60);
  }, [customMinutes]);

  const handleCustomMinutesChange = (val: string) => {
    const parsed = Number(val);
    if (!Number.isFinite(parsed)) {
      setCustomMinutes(1);
      return;
    }
    const clamped = Math.min(90, Math.max(1, Math.round(parsed)));
    setCustomMinutes(clamped);
    if (preset === 'custom' && !running) {
      setRemainingSeconds(clamped * 60);
      setCompleted(false);
      endTimeRef.current = null;
    }
  };

  const handleStartPause = () => {
    if (running) {
      endTimeRef.current = null;
      setRunning(false);
    } else {
      const startFrom =
        completed || remainingSeconds <= 0
          ? selectedDurationSeconds
          : remainingSeconds;
      if (completed || remainingSeconds <= 0) {
        setRemainingSeconds(selectedDurationSeconds);
        setCompleted(false);
        setLoggedCount(0);
      }
      endTimeRef.current = Date.now() + startFrom * 1000;
      setRunning(true);
    }
  };

  const handleReset = () => {
    setRunning(false);
    setCompleted(false);
    endTimeRef.current = null;
    setRemainingSeconds(selectedDurationSeconds);
    setLoggedCount(0);
  };

  const handleLogBlock = async () => {
    if (!targetActivity || logging) return;
    setLogging(true);
    try {
      await quickIncrementActivity(targetActivity.id, 1, todayKey);
      setLoggedCount((c) => c + 1);
    } finally {
      setLogging(false);
    }
  };

  // Ring geometry
  const size = 204;
  const strokeWidth = 10;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress =
    selectedDurationSeconds > 0
      ? Math.max(0, Math.min(1, 1 - remainingSeconds / selectedDurationSeconds))
      : 0;
  const dashOffset = circumference * (1 - progress);
  const strokeColor = completed
    ? 'var(--positive)'
    : running
      ? '#34d399'
      : 'var(--text-muted)';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Focus Timer"
      subtitle="Run a timed block and log it to today's CBE score in one click."
      maxWidth="max-w-md"
    >
      <div className="space-y-5">
        {/* Preset Selector */}
        <div
          className="grid grid-cols-3 gap-2"
          role="radiogroup"
          aria-label="Focus timer preset"
        >
          {PRESETS.map((p) => {
            const active = preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => selectPreset(p.id)}
                className={cn(
                  'p-2.5 rounded-xl border text-left transition-all cursor-pointer min-h-[58px]',
                  active
                    ? 'bg-[var(--positive-soft)] border-[var(--positive-border)] text-[var(--text-primary)]'
                    : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                )}
              >
                <div className="text-xs font-semibold truncate">{p.label}</div>
                <div className="text-[11px] text-[var(--text-muted)] mt-0.5 tabular-nums">
                  {p.sublabel}
                </div>
              </button>
            );
          })}
        </div>

        {/* Custom Options */}
        {preset === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)]">
            <div>
              <label
                htmlFor={customMinId}
                className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
              >
                Minutes (1–90)
              </label>
              <input
                id={customMinId}
                type="number"
                min={1}
                max={90}
                value={customMinutes}
                onChange={(e) => handleCustomMinutesChange(e.target.value)}
                disabled={running}
                className="w-full h-10 px-3 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] tabular-nums disabled:opacity-50"
              />
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor={customActId}
                className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1"
              >
                Activity to log
              </label>
              <select
                id={customActId}
                value={targetActivity?.id ?? ''}
                onChange={(e) => setCustomActivityId(e.target.value)}
                className="w-full h-10 px-2.5 rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)]"
              >
                {positiveActivities.map((act) => (
                  <option key={act.id} value={act.id}>
                    {act.name} (+{act.points})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Timer Ring */}
        <div className="flex flex-col items-center py-1">
          <div
            className="relative inline-flex items-center justify-center"
            style={{ width: size, height: size }}
            role="timer"
            aria-live="off"
            aria-label={`${formatMMSS(remainingSeconds)} remaining`}
          >
            <svg
              width={size}
              height={size}
              viewBox={`0 0 ${size} ${size}`}
              className="-rotate-90"
              aria-hidden="true"
            >
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke="var(--border-subtle)"
                strokeWidth={strokeWidth}
              />
              <circle
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={strokeColor}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                style={{
                  transition: running
                    ? 'stroke-dashoffset 220ms linear, stroke 300ms ease'
                    : 'stroke-dashoffset 350ms ease, stroke 300ms ease',
                }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                {completed ? 'Complete' : running ? 'Focusing' : 'Ready'}
              </span>
              <span className="text-4xl font-extrabold tracking-tight tabular-nums text-[var(--text-primary)] mt-1">
                {formatMMSS(remainingSeconds)}
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] mt-1.5 line-clamp-1 max-w-[145px]">
                {targetActivity
                  ? `+${targetActivity.points} pt${targetActivity.points === 1 ? '' : 's'} on log`
                  : 'No activity'}
              </span>
            </div>
          </div>

          {/* Primary Controls */}
          <div className="flex items-center gap-2.5 mt-4">
            <Button
              variant={running ? 'secondary' : 'positive'}
              size="lg"
              onClick={handleStartPause}
              className="min-w-[132px]"
            >
              {running ? (
                <>
                  <Pause className="w-4 h-4" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  {completed ? 'Start Again' : 'Start'}
                </>
              )}
            </Button>
            <Button
              variant="secondary"
              size="icon"
              onClick={handleReset}
              aria-label="Reset timer"
              title="Reset timer"
            >
              <RotateCcw className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSoundEnabled((s) => !s)}
              aria-label={soundEnabled ? 'Mute completion chime' : 'Enable completion chime'}
              title={soundEnabled ? 'Sound chime on' : 'Sound chime muted'}
            >
              {soundEnabled ? (
                <Volume2 className="w-4 h-4 text-[var(--positive)]" />
              ) : (
                <VolumeX className="w-4 h-4 text-[var(--text-muted)]" />
              )}
            </Button>
          </div>
        </div>

        {/* One-Click Log Action */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-[var(--text-secondary)] truncate">
              {targetActivity?.name ?? 'Select a positive activity'}
            </span>
            {targetActivity && (
              <span className="font-semibold text-[var(--positive)] tabular-nums shrink-0">
                +{targetActivity.points} pts
              </span>
            )}
          </div>

          <Button
            variant={completed ? 'positive' : 'primary'}
            size="md"
            disabled={!targetActivity || logging}
            onClick={handleLogBlock}
            className="w-full"
          >
            <CheckCircle2 className="w-4 h-4" />
            {logging
              ? 'Logging...'
              : loggedCount > 0
                ? `Log Another Block (${loggedCount} logged)`
                : 'Log Completed Block'}
          </Button>

          {loggedCount > 0 && targetActivity && (
            <p
              role="status"
              className="text-[11px] text-[var(--positive)] text-center font-medium tabular-nums"
            >
              Added +{targetActivity.points * loggedCount} pts to {todayKey}!
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
}
