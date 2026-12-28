import { type KeyboardEvent, useRef } from 'react';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  roleMode?: 'radiogroup' | 'tablist';
  fullWidth?: boolean;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  ariaLabelledBy,
  roleMode = 'radiogroup',
  fullWidth = false,
}: SegmentedControlProps<T>) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const keys =
      roleMode === 'radiogroup'
        ? ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']
        : ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!keys.includes(e.key)) return;
    e.preventDefault();
    const idx = options.findIndex((o) => o.value === value);
    const base = idx === -1 ? 0 : idx;
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    const nextIdx =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? options.length - 1
          : (base + delta + options.length) % options.length;
    const next = options[nextIdx];
    if (next) {
      onChange(next.value);
      buttonRefs.current[nextIdx]?.focus();
    }
  };

  const isRadio = roleMode === 'radiogroup';

  return (
    <div
      role={isRadio ? 'radiogroup' : 'tablist'}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      onKeyDown={handleKeyDown}
      className={`rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-1 ${
        fullWidth ? 'block w-full' : 'inline-block'
      }`}
    >
      <div
        className="relative grid"
        style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 rounded-none border border-[var(--accent-primary)] bg-[var(--accent-primary)]"
          style={{
            width: `${100 / options.length}%`,
            transform: `translateX(${activeIndex * 100}%)`,
            transition: 'transform 200ms var(--ease-out)',
          }}
        />
        {options.map((opt, idx) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              ref={(el) => {
                buttonRefs.current[idx] = el;
              }}
              type="button"
              role={isRadio ? 'radio' : 'tab'}
              aria-checked={isRadio ? active : undefined}
              aria-selected={!isRadio ? active : undefined}
              tabIndex={idx === activeIndex ? 0 : -1}
              onClick={() => onChange(opt.value)}
              className={`type-label relative z-10 inline-flex min-h-[var(--control-h)] items-center justify-center truncate rounded-none px-1.5 font-semibold cursor-pointer transition-colors duration-150 sm:px-2.5 ${
                active
                  ? 'text-[var(--on-accent-primary)] underline decoration-2 underline-offset-2'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

interface FilterChipProps {
  label: string;
  selected: boolean;
  onClick: () => void;
}

export function FilterChip({ label, selected, onClick }: FilterChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={`type-label pressable inline-flex min-h-[var(--control-h)] shrink-0 items-center rounded-[var(--radius-pill)] border px-3.5 font-semibold cursor-pointer ${
        selected
          ? 'border-[var(--cta-border)] bg-[var(--cta-fill)] text-[var(--cta-text)] underline decoration-2 underline-offset-2'
          : 'border-[var(--border-control)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:border-[var(--brand-text)] hover:bg-[var(--brand-subtle)]'
      }`}
    >
      {label}
    </button>
  );
}
