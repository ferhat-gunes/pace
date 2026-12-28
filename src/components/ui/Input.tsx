import * as Popover from '@radix-ui/react-popover';
import { Minus, Plus } from 'lucide-react';
import {
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
  forwardRef,
  useId,
  useState,
} from 'react';
import { Button, IconButton } from './Button';

interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(
  ({ label, error, hint, id, className = '', ...rest }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const errorId = `${inputId}-error`;
    const hintId = `${inputId}-hint`;

    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={inputId} className="type-label font-semibold text-[var(--text-primary)]">
          {label}
        </label>
        <input
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? errorId : hint ? hintId : undefined}
          className={`h-[var(--control-h)] w-full rounded-none border bg-[var(--surface-subtle)] px-3.5 type-body text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors disabled:cursor-not-allowed disabled:bg-[var(--bg-surface)] disabled:text-[var(--text-secondary)] disabled:border-[var(--border-control)] ${
            error
              ? 'border-[var(--status-danger)]'
              : 'border-[var(--border-control)] focus:border-[var(--accent-primary)]'
          } ${className}`}
          {...rest}
        />
        {hint && !error && (
          <p id={hintId} className="type-caption text-[var(--text-muted)]">
            {hint}
          </p>
        )}
        {error && (
          <p
            id={errorId}
            role="alert"
            className="type-caption font-medium text-[var(--status-danger)]"
          >
            {error}
          </p>
        )}
      </div>
    );
  },
);
TextInput.displayName = 'TextInput';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, id, className = '', ...rest }, ref) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const errorId = `${inputId}-error`;

    return (
      <div className="flex flex-col gap-1.5">
        <label htmlFor={inputId} className="type-label font-semibold text-[var(--text-primary)]">
          {label}
        </label>
        <textarea
          ref={ref}
          id={inputId}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? errorId : undefined}
          className={`min-h-[92px] w-full rounded-[var(--radius-md)] border bg-[var(--surface-subtle)] p-3.5 type-body text-[var(--text-primary)] placeholder:text-[var(--text-muted)] transition-colors disabled:cursor-not-allowed disabled:bg-[var(--bg-surface)] disabled:text-[var(--text-secondary)] disabled:border-[var(--border-control)] ${
            error
              ? 'border-[var(--status-danger)]'
              : 'border-[var(--border-control)] focus:border-[var(--accent-primary)]'
          } ${className}`}
          {...rest}
        />
        {error && (
          <p
            id={errorId}
            role="alert"
            className="type-caption font-medium text-[var(--status-danger)]"
          >
            {error}
          </p>
        )}
      </div>
    );
  },
);
Textarea.displayName = 'Textarea';

interface NumericStepperProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  quickSteps?: readonly number[];
  unit?: string;
  label: string;
  onChange: (next: number) => void;
}

export function NumericStepper({
  value,
  min = 0,
  max = 1_000_000,
  step = 1,
  quickSteps,
  unit,
  label,
  onChange,
}: NumericStepperProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const [bumpKey, setBumpKey] = useState(0);

  const presets =
    quickSteps ?? (step >= 100 ? [100, 250, 500] : step >= 5 ? [5, 15, 30] : [1, 2, 5]);

  const emitChange = (next: number) => {
    setBumpKey((k) => k + 1);
    onChange(next);
  };

  const commitDraft = () => {
    const normalized = draft.replace(',', '.').trim();
    if (normalized === '') {
      setOpen(false);
      return;
    }
    const parsed = Number(normalized);
    if (Number.isFinite(parsed)) {
      emitChange(Math.max(min, Math.min(max, Number(parsed.toFixed(2)))));
    }
    setOpen(false);
  };

  return (
    <div className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-control)] bg-[var(--surface-subtle)] p-0.5">
      <IconButton
        label={`${label} azalt`}
        variant="ghost"
        disabled={value <= min}
        onClick={() => emitChange(Math.max(min, Number((value - step).toFixed(2))))}
        className="h-[var(--control-h)] w-[var(--control-h)]"
      >
        <Minus className="h-4 w-4" aria-hidden="true" />
      </IconButton>

      <Popover.Root
        open={open}
        onOpenChange={(nextOpen) => {
          if (nextOpen) setDraft(String(value));
          setOpen(nextOpen);
        }}
      >
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label={`${label} değerini düzenle (${value}${unit ? ` ${unit}` : ''})`}
            className="min-w-[46px] rounded-[var(--radius-sm)] px-1.5 py-1 text-center font-mono-num type-body font-semibold text-[var(--text-primary)] hover:bg-[var(--surface-card)] cursor-pointer transition-colors"
          >
            <span key={bumpKey} className={bumpKey > 0 ? 'stepper-bump' : undefined}>
              {value}
            </span>
            {unit ? (
              <span className="ml-0.5 type-caption font-normal text-[var(--text-secondary)]">
                {unit}
              </span>
            ) : null}
          </button>
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Content
            sideOffset={8}
            align="end"
            style={{ transformOrigin: 'var(--radix-popover-content-transform-origin)' }}
            className="popover-content z-50 w-[230px] rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-3 shadow-[var(--shadow-float)] outline-none"
          >
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap gap-1.5">
                {presets.map((inc) => (
                  <button
                    key={inc}
                    type="button"
                    onClick={() => {
                      emitChange(Math.min(max, Number((value + inc).toFixed(2))));
                      setOpen(false);
                    }}
                    className="pressable min-h-[var(--control-h)] rounded-[var(--radius-pill)] bg-[var(--accent-primary)] px-2.5 py-1 font-mono-num type-caption font-semibold text-[var(--on-accent-primary)] cursor-pointer"
                  >
                    +{inc}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={`${label} doğrudan değer`}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitDraft();
                    }
                  }}
                  className="h-9 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 font-mono-num type-body text-[var(--text-primary)]"
                />
                <Button size="sm" onClick={commitDraft}>
                  Tamam
                </Button>
              </div>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      <IconButton
        label={`${label} artır`}
        variant="ghost"
        disabled={value >= max}
        onClick={() => emitChange(Math.min(max, Number((value + step).toFixed(2))))}
        className="h-[var(--control-h)] w-[var(--control-h)]"
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
      </IconButton>
    </div>
  );
}
