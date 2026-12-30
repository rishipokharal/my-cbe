import { useId } from 'react';
import { cn } from '../../lib/cn';

export interface RingMetric {
  id: string;
  label: string;
  value: number;
  target: number;
  displayValue: string;
  unit?: string;
  colorFrom: string;
  colorTo: string;
  trackColor: string;
  isNegative?: boolean;
}

interface ActivityRingsProps {
  rings: [RingMetric, RingMetric, RingMetric];
  size?: number;
  className?: string;
}

/**
 * Apple Fitness-inspired 3 concentric glowing vitality rings
 * rendered on a pure-black recessed OLED well with rounded endcaps
 * and subtle overlap depth shadow.
 */
export function ActivityRings({
  rings,
  size = 212,
  className,
}: ActivityRingsProps) {
  const uid = useId().replace(/:/g, '');
  const strokeWidth = Math.round(size * 0.095);
  const gap = Math.round(size * 0.02);
  const center = size / 2;

  const radii = [
    center - strokeWidth / 2 - 4,
    center - strokeWidth / 2 - 4 - (strokeWidth + gap),
    center - strokeWidth / 2 - 4 - 2 * (strokeWidth + gap),
  ];

  const ariaSummary = rings
    .map((r) => `${r.label}: ${r.displayValue} of ${r.target}${r.unit ? ` ${r.unit}` : ''}`)
    .join(', ');

  return (
    <div
      role="img"
      aria-label={`Daily activity rings. ${ariaSummary}`}
      className={cn(
        'rings-well relative inline-flex items-center justify-center shrink-0 select-none p-1.5',
        className
      )}
      style={{ width: size + 12, height: size + 12 }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90 overflow-visible"
      >
        <defs>
          {rings.map((ring) => (
            <linearGradient
              key={ring.id}
              id={`ring-grad-${uid}-${ring.id}`}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor={ring.colorFrom} />
              <stop offset="100%" stopColor={ring.colorTo} />
            </linearGradient>
          ))}
          <filter
            id={`ring-glow-${uid}`}
            x="-20%"
            y="-20%"
            width="140%"
            height="140%"
          >
            <feGaussianBlur stdDeviation="2.6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {rings.map((ring, idx) => {
          const r = radii[idx];
          const circumference = 2 * Math.PI * r;
          const safeTarget = Math.max(1, ring.target);
          const rawRatio = ring.isNegative
            ? Math.min(0.85, Math.max(0.18, Math.abs(ring.value) / safeTarget))
            : Math.max(0, Math.min(1, ring.value / safeTarget));
          const hasProgress = ring.isNegative ? ring.value < 0 : ring.value > 0;
          const dashOffset = circumference * (1 - rawRatio);

          return (
            <g key={ring.id}>
              {/* Translucent dark track */}
              <circle
                cx={center}
                cy={center}
                r={r}
                fill="none"
                stroke={ring.trackColor}
                strokeWidth={strokeWidth}
              />
              {/* Active glowing arc */}
              {hasProgress && (
                <circle
                  cx={center}
                  cy={center}
                  r={r}
                  fill="none"
                  stroke={`url(#ring-grad-${uid}-${ring.id})`}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  filter={rawRatio >= 0.85 || ring.isNegative ? `url(#ring-glow-${uid})` : undefined}
                  style={{
                    transition:
                      'stroke-dashoffset 700ms cubic-bezier(0.22, 1, 0.36, 1), stroke 260ms ease',
                  }}
                />
              )}
              {/* Bright start cap indicator for crisp Apple Fitness polish */}
              {hasProgress && (
                <circle
                  cx={center + r}
                  cy={center}
                  r={strokeWidth / 2 - 1}
                  fill={ring.colorFrom}
                  opacity={rawRatio > 0.04 ? 0.92 : 0}
                  style={{ transition: 'opacity 300ms ease' }}
                />
              )}
            </g>
          );
        })}
      </svg>

      {/* Subtle central score badge inside inner ring */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[10px] font-bold tracking-[0.14em] text-zinc-400 uppercase leading-none">
          CBE
        </span>
        <span
          className={cn(
            'text-xl font-extrabold tracking-tight tabular-nums leading-tight mt-0.5',
            rings[0].isNegative
              ? 'text-[#ff6961]'
              : rings[0].value > 0
                ? 'text-[#92e82a]'
                : 'text-white'
          )}
        >
          {rings[0].displayValue}
        </span>
      </div>
    </div>
  );
}
