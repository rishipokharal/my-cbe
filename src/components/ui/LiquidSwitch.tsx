import { cn } from '../../lib/cn';

interface LiquidSwitchProps {
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
  onLabel?: string;
  offLabel?: string;
  disabled?: boolean;
  className?: string;
}

export function GooFilterDefs() {
  return (
    <svg
      width="0"
      height="0"
      style={{ position: 'absolute', pointerEvents: 'none' }}
      aria-hidden="true"
    >
      <defs>
        <filter id="goo-switch">
          <feGaussianBlur in="SourceGraphic" stdDeviation="3.6" result="blur" />
          <feColorMatrix
            in="blur"
            mode="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 19 -8"
            result="goo"
          />
          <feComposite in="SourceGraphic" in2="goo" operator="atop" />
        </filter>
      </defs>
    </svg>
  );
}

export function LiquidSwitch({
  checked,
  onChange,
  ariaLabel,
  onLabel,
  offLabel,
  disabled,
  className,
}: LiquidSwitchProps) {
  const showState = Boolean(onLabel || offLabel);
  return (
    <div className={cn('inline-flex items-center gap-2 shrink-0', className)}>
      {showState && (
        <span
          className={cn(
            'text-[11px] font-bold min-w-[2.15rem] text-right transition-colors',
            checked ? 'text-[var(--positive)]' : 'text-[var(--text-muted)]'
          )}
        >
          {checked ? (onLabel ?? 'On') : (offLabel ?? 'Off')}
        </span>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={onChange}
        className="liquid-switch-btn"
      >
        <span className="goo-track" aria-hidden="true">
          <span className="goo-blob goo-trail" />
          <span className="goo-blob goo-lead" />
        </span>
      </button>
    </div>
  );
}
