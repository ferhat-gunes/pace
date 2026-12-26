import type { Checkin, Habit } from '@shared/schemas';
import type { Meta, StoryObj } from '@storybook/react';
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { useState } from 'react';
import { HabitCard } from './HabitCard';

const meta: Meta<typeof HabitCard> = {
  title: 'Alışkanlıklar/HabitCard',
  component: HabitCard,
};
export default meta;

const DEMO_HABITS: Habit[] = [
  {
    id: 'h-check',
    userId: 'u1',
    groupId: null,
    name: 'Erken Yat',
    tracking: 'check',
    direction: 'at_least',
    unit: '',
    target: 1,
    schedule: { type: 'daily' },
    reminderTime: null,
    startDate: '2026-12-01',
    paused: false,
    archivedAt: null,
    versions: [],
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
  },
  {
    id: 'h-qty',
    userId: 'u1',
    groupId: 'g1',
    name: 'Kitap Oku',
    tracking: 'quantity',
    direction: 'at_least',
    unit: 'sayfa',
    target: 20,
    schedule: { type: 'daily' },
    reminderTime: null,
    startDate: '2026-12-01',
    paused: false,
    archivedAt: null,
    versions: [],
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
  },
  {
    id: 'h-limit',
    userId: 'u1',
    groupId: null,
    name: 'Sosyal Medya',
    tracking: 'quantity',
    direction: 'at_most',
    unit: 'dk',
    target: 60,
    schedule: { type: 'daily' },
    reminderTime: null,
    startDate: '2026-12-01',
    paused: false,
    archivedAt: null,
    versions: [],
    createdAt: '2026-12-01T08:00:00Z',
    updatedAt: '2026-12-01T08:00:00Z',
  },
];

function HabitCardsPreview() {
  const [checkins, setCheckins] = useState<Checkin[]>([
    {
      id: 'c1',
      userId: 'u1',
      habitId: 'h-qty',
      habitDate: '2026-12-25',
      value: 14,
      revision: 1,
      note: '',
      idempotencyKey: 'k1',
      deleted: false,
      createdAt: '2026-12-25T10:00:00Z',
      updatedAt: '2026-12-25T10:00:00Z',
    },
    {
      id: 'c2',
      userId: 'u1',
      habitId: 'h-limit',
      habitDate: '2026-12-25',
      value: 75,
      revision: 1,
      note: '',
      idempotencyKey: 'k2',
      deleted: false,
      createdAt: '2026-12-25T10:00:00Z',
      updatedAt: '2026-12-25T10:00:00Z',
    },
  ]);

  const handleLog = (habitId: string, val: number) => {
    setCheckins((prev) => {
      const rest = prev.filter((c) => c.habitId !== habitId);
      const habit = DEMO_HABITS.find((h) => h.id === habitId);
      return [
        ...rest,
        {
          id: `c-${habitId}`,
          userId: 'u1',
          habitId,
          habitDate: '2026-12-25',
          value: val,
          revision: 2,
          note: '',
          idempotencyKey: `k-${Date.now()}`,
          deleted: habit?.direction !== 'at_most' && val === 0,
          createdAt: '2026-12-25T10:00:00Z',
          updatedAt: '2026-12-25T10:00:00Z',
        },
      ];
    });
  };

  return (
    <div className="flex max-w-[460px] flex-col gap-3">
      {DEMO_HABITS.map((h) => (
        <HabitCard
          key={h.id}
          habit={h}
          day="2026-12-25"
          checkins={checkins}
          weekStart={1}
          onLog={handleLog}
        />
      ))}
    </div>
  );
}

const rootRoute = createRootRoute();
const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: HabitCardsPreview,
});
const detailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/habits/$habitId',
  component: HabitCardsPreview,
});
const memoryRouter = createRouter({
  routeTree: rootRoute.addChildren([indexRoute, detailRoute]),
  history: createMemoryHistory({ initialEntries: ['/'] }),
});

export const KartVaryantlari: StoryObj = {
  render: () => <RouterProvider router={memoryRouter} />,
};
