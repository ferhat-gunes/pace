import {
  Button,
  EmptyState,
  FilterChip,
  IconButton,
  InlineBanner,
  NumericStepper,
  SegmentedControl,
  SkeletonLoader,
  SurfaceCard,
  TextInput,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { ApiClientError, type GroupSummary, socialApi } from '@/lib/api';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  STARTER_PRESETS,
  WEEKDAYS_TR,
  WEEKDAY_JS_VALUES,
  formatNumberTr,
  previewProgressionTargets,
} from '@shared/domain';
import { type CreateHabitInput, createHabitSchema } from '@shared/schemas';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { ArrowLeft, Check, ChevronDown, Target, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
  const hydrated = useHabitStore((s) => s.hydrated);
  const addHabit = useHabitStore((s) => s.addHabit);
  const updateHabitRules = useHabitStore((s) => s.updateHabitRules);

  const existing = editHabitId ? habits.find((h) => h.id === editHabitId) : undefined;
  const isEdit = Boolean(editHabitId);
  const user = useAuthStore((s) => s.user);
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(existing?.reminderTime || search.groupId || existing?.groupId),
  );
  const syncedEditIdRef = useRef<string | null>(null);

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
          progression: existing.progression ?? null,
          birikenEnabled: existing.birikenEnabled ?? false,
          birikenCapMult: existing.birikenCapMult ?? 2,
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
          progression: null,
          birikenEnabled: false,
          birikenCapMult: 2,
        },
  });

  const tracking = form.watch('tracking') ?? 'check';
  const direction = form.watch('direction') ?? 'at_least';
  const schedule = form.watch('schedule') ?? { type: 'daily' as const };
  const targetVal = Number(form.watch('target') ?? 10);
  const unitVal = form.watch('unit') ?? '';
  const progression = form.watch('progression');
  const progEnabled = Boolean(progression?.enabled);
  const birikenEnabled = Boolean(form.watch('birikenEnabled'));

  const previewItems =
    progEnabled && progression
      ? previewProgressionTargets(
          Number.isFinite(targetVal) ? targetVal : 10,
          {
            enabled: true,
            cadence: progression.cadence ?? 'daily',
            step: progression.step ?? 1,
            durationDays: progression.durationDays ?? null,
            minTarget: progression.minTarget ?? null,
            maxTarget: progression.maxTarget ?? null,
          },
          progression.durationDays && progression.durationDays < 100
            ? [1, Math.max(2, Math.round(progression.durationDays / 2)), progression.durationDays]
            : [1, 50, 100],
        )
      : [];

  const lastPreview = previewItems[previewItems.length - 1];
  const showUncappedWarning =
    progEnabled &&
    direction === 'at_least' &&
    progression?.maxTarget == null &&
    lastPreview &&
    lastPreview.target > 80;

  const applyPreset = (presetId: string) => {
    const preset = STARTER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    form.reset({
      ...preset.input,
      reminderTime: null,
      groupId: form.getValues('groupId') ?? search.groupId ?? null,
      progression: null,
      birikenEnabled: false,
      birikenCapMult: 2,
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
    const sanitized: CreateHabitInput = {
      ...data,
      birikenEnabled:
        data.tracking === 'quantity' && data.direction === 'at_least' ? data.birikenEnabled : false,
      progression:
        data.tracking === 'quantity' && data.progression?.enabled
          ? {
              ...data.progression,
              step:
                data.direction === 'at_most'
                  ? -Math.abs(data.progression.step)
                  : Math.abs(data.progression.step),
            }
          : null,
    };
    try {
      if (isEdit && existing) {
        await updateHabitRules(existing.id, sanitized);
        toast.success('Alışkanlık kuralları bugünden itibaren güncellendi.');
        void navigate({ to: '/habits/$habitId', params: { habitId: existing.id } });
      } else {
        await addHabit(sanitized);
        toast.success('Yeni alışkanlık eklendi.');
        void navigate({ to: '/' });
      }
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Alışkanlık kaydedilemedi.');
    }
  });

  useEffect(() => {
    if (!editHabitId || !existing || syncedEditIdRef.current === existing.id) return;
    syncedEditIdRef.current = existing.id;
    form.reset({
      name: existing.name,
      tracking: existing.tracking,
      direction: existing.direction,
      unit: existing.unit,
      target: existing.target,
      schedule: existing.schedule,
      reminderTime: existing.reminderTime,
      groupId: existing.groupId,
      progression: existing.progression ?? null,
      birikenEnabled: existing.birikenEnabled ?? false,
      birikenCapMult: existing.birikenCapMult ?? 2,
    });
    if (existing.reminderTime || existing.groupId) {
      setShowAdvanced(true);
    }
  }, [editHabitId, existing, form]);

  if (editHabitId && !hydrated) {
    return (
      <div className="mx-auto flex max-w-[560px] flex-col gap-4">
        <SkeletonLoader count={3} />
      </div>
    );
  }

  if (editHabitId && hydrated && !existing) {
    return (
      <div className="mx-auto max-w-[560px] py-8">
        <EmptyState
          icon={<Target className="h-6 w-6" aria-hidden="true" />}
          title="Alışkanlık bulunamadı"
          description="Düzenlemek istediğin alışkanlık silinmiş veya mevcut değil."
          action={
            <Button onClick={() => void navigate({ to: '/habits' })}>Alışkanlıklara Dön</Button>
          }
        />
      </div>
    );
  }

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
          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
        <h1 className="type-title font-bold text-[var(--text-primary)]">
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
            placeholder="Örn. 100 Gün Şınav veya 20 sayfa kitap"
            error={form.formState.errors.name?.message}
            {...form.register('name')}
          />

          <div className="flex flex-col gap-2">
            <span className="type-label font-semibold text-[var(--text-primary)]">Takip Türü</span>
            <SegmentedControl
              ariaLabel="Takip türü"
              fullWidth
              value={tracking}
              onChange={(next) => {
                form.setValue('tracking', next);
                if (next === 'check') {
                  form.setValue('target', 1);
                  form.setValue('unit', '');
                  form.setValue('progression', null);
                  form.setValue('birikenEnabled', false);
                } else if ((form.getValues('target') ?? 0) <= 1) {
                  form.setValue('target', 10);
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
                <span className="type-label font-semibold text-[var(--text-primary)]">
                  Hedef Tipi
                </span>
                <SegmentedControl
                  ariaLabel="Hedef tipi"
                  fullWidth
                  value={direction}
                  onChange={(next) => {
                    form.setValue('direction', next);
                    if (next === 'at_most') {
                      form.setValue('birikenEnabled', false);
                      if (progEnabled && (progression?.step ?? 1) > 0) {
                        form.setValue('progression', {
                          enabled: true,
                          cadence: progression?.cadence ?? 'weekly',
                          step: -1,
                          durationDays: progression?.durationDays ?? null,
                          minTarget: 0,
                          maxTarget: null,
                        });
                      }
                    } else if (progEnabled && (progression?.step ?? -1) < 0) {
                      form.setValue('progression', {
                        enabled: true,
                        cadence: progression?.cadence ?? 'daily',
                        step: 1,
                        durationDays: progression?.durationDays ?? null,
                        minTarget: null,
                        maxTarget: null,
                      });
                    }
                  }}
                  options={[
                    { value: 'at_least', label: 'En Az (Hedef)' },
                    { value: 'at_most', label: 'En Fazla (Limit)' },
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <TextInput
                  label={progEnabled ? 'Başlangıç' : 'Hedef'}
                  type="number"
                  inputMode="decimal"
                  step="any"
                  error={form.formState.errors.target?.message}
                  {...form.register('target', { valueAsNumber: true })}
                />
                <TextInput
                  label="Birim"
                  placeholder="şınav, dk, sayfa"
                  error={form.formState.errors.unit?.message}
                  {...form.register('unit')}
                />
              </div>

              <div className="flex flex-col gap-2">
                <span className="type-label font-semibold text-[var(--text-primary)]">
                  Hedef İlerlemesi
                </span>
                <SegmentedControl<'fixed' | 'progressive'>
                  ariaLabel="Hedef ilerlemesi"
                  fullWidth
                  value={progEnabled ? 'progressive' : 'fixed'}
                  onChange={(val) => {
                    if (val === 'fixed') {
                      form.setValue('progression', null);
                    } else {
                      form.setValue('progression', {
                        enabled: true,
                        cadence: direction === 'at_most' ? 'weekly' : 'daily',
                        step: direction === 'at_most' ? -1 : 1,
                        durationDays: 100,
                        minTarget: direction === 'at_most' ? 0 : null,
                        maxTarget: null,
                      });
                    }
                  }}
                  options={[
                    { value: 'fixed', label: 'Sabit Hedef' },
                    { value: 'progressive', label: 'Kademeli Artış / Azalış' },
                  ]}
                />
              </div>

              {progEnabled && (
                <div className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--border-control)] bg-[var(--surface-card)] p-3">
                  <div className="grid grid-cols-2 gap-3">
                    <TextInput
                      label={direction === 'at_most' ? 'Azalış Miktarı' : 'Artış Miktarı'}
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="any"
                      value={Math.abs(progression?.step ?? 1)}
                      onChange={(e) => {
                        const raw = Math.abs(Number(e.target.value) || 0);
                        form.setValue('progression', {
                          enabled: true,
                          cadence: progression?.cadence ?? 'daily',
                          step: direction === 'at_most' ? -raw : raw,
                          durationDays: progression?.durationDays ?? null,
                          minTarget: progression?.minTarget ?? null,
                          maxTarget: progression?.maxTarget ?? null,
                        });
                      }}
                    />
                    <div className="flex flex-col gap-1.5">
                      <span className="type-label font-semibold text-[var(--text-primary)]">
                        Artış Sıklığı
                      </span>
                      <SegmentedControl<'daily' | 'weekly'>
                        ariaLabel="Artış sıklığı"
                        fullWidth
                        value={progression?.cadence ?? 'daily'}
                        onChange={(cad) =>
                          form.setValue('progression', {
                            enabled: true,
                            cadence: cad,
                            step: progression?.step ?? 1,
                            durationDays: progression?.durationDays ?? null,
                            minTarget: progression?.minTarget ?? null,
                            maxTarget: progression?.maxTarget ?? null,
                          })
                        }
                        options={[
                          { value: 'daily', label: 'Her Gün' },
                          { value: 'weekly', label: 'Haftalık' },
                        ]}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <TextInput
                      label="Süre (gün, isteğe bağlı)"
                      type="number"
                      inputMode="numeric"
                      placeholder="100"
                      value={progression?.durationDays ?? ''}
                      onChange={(e) =>
                        form.setValue('progression', {
                          enabled: true,
                          cadence: progression?.cadence ?? 'daily',
                          step: progression?.step ?? 1,
                          durationDays: e.target.value ? Math.max(1, Number(e.target.value)) : null,
                          minTarget: progression?.minTarget ?? null,
                          maxTarget: progression?.maxTarget ?? null,
                        })
                      }
                    />
                    <TextInput
                      label={direction === 'at_most' ? 'Alt Sınır (min)' : 'Üst Sınır (max)'}
                      type="number"
                      inputMode="decimal"
                      placeholder={direction === 'at_most' ? '0' : 'Örn. 100'}
                      value={
                        direction === 'at_most'
                          ? (progression?.minTarget ?? '')
                          : (progression?.maxTarget ?? '')
                      }
                      onChange={(e) => {
                        const val = e.target.value ? Number(e.target.value) : null;
                        form.setValue('progression', {
                          enabled: true,
                          cadence: progression?.cadence ?? 'daily',
                          step: progression?.step ?? 1,
                          durationDays: progression?.durationDays ?? null,
                          minTarget:
                            direction === 'at_most' ? val : (progression?.minTarget ?? null),
                          maxTarget:
                            direction === 'at_most' ? (progression?.maxTarget ?? null) : val,
                        });
                      }}
                    />
                  </div>

                  {previewItems.length > 0 && (
                    <p className="rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-3 py-2 font-mono-num type-caption font-semibold text-[var(--on-accent-primary)]">
                      {previewItems
                        .map(
                          (item) =>
                            `${item.day}. gün: ${formatNumberTr(item.target)}${unitVal ? ` ${unitVal}` : ''}`,
                        )
                        .join(' → ')}
                    </p>
                  )}

                  {showUncappedWarning && (
                    <p className="type-caption text-[var(--text-secondary)]">
                      İpucu: Hedef 80 üstüne çıkıyor; sürdürülebilirlik için üst sınır koyabilirsin.
                    </p>
                  )}
                  {form.formState.errors.progression?.message && (
                    <p
                      role="alert"
                      className="type-caption font-medium text-[var(--status-danger)]"
                    >
                      {form.formState.errors.progression.message}
                    </p>
                  )}
                </div>
              )}

              {direction === 'at_least' && (
                <label className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--border-control)] bg-[var(--surface-card)] p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={birikenEnabled}
                    onChange={(e) => form.setValue('birikenEnabled', e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[var(--brand-text)]"
                  />
                  <span className="flex flex-col gap-0.5">
                    <span className="type-label font-semibold text-[var(--text-primary)]">
                      Biriken havuzunu aç
                    </span>
                    <span className="type-caption text-[var(--text-secondary)]">
                      Eksik günler en fazla 2× günlük hedefe kadar birikir; sonraki günlerde fazla
                      yaparak kapatabilirsin.
                    </span>
                  </span>
                </label>
              )}
            </div>
          )}

          <div className="flex flex-col gap-2">
            <span className="type-label font-semibold text-[var(--text-primary)]">Sıklık</span>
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
                <span className="type-label font-medium text-[var(--text-secondary)]">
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
            {form.formState.errors.schedule?.message && (
              <p role="alert" className="type-caption font-medium text-[var(--status-danger)]">
                {form.formState.errors.schedule.message}
              </p>
            )}
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between py-1 type-label font-semibold text-[var(--text-secondary)] cursor-pointer"
            >
              <span>Gelişmiş Seçenekler</span>
              <ChevronDown
                className={`h-4 w-4 transition-transform ${showAdvanced ? 'rotate-180' : ''}`}
                strokeWidth={1.75}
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
                      className="inline-flex items-center gap-1.5 type-label font-semibold text-[var(--text-primary)]"
                    >
                      <Users className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Ortak Grup (İsteğe bağlı)</span>
                    </label>
                    <select
                      id="habit-group-select"
                      value={form.watch('groupId') ?? ''}
                      onChange={(e) => form.setValue('groupId', e.target.value || null)}
                      className="h-[var(--control-h)] w-full rounded-none border border-[var(--border-control)] bg-[var(--surface-subtle)] px-3.5 type-body text-[var(--text-primary)]"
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
          <Check className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
          <span>{isEdit ? 'Değişiklikleri Kaydet' : 'Alışkanlığı Kaydet'}</span>
        </Button>
      </form>
    </div>
  );
}
