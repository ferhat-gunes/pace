import type { HeatmapDay, TrendPoint } from '@shared/domain';
import { formatShortDateTr } from '@shared/domain';
import { AlertTriangle } from 'lucide-react';
import { m } from 'motion/react';
import { useState } from 'react';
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
  strokeWidth = 8,
  label = 'Tamamlanma oranı',
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);

  return (
    <div
      role="progressbar"
      tabIndex={0}
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <defs>
          <linearGradient id="pace-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="var(--ring-start)" />
            <stop offset="100%" stopColor="var(--ring-end)" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border-strong)"
          strokeWidth={strokeWidth}
        />
        <m.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#pace-ring-grad)"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={false}
          animate={{ strokeDashoffset: offset }}
          transition={{ type: 'spring', stiffness: 180, damping: 24 }}
        />
      </svg>
      <AnimatedNumber
        value={clamped}
        prefix="%"
        className="absolute text-[18px] font-semibold text-[var(--text-primary)]"
      />
    </div>
  );
}

interface TrendAreaChartProps {
  points: readonly TrendPoint[];
}

export function TrendAreaChart({ points }: TrendAreaChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (points.length === 0) {
    return (
      <div className="flex h-[140px] items-center justify-center text-[13px] text-[var(--text-muted)]">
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

  const active = activeIndex !== null ? coords[activeIndex] : last;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-[var(--text-secondary)]">{active ? active.point.label : ''}</span>
        {active && (
          <span className="font-mono-num font-semibold text-[var(--accent-primary)]">
            %{active.point.percent} ({active.point.completed}/{active.point.planned})
          </span>
        )}
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[130px] w-full overflow-visible"
        role="img"
        aria-label="Tamamlanma trend grafiği"
      >
        <defs>
          <linearGradient id="pace-trend-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent-primary)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {areaPath && (
          <m.path
            d={areaPath}
            fill="url(#pace-trend-fill)"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.35 }}
          />
        )}
        <m.path
          d={linePath}
          fill="none"
          stroke="var(--accent-primary)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.55, ease: [0.23, 1, 0.32, 1] }}
        />
        {coords.map((c, idx) => (
          <circle
            key={c.point.date}
            cx={c.x}
            cy={c.y}
            r={activeIndex === idx ? 5 : 3}
            fill={activeIndex === idx ? 'var(--accent-primary)' : 'var(--surface-elevated)'}
            stroke="var(--accent-primary)"
            strokeWidth="2"
            tabIndex={0}
            aria-label={`${c.point.label}: %${c.point.percent}`}
            className="cursor-pointer outline-none"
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
  const [selected, setSelected] = useState<HeatmapDay | null>(null);

  const handleSelect = (day: HeatmapDay) => {
    setSelected(day);
    onSelectDay?.(day);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-14">
        {days.map((day) => {
          const isSelected = selected?.date === day.date;
          let cellStyle = 'bg-[var(--surface-subtle)] border-transparent';
          if (day.status === 'done') {
            cellStyle =
              'bg-[var(--accent-primary)] border-transparent text-[var(--on-accent-primary)]';
          } else if (day.status === 'partial') {
            cellStyle = 'bg-[var(--heatmap-partial)] border-transparent';
          } else if (day.status === 'missed') {
            cellStyle = 'bg-[var(--bg-canvas)] border-[var(--border-strong)]';
          } else if (day.status === 'over_limit') {
            cellStyle = 'bg-[var(--status-danger)] border-transparent text-white';
          }

          return (
            <m.button
              key={day.date}
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => handleSelect(day)}
              aria-label={`${formatShortDateTr(day.date)}: %${day.percent} (${day.completed}/${day.planned})`}
              className={`flex h-7 w-full items-center justify-center rounded-[var(--radius-sm)] border text-[10px] font-semibold cursor-pointer ${cellStyle} ${
                isSelected
                  ? 'ring-2 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-canvas)]'
                  : ''
              }`}
            >
              {day.status === 'over_limit' && (
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              )}
            </m.button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
        <span>
          {selected
            ? `${formatShortDateTr(selected.date)}: ${selected.completed}/${selected.planned} (%${selected.percent})`
            : 'Detay için bir güne dokun'}
        </span>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-[3px] border border-[var(--border-strong)] bg-[var(--bg-canvas)]" />
            Boş
          </span>
          <span className="inline-flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-[3px] bg-[var(--heatmap-partial)]" />
            Kısmi
          </span>
          <span className="inline-flex items-center gap-1">
            <i className="h-2.5 w-2.5 rounded-[3px] bg-[var(--accent-primary)]" />
            Tamam
          </span>
        </div>
      </div>
    </div>
  );
}
