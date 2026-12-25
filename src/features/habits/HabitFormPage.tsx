import {
  Button,
  FilterChip,
  IconButton,
  InlineBanner,
  NumericStepper,
  SegmentedControl,
  SurfaceCard,
  TextInput,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { type GroupSummary, socialApi } from '@/lib/api';
import { zodResolver } from '@hookform/resolvers/zod';
import { STARTER_PRESETS, WEEKDAYS_TR, WEEKDAY_JS_VALUES } from '@shared/domain';
import { type CreateHabitInput, createHabitSchema } from '@shared/schemas';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { ArrowLeft, Check, ChevronDown, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';
import { useHabitStore } from './store';

interface HabitFormPageProps {
  editHabitId?: string;
}

export function HabitFormPage({ editHabitId }: HabitFormPageProps) {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { groupId?: string };
  const habits = useHabitStore((s) => s.habits);
  const addHabit = useHabitStore((s) => s.addHabit);
  const updateHabitRules = useHabitStore((s) => s.updateHabitRules);

  const existing = editHabitId ? habits.find((h) => h.id === editHabitId) : undefined;
  const isEdit = Boolean(existing);
  const user = useAuthStore((s) => s.user);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(existing?.reminderTime || search.groupId || existing?.groupId),
  );

  useEffect(() => {
    if (!user) return;
    socialApi
      .getGroups()
      .then((res) => setGroups(res.groups))
      .catch(() => {});
  }, [user]);

  const form = useForm<z.input<typeof createHabitSchema>, unknown, CreateHabitInput>({
    resolver: zodResolver(createHabitSchema),
    defaultValues: existing
      ? {
          name: existing.name,
          tracking: existing.tracking,
          direction: existing.direction,
          unit: existing.unit,
          target: existing.target,
          schedule: existing.schedule,
          reminderTime: existing.reminderTime,
          groupId: existing.groupId,
        }
      : {
          name: '',
          tracking: 'check',
          direction: 'at_least',
          unit: '',
          target: 1,
          schedule: { type: 'daily' },
          reminderTime: null,
          groupId: search.groupId ?? null,
        },
  });

  const tracking = form.watch('tracking') ?? 'check';
  const direction = form.watch('direction') ?? 'at_least';
  const schedule = form.watch('schedule') ?? { type: 'daily' as const };

  const applyPreset = (presetId: string) => {
    const preset = STARTER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    form.reset({
      ...preset.input,
      reminderTime: null,
      groupId: form.getValues('groupId') ?? search.groupId ?? null,
    });
  };

  const toggleWeekday = (jsDay: number) => {
    const current = schedule.type === 'weekdays' ? schedule.days : [];
    const next = current.includes(jsDay)
      ? current.filter((d: number) => d !== jsDay)
      : [...current, jsDay];
    form.setValue('schedule', { type: 'weekdays', days: next }, { shouldValidate: true });
  };

  const onSubmit = form.handleSubmit(async (data) => {
    if (isEdit && existing) {
      await updateHabitRules(existing.id, data);
      toast.success('Alışkanlık kuralları bugünden itibaren güncellendi.');
      void navigate({ to: '/habits/$habitId', params: { habitId: existing.id } });
    } else {
      await addHabit(data);
      toast.success('Yeni alışkanlık eklendi.');
      void navigate({ to: '/' });
    }
  });

  return (
    <div className="mx-auto flex max-w-[560px] flex-col gap-5">
      <div className="flex items-center gap-2">
        <IconButton
          label="Geri dön"
          onClick={() =>
            isEdit && existing
              ? void navigate({ to: '/habits/$habitId', params: { habitId: existing.id } })
              : void navigate({ to: '/' })
          }
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </IconButton>
        <h1 className="text-[20px] font-bold text-[var(--text-primary)]">
          {isEdit ? 'Alışkanlığı Düzenle' : 'Yeni Alışkanlık'}
        </h1>
      </div>

      {isEdit && (
        <InlineBanner tone="info">
          Kural değişiklikleri bugünden itibaren geçerlidir; geçmiş kayıtların korunur.
        </InlineBanner>
      )}

      {!isEdit && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {STARTER_PRESETS.slice(0, 4).map((p) => (
            <FilterChip
              key={p.id}
              label={p.label}
              selected={form.watch('name') === p.input.name}
              onClick={() => applyPreset(p.id)}
            />
          ))}
        </div>
      )}

      <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
        <SurfaceCard padding="lg" className="flex flex-col gap-5">
          <TextInput
            label="Alışkanlık Adı"
            placeholder="Örn. 20 sayfa kitap oku"
            error={form.formState.errors.name?.message}
            {...form.register('name')}
          />

          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-[var(--text-primary)]">Takip Türü</span>
            <SegmentedControl
              ariaLabel="Takip türü"
              fullWidth
              value={tracking}
              onChange={(next) => {
                form.setValue('tracking', next);
                if (next === 'check') {
                  form.setValue('target', 1);
                  form.setValue('unit', '');
                } else if ((form.getValues('target') ?? 0) <= 1) {
                  form.setValue('target', 20);
                }
              }}
              options={[
                { value: 'check', label: 'Yapıldı / Yapılmadı' },
                { value: 'quantity', label: 'Miktar' },
              ]}
            />
          </div>

          {tracking === 'quantity' && (
            <div className="flex flex-col gap-4 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
              <div className="flex flex-col gap-2">
                <span className="text-[13px] font-semibold text-[var(--text-primary)]">
                  Hedef Tipi
                </span>
                <SegmentedControl
                  ariaLabel="Hedef tipi"
                  fullWidth
                  value={direction}
                  onChange={(next) => form.setValue('direction', next)}
                  options={[
                    { value: 'at_least', label: 'En Az (Hedef)' },
                    { value: 'at_most', label: 'En Fazla (Limit)' },
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <TextInput
                  label="Hedef"
                  type="number"
                  inputMode="decimal"
                  step="any"
                  error={form.formState.errors.target?.message}
                  {...form.register('target', { valueAsNumber: true })}
                />
                <TextInput
                  label="Birim"
                  placeholder="dk, ml, sayfa"
                  error={form.formState.errors.unit?.message}
                  {...form.register('unit')}
                />
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-[var(--text-primary)]">Sıklık</span>
            <SegmentedControl
              ariaLabel="Alışkanlık sıklığı"
              fullWidth
              value={schedule.type}
              onChange={(nextType) => {
                if (nextType === 'daily') form.setValue('schedule', { type: 'daily' });
                if (nextType === 'weekdays') {
                  form.setValue('schedule', { type: 'weekdays', days: [1, 2, 3, 4, 5] });
                }
                if (nextType === 'weekly_quota') {
                  form.setValue('schedule', { type: 'weekly_quota', timesPerWeek: 3 });
                }
              }}
              options={[
                { value: 'daily', label: 'Her Gün' },
                { value: 'weekdays', label: 'Belirli Günler' },
                { value: 'weekly_quota', label: 'Haftada X Gün' },
              ]}
            />

            {schedule.type === 'weekdays' && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {WEEKDAYS_TR.map((dayLabel, idx) => {
                  const jsDay = WEEKDAY_JS_VALUES[idx] ?? 1;
                  return (
                    <FilterChip
                      key={dayLabel}
                      label={dayLabel}
                      selected={schedule.days.includes(jsDay)}
                      onClick={() => toggleWeekday(jsDay)}
                    />
                  );
                })}
              </div>
            )}

            {schedule.type === 'weekly_quota' && (
              <div className="mt-2 flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] px-3.5 py-2.5">
                <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                  Haftada kaç gün?
                </span>
                <NumericStepper
                  label="Haftalık gün"
                  min={1}
                  max={6}
                  value={schedule.timesPerWeek}
                  onChange={(val) =>
                    form.setValue('schedule', { type: 'weekly_quota', timesPerWeek: val })
                  }
                />
              </div>
            )}
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between py-1 text-[13px] font-semibold text-[var(--text-secondary)] cursor-pointer"
            >
              <span>Gelişmiş Seçenekler</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>

            {showAdvanced && (
              <div className="mt-3 flex flex-col gap-3">
                <TextInput
                  label="Hatırlatma Saati"
                  type="time"
                  value={form.watch('reminderTime') ?? ''}
                  onChange={(e) =>
                    form.setValue('reminderTime', e.target.value ? e.target.value : null)
                  }
                />
                {!isEdit && groups.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="habit-group-select"
                      className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--text-primary)]"
                    >
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ortak Grup (İsteğe bağlı)</span>
                    </label>
                    <select
                      id="habit-group-select"
                      value={form.watch('groupId') ?? ''}
                      onChange={(e) => form.setValue('groupId', e.target.value || null)}
                      className="h-[48px] w-full rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 text-[14px] text-[var(--text-primary)]"
                    >
                      <option value="">Kişisel alışkanlık</option>
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>
        </SurfaceCard>

        <Button type="submit" size="lg" loading={form.formState.isSubmitting}>
          <Check className="h-4 w-4" aria-hidden="true" />
          <span>{isEdit ? 'Değişiklikleri Kaydet' : 'Alışkanlığı Kaydet'}</span>
        </Button>
      </form>
    </div>
  );
}
