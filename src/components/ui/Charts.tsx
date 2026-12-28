import type { HeatmapDay, TrendPoint } from '@shared/domain';
import { formatShortDateTr } from '@shared/domain';
import { AlertTriangle } from 'lucide-react';
import { useId, useState } from 'react';
import { AnimatedNumber } from './AnimatedNumber';

interface ProgressRingProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

export function ProgressRing({
  percent,
  size = 88,
  strokeWidth = 2,
  label = 'Tamamlanma oranı',
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, percent));

  return (
    <div
      role="progressbar"
      tabIndex={0}
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuetext={`%${clamped}`}
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden border border-[var(--border-control)] bg-[var(--progress-empty)] ${
        clamped === 100 ? 'ring-celebrate' : ''
      }`}
      style={{ width: size, height: size, borderWidth: strokeWidth }}
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 bg-[var(--progress-fill)]"
        style={{
          height: `${clamped}%`,
          transition: 'height 200ms var(--ease-out)',
        }}
      />
      <AnimatedNumber
        value={clamped}
        prefix="%"
        className="type-section relative z-10 bg-[var(--bg-surface)] px-1 font-semibold text-[var(--text-primary)]"
      />
    </div>
  );
}

interface TrendAreaChartProps {
  points: readonly TrendPoint[];
}

export function TrendAreaChart({ points }: TrendAreaChartProps) {
  const fillId = useId();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className="flex h-[140px] items-center justify-center type-body text-[var(--text-muted)]">
        Grafik için henüz yeterli veri yok.
      </div>
    );
  }

  const width = 320;
  const height = 120;
  const padX = 8;
  const padY = 12;

  const coords = points.map((p, i) => {
    const x =
      points.length === 1 ? width / 2 : padX + (i / (points.length - 1)) * (width - padX * 2);
    const y = padY + (1 - p.percent / 100) * (height - padY * 2);
    return { x, y, point: p };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const first = coords[0];
  const last = coords[coords.length - 1];
  const areaPath =
    first && last
      ? `${linePath} L ${last.x.toFixed(1)} ${height - padY} L ${first.x.toFixed(1)} ${height - padY} Z`
      : '';

  const safeIndex =
    activeIndex !== null && activeIndex >= 0 && activeIndex < coords.length ? activeIndex : null;
  const active = safeIndex !== null ? coords[safeIndex] : last;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between type-caption">
        <span className="text-[var(--text-secondary)]">{active ? active.point.label : ''}</span>
        {active && (
          <span className="font-mono-num font-semibold text-[var(--accent-ink)]">
            %{active.point.percent} ({active.point.completed}/{active.point.planned})
          </span>
        )}
      </div>
      <svg
        key={`${points.length}-${first?.point.date ?? ''}-${last?.point.date ?? ''}`}
        viewBox={`0 0 ${width} ${height}`}
        className="h-[130px] w-full overflow-visible"
        role="img"
        aria-label="Tamamlanma trend grafiği"
      >
        <defs>
          <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent-ink)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--accent-ink)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {areaPath && <path d={areaPath} fill={`url(#${fillId})`} className="trend-area-fade" />}
        <path
          d={linePath}
          fill="none"
          stroke="var(--accent-ink)"
          strokeWidth="2.5"
          strokeLinecap="square"
          strokeLinejoin="miter"
          pathLength={100}
          strokeDasharray={100}
          className="trend-line-draw"
        />
        {coords.map((c, idx) => (
          <rect
            key={c.point.date}
            x={c.x - (activeIndex === idx ? 5 : 3)}
            y={c.y - (activeIndex === idx ? 5 : 3)}
            width={activeIndex === idx ? 10 : 6}
            height={activeIndex === idx ? 10 : 6}
            fill={activeIndex === idx ? 'var(--accent-primary)' : 'var(--surface-elevated)'}
            stroke="var(--accent-ink)"
            strokeWidth="2"
            role="button"
            tabIndex={0}
            aria-label={`${c.point.label}: %${c.point.percent}`}
            className="cursor-pointer"
            onMouseEnter={() => setActiveIndex(idx)}
            onClick={() => setActiveIndex(idx)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setActiveIndex(idx);
              }
            }}
          />
        ))}
      </svg>
    </div>
  );
}

interface CalendarHeatmapProps {
  days: readonly HeatmapDay[];
  onSelectDay?: (day: HeatmapDay) => void;
}

export function CalendarHeatmap({ days, onSelectDay }: CalendarHeatmapProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const selected = selectedDate ? (days.find((d) => d.date === selectedDate) ?? null) : null;

  const handleSelect = (day: HeatmapDay) => {
    setSelectedDate(day.date);
    onSelectDay?.(day);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-14">
        {days.map((day) => {
          const isSelected = selected?.date === day.date;
          let cellStyle = 'bg-[var(--surface-subtle)] border-[var(--border-control)]';
          if (day.status === 'done') {
            cellStyle = 'bg-[var(--cta-fill)] border-[var(--cta-border)] text-[var(--cta-text)]';
          } else if (day.status === 'partial') {
            cellStyle =
              'bg-[var(--heatmap-partial)] border-[var(--border-control)] text-[var(--text-primary)]';
          } else if (day.status === 'missed') {
            cellStyle = 'bg-[var(--bg-canvas)] border-[var(--border-control)]';
          } else if (day.status === 'over_limit') {
            cellStyle =
              'bg-[var(--status-danger)] border-transparent text-[var(--on-status-danger)]';
          }

          return (
            <button
              key={day.date}
              type="button"
              onClick={() => handleSelect(day)}
              aria-label={`${formatShortDateTr(day.date)}: %${day.percent} (${day.completed}/${day.planned})`}
              className={`heatmap-cell flex h-7 w-full items-center justify-center rounded-[var(--radius-sm)] border type-caption font-semibold cursor-pointer ${cellStyle} ${
                isSelected
                  ? 'underline decoration-2 ring-2 ring-[var(--brand-text)] ring-offset-2 ring-offset-[var(--bg-canvas)]'
                  : ''
              }`}
            >
              {day.status === 'over_limit' && (
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              )}
              {day.status === 'done' && <span aria-hidden="true">✓</span>}
              {day.status === 'partial' && <span aria-hidden="true">·</span>}
              {isSelected && day.status !== 'done' && day.status !== 'over_limit' && (
                <span className="underline decoration-2" aria-hidden="true">
                  {day.percent}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 type-caption text-[var(--text-muted)]">
        <span>
          {selected
            ? `${formatShortDateTr(selected.date)}: ${selected.completed}/${selected.planned} (%${selected.percent})`
            : 'Detay için bir güne dokun'}
        </span>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-none border border-[var(--border-strong)] bg-[var(--bg-canvas)]" />
            Boş
          </span>
          <span className="inline-flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-none bg-[var(--heatmap-partial)]" />
            Kısmi
          </span>
          <span className="inline-flex items-center gap-1">
            <i className="inline-flex h-2.5 w-2.5 items-center justify-center rounded-none bg-[var(--cta-fill)] type-caption text-[var(--cta-text)]">
              ✓
            </i>
            Tamam
          </span>
        </div>
      </div>
    </div>
  );
}
