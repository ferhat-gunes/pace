import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { FilterChip, SegmentedControl } from './SegmentedControl';

const meta: Meta = {
  title: 'UI/SegmentedControl & FilterChip',
};
export default meta;

export const Seciciler: StoryObj = {
  render: () => {
    const [period, setPeriod] = useState<'week' | 'month' | 'year'>('month');
    const [selected, setSelected] = useState<string[]>(['water']);
    const toggle = (id: string) =>
      setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

    return (
      <div className="flex max-w-[440px] flex-col gap-5">
        <SegmentedControl
          ariaLabel="Dönem"
          fullWidth
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'week', label: 'Hafta' },
            { value: 'month', label: 'Ay' },
            { value: 'year', label: 'Yıl' },
          ]}
        />
        <div className="flex flex-wrap gap-2">
          <FilterChip
            label="Su İç"
            selected={selected.includes('water')}
            onClick={() => toggle('water')}
          />
          <FilterChip
            label="Kitap Oku"
            selected={selected.includes('read')}
            onClick={() => toggle('read')}
          />
          <FilterChip
            label="Yürüyüş"
            selected={selected.includes('walk')}
            onClick={() => toggle('walk')}
          />
        </div>
      </div>
    );
  },
};
