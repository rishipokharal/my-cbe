import { cn } from '../../lib/cn';

interface ScoreRingProps {
  score: number;
  target: number;
  hasEntry: boolean;
  label?: string;
  size?: number;
}

export function ScoreRing({
  score,
  target,
  hasEntry,
  label = "TODAY'S CBE",
  size = 216,
}: ScoreRingProps) {
  const strokeWidth = 12;
  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const safeTarget = Math.max(1, target);
  const ratio = hasEntry
    ? Math.max(0, Math.min(1, score / safeTarget))
    : 0;
  const isNegative = hasEntry && score < 0;
  const isGoalMet = hasEntry && score >= safeTarget;
  const dashOffset = isNegative
    ? circumference * 0.72
    : circumference * (1 - ratio);

  const strokeColor = !hasEntry
    ? 'rgba(161, 161, 170, 0.2)'
    : isNegative
      ? '#ef4444'
      : isGoalMet
        ? '#22c55e'
        : '#34d399';

  const glowColor = isNegative
    ? 'rgba(239, 68, 68, 0.24)'
    : isGoalMet
      ? 'rgba(34, 197, 94, 0.3)'
      : 'rgba(52, 211, 153, 0.14)';

  const displayScore = !hasEntry
    ? '—'
    : score > 0
      ? `+${score}`
      : String(score);

  const percentOfGoal = Math.max(0, Math.round((score / safeTarget) * 100));
  const ariaLabel = hasEntry
    ? `Today's CBE score: ${displayScore} of ${safeTarget} point goal (${percentOfGoal}%)`
    : `Today's CBE score: not logged yet. Daily target is ${safeTarget} points`;

  return (
    <div
      className="relative inline-flex items-center justify-center select-none"
      style={{ width: size, height: size }}
      role="img"
      aria-label={ariaLabel}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
        style={{
          filter: hasEntry ? `drop-shadow(0 0 18px ${glowColor})` : 'none',
        }}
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
            transition: 'stroke-dashoffset 650ms cubic-bezier(0.22, 1, 0.36, 1), stroke 300ms ease',
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6">
        <span className="text-[11px] font-semibold tracking-[0.14em] text-[var(--text-muted)] uppercase">
          {label}
        </span>
        <span
          className={cn(
            'text-5xl font-extrabold tracking-tight tabular-nums mt-1 leading-none transition-colors duration-300',
            !hasEntry
              ? 'text-[var(--text-muted)]'
              : isNegative
                ? 'text-[var(--negative)]'
                : score > 0
                  ? 'text-[var(--positive)]'
                  : 'text-[var(--text-primary)]'
          )}
        >
          {displayScore}
        </span>
        <span className="text-xs text-[var(--text-secondary)] mt-2 tabular-nums">
          {hasEntry
            ? `${Math.max(0, Math.round((score / safeTarget) * 100))}% of ${safeTarget} pt goal`
            : `Target: ${safeTarget} pts`}
        </span>
      </div>
    </div>
  );
}
