import type { CreateHabitInput } from '../schemas/habit';

export interface HabitPreset {
  id: string;
  label: string;
  subtitle: string;
  input: CreateHabitInput;
}

export const STARTER_PRESETS: readonly HabitPreset[] = [
  {
    id: 'water',
    label: 'Su İç',
    subtitle: '2000 ml · Her gün',
    input: {
      name: 'Su İç',
      tracking: 'quantity',
      direction: 'at_least',
      unit: 'ml',
      target: 2000,
      schedule: { type: 'daily' },
    },
  },
  {
    id: 'reading',
    label: 'Kitap Oku',
    subtitle: '20 sayfa · Her gün',
    input: {
      name: 'Kitap Oku',
      tracking: 'quantity',
      direction: 'at_least',
      unit: 'sayfa',
      target: 20,
      schedule: { type: 'daily' },
    },
  },
  {
    id: 'walk',
    label: 'Yürüyüş',
    subtitle: '30 dk · Her gün',
    input: {
      name: 'Yürüyüş',
      tracking: 'quantity',
      direction: 'at_least',
      unit: 'dk',
      target: 30,
      schedule: { type: 'daily' },
    },
  },
  {
    id: 'sleep',
    label: 'Erken Yat',
    subtitle: 'Her gün',
    input: {
      name: 'Erken Yat',
      tracking: 'check',
      direction: 'at_least',
      unit: '',
      target: 1,
      schedule: { type: 'daily' },
    },
  },
  {
    id: 'meditation',
    label: 'Meditasyon',
    subtitle: '10 dk · Her gün',
    input: {
      name: 'Meditasyon',
      tracking: 'quantity',
      direction: 'at_least',
      unit: 'dk',
      target: 10,
      schedule: { type: 'daily' },
    },
  },
  {
    id: 'sugar_free',
    label: 'Şekersiz Gün',
    subtitle: 'Haftada 5 gün',
    input: {
      name: 'Şekersiz Gün',
      tracking: 'check',
      direction: 'at_least',
      unit: '',
      target: 1,
      schedule: { type: 'weekly_quota', timesPerWeek: 5 },
    },
  },
];
