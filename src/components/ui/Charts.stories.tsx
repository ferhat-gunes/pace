import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { Button } from './Button';
import { SurfaceCard } from './Card';
import { CalendarHeatmap, ProgressRing, TrendAreaChart } from './Charts';

const meta: Meta = {
  title: 'UI/Grafikler',
};
export default meta;

const SAMPLE_TREND = [
  { date: '2026-12-19', label: '19 Ara', percent: 50, completed: 2, planned: 4 },
  { date: '2026-12-20', label: '20 Ara', percent: 75, completed: 3, planned: 4 },
  { date: '2026-12-21', label: '21 Ara', percent: 100, completed: 4, planned: 4 },
  { date: '2026-12-22', label: '22 Ara', percent: 75, completed: 3, planned: 4 },
  { date: '2026-12-23', label: '23 Ara', percent: 100, completed: 4, planned: 4 },
  { date: '2026-12-24', label: '24 Ara', percent: 100, completed: 4, planned: 4 },
  { date: '2026-12-25', label: '25 Ara', percent: 83, completed: 5, planned: 6 },
];

const SAMPLE_HEATMAP = [
  { date: '2026-12-19', status: 'partial' as const, percent: 50, completed: 2, planned: 4 },
  { date: '2026-12-20', status: 'done' as const, percent: 100, completed: 4, planned: 4 },
  { date: '2026-12-21', status: 'missed' as const, percent: 0, completed: 0, planned: 4 },
  { date: '2026-12-22', status: 'over_limit' as const, percent: 100, completed: 3, planned: 4 },
  { date: '2026-12-23', status: 'done' as const, percent: 100, completed: 4, planned: 4 },
  { date: '2026-12-24', status: 'partial' as const, percent: 75, completed: 3, planned: 4 },
  { date: '2026-12-25', status: 'done' as const, percent: 100, completed: 4, planned: 4 },
];

export const TumGrafikler: StoryObj = {
  render: () => {
    const [pct, setPct] = useState(83);
    return (
      <div className="flex max-w-[560px] flex-col gap-5">
        <SurfaceCard padding="lg" className="flex items-center justify-between gap-4">
          <ProgressRing percent={pct} />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setPct(45)}>
              %45
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setPct(83)}>
              %83
            </Button>
            <Button size="sm" variant="primary" onClick={() => setPct(100)}>
              %100
            </Button>
          </div>
        </SurfaceCard>

        <SurfaceCard padding="lg">
          <TrendAreaChart points={SAMPLE_TREND} />
        </SurfaceCard>

        <SurfaceCard padding="lg">
          <CalendarHeatmap days={SAMPLE_HEATMAP} />
        </SurfaceCard>
      </div>
    );
  },
};
