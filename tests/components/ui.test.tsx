import { ConfirmationDialog, NumericStepper, ProgressRing } from '@/components/ui';
import { HabitCard } from '@/features/habits/HabitCard';
import type { Habit } from '@shared/schemas';
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

function renderWithRouter(ui: React.ReactNode) {
  const rootRoute = createRootRoute();
  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: () => <>{ui}</>,
  });
  const detailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/habits/$habitId',
    component: () => null,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute, detailRoute]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  return render(<RouterProvider router={router} />);
}

describe('UI primitives', () => {
  it('renders ProgressRing with accessible progressbar attributes', () => {
    render(<ProgressRing percent={75} label="Günlük ilerleme" />);
    const ring = screen.getByRole('progressbar', { name: 'Günlük ilerleme' });
    expect(ring).toHaveAttribute('aria-valuenow', '75');
    expect(screen.getByText('%75')).toBeInTheDocument();
  });

  it('handles ConfirmationDialog confirm and cancel callbacks', () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    render(
      <ConfirmationDialog
        open={true}
        onOpenChange={onOpenChange}
        title="Alışkanlığı sil?"
        description="Bu işlem geri alınamaz."
        confirmLabel="Sil"
        cancelLabel="Vazgeç"
        destructive
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByText('Alışkanlığı sil?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Sil' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Vazgeç' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('increments NumericStepper by custom step', () => {
    const onChange = vi.fn();
    render(<NumericStepper label="Su" value={500} step={250} unit="ml" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Su artır' }));
    expect(onChange).toHaveBeenCalledWith(750);
  });
});

describe('HabitCard', () => {
  const baseHabit: Habit = {
    id: 'h-test',
    userId: 'u-local',
    groupId: null,
    name: 'Test Alışkanlığı',
    tracking: 'quantity',
    direction: 'at_least',
    unit: 'ml',
    target: 2000,
    schedule: { type: 'daily' },
    reminderTime: null,
    startDate: '2026-12-20',
    paused: false,
    archivedAt: null,
    progression: null,
    birikenEnabled: false,
    birikenCapMult: 2,
    birikenResetAt: null,
    joinedDate: null,
    versions: [],
    createdAt: '2026-12-20T00:00:00.000Z',
    updatedAt: '2026-12-20T00:00:00.000Z',
  };

  it('shows Bugün temiz (0) for unlogged at_most habit and logs 0 on click', async () => {
    const onLog = vi.fn();
    renderWithRouter(
      <HabitCard
        habit={{ ...baseHabit, direction: 'at_most', target: 0, unit: 'adet' }}
        day="2026-12-25"
        checkins={[]}
        weekStart={1}
        onLog={onLog}
      />,
    );

    const btn = await screen.findByRole('button', { name: /Bugün temiz \(0\)/i });
    fireEvent.click(btn);
    expect(onLog).toHaveBeenCalledWith('h-test', 0);
  });

  it('shows Tamamla quick-complete button for at_least quantity habit', async () => {
    const onLog = vi.fn();
    renderWithRouter(
      <HabitCard habit={baseHabit} day="2026-12-25" checkins={[]} weekStart={1} onLog={onLog} />,
    );

    const btn = await screen.findByRole('button', { name: /Tamamla/i });
    fireEvent.click(btn);
    expect(onLog).toHaveBeenCalledWith('h-test', 2000);
  });

  it('renders Biriken reset button when birikenStale is true and calls onResetBiriken', async () => {
    const onReset = vi.fn();
    renderWithRouter(
      <HabitCard
        habit={{
          ...baseHabit,
          startDate: '2026-12-15',
          target: 10,
          unit: 'tekrar',
          birikenEnabled: true,
        }}
        day="2026-12-25"
        checkins={[]}
        weekStart={1}
        onLog={vi.fn()}
        onResetBiriken={onReset}
      />,
    );

    const resetBtn = await screen.findByRole('button', { name: 'Sıfırla' });
    fireEvent.click(resetBtn);
    expect(onReset).toHaveBeenCalledWith('h-test');
  });
});
