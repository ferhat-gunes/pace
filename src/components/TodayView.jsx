import React, { useEffect, useMemo, useRef, useState, lazy, Suspense } from 'react';
import { Plus, Minus, ChevronLeft, ChevronRight, RotateCcw, Check, Users } from 'lucide-react';
import { addDays, formatNumber, formatTarget, isPlannedOn, latestCheckins, recordFor, settingsAt, goalFor, stateFor, weekDays as calendarWeek } from '../lib/rules';
import { dailyCompletion } from '../lib/statistics.js';
import { resolveRolloverSelection, useLocalDate } from '../lib/local-date.js';
import { parseEntryAmount } from '../lib/numeric-entry.js';
import DailyEngagement from './DailyEngagement.jsx';
import { Button, IconButton, StatusMarker, ProgressBar, InlineFeedback, EmptyState, LoadingState } from './ui/index.js';
import { triggerHaptic, triggerPlayfulSparkBurst } from '../lib/celebration.js';
import { emitPaceyReaction } from './Mascot/PaceMascot.jsx';

const OnboardingStarter = lazy(() => import('./OnboardingStarter.jsx'));

const shortDay = (day) => new Intl.DateTimeFormat('tr-TR', { weekday: 'short' }).format(new Date(day + 'T12:00:00'));
const longDate = (day) => new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' }).format(new Date(day + 'T12:00:00'));
const entryKey = (id, day) => JSON.stringify([id, day]);

export default function TodayView({
  selectedDate,
  setSelectedDate,
  todayHabits = [],
  habits = [],
  checkins = [],
  participantCheckins = [],
  user = null,
  logCheckin,
  completionStats = { completed: 0, total: 0, percentage: 0 },
  filterMode = 'planned',
  setFilterMode,
  onOpenAddModal,
  onAddStarterHabits,
  gamification,
  weekStart = 1,
  entryStates = {},
  retryEntry,
  undoEntry,
  onOpenHabitDetail,
}) {
  const todayIso = useLocalDate();
  const previousToday = useRef(todayIso);
  const amountControls = useRef(new Map());
  const [editingHabitId, setEditingHabitId] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [editError, setEditError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const normalized = useMemo(() => latestCheckins(checkins), [checkins]);
  const future = selectedDate > todayIso;

  useEffect(() => {
    if (previousToday.current !== todayIso) {
      setSelectedDate?.(resolveRolloverSelection(selectedDate, previousToday.current, todayIso));
      previousToday.current = todayIso;
    }
  }, [todayIso, selectedDate, setSelectedDate]);

  useEffect(() => {
    setEditingHabitId(null);
    setEditError('');
  }, [selectedDate]);

  const dateHeading =
    selectedDate === todayIso
      ? `Bugün, ${new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long' }).format(new Date(todayIso + 'T12:00:00'))}`
      : selectedDate === addDays(todayIso, -1)
        ? `Dün, ${longDate(selectedDate)}`
        : selectedDate === addDays(todayIso, 1)
          ? `Yarın, ${longDate(selectedDate)}`
          : longDate(selectedDate);

  const days = calendarWeek(selectedDate, weekStart);
  const isAllDone = completionStats.total > 0 && completionStats.completed === completionStats.total;
  const hasHabits = habits.some((h) => !settingsAt(h, selectedDate).archived_at);
  const showFilterToggle = useMemo(() => {
    if (filterMode !== 'planned') return true;
    const activeHabits = habits.filter((h) => {
      const s = settingsAt(h, selectedDate);
      return !s.archived_at && !s.paused;
    });
    if (activeHabits.length === 0) return false;
    const allPlanned = activeHabits.every((h) => isPlannedOn(h, selectedDate, normalized, weekStart));
    return !allPlanned;
  }, [habits, selectedDate, normalized, weekStart, filterMode]);
  const orderedHabits = useMemo(() => {
    const pending = [];
    const completed = [];
    for (const habit of todayHabits) {
      if (dailyCompletion(habit, selectedDate, normalized, weekStart)) {
        completed.push(habit);
      } else {
        pending.push(habit);
      }
    }
    return [...pending, ...completed];
  }, [todayHabits, selectedDate, normalized, weekStart]);

  const beginEdit = (id, value) => {
    setEditingHabitId(id);
    setEditValue(String(value).replace('.', ','));
    setEditError('');
    emitPaceyReaction({ mood: 'scan', duration: 2400 });
  };

  const closeEdit = (id) => {
    setEditingHabitId(null);
    setEditError('');
    requestAnimationFrame(() => amountControls.current.get(id)?.focus());
  };

  const saveEdit = (id) => {
    try {
      const amount = parseEntryAmount(editValue);
      logCheckin?.(id, amount);
      closeEdit(id);
      emitPaceyReaction({ mood: 'happy', move: 'nod', duration: 850 });
      setAnnouncement(`Miktar ${formatNumber(amount)} olarak güncellendi; kayıt durumu satırda gösteriliyor.`);
    } catch (err) {
      setEditError(err.message);
      emitPaceyReaction({ mood: 'worried', duration: 900 });
    }
  };

  const quickStep = (h, delta, targetEl, currentVal = 0, targetGoal = 1) => {
    const nextVal = Math.max(0, Math.min(1000000, Number(currentVal) + delta));
    logCheckin?.(h.id, () => nextVal);
    if (delta > 0) {
      if (currentVal < targetGoal && nextVal >= targetGoal) {
        triggerHaptic('success');
        triggerPlayfulSparkBurst(targetEl);
        emitPaceyReaction({
          mood: 'happy',
          move: 'hop',
          hostEl: targetEl?.closest?.('[data-pacey-host]'),
          duration: 1200,
        });
      } else {
        triggerHaptic('light');
        emitPaceyReaction({ mood: 'wow', move: 'nod', duration: 480 });
      }
    }
    setAnnouncement(`${h.name}: miktar güncellendi.`);
  };

  const selectKey = (e, items, index, onSelect) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? items.length - 1
          : (index + (e.key === 'ArrowLeft' ? -1 : 1) + items.length) % items.length;
    onSelect(items[next]);
    const buttons = [...e.currentTarget.parentElement.querySelectorAll('button')];
    buttons[next]?.focus();
  };

  return (
    <section className="page-view" id="view-today" aria-labelledby="page-title">
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      <div className="hf-room hf-room--butter today-hero-room" style={{ marginBottom: 'var(--space-4)' }}>
        <div className="today-heading-wrap" style={{ marginBottom: 'var(--space-3)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
            <div style={{ minWidth: 0, flex: '1 1 140px' }}>
              <h1 id="page-title" style={{ margin: 0 }}>
                <span id="selected-date-label">{dateHeading}</span>
              </h1>
              <span id="today-completion" className="completion-summary mono" aria-live="polite" style={{ display: 'inline-block', marginTop: 'var(--space-1)' }}>
                {completionStats.total
                  ? `${completionStats.completed} / ${completionStats.total} hedef tamamlandı (%${completionStats.percentage})`
                  : 'Bu tarih için planlanan alışkanlık yok'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              {selectedDate !== todayIso && (
                <Button variant="secondary" size="sm" onClick={() => setSelectedDate?.(todayIso)}>
                  <RotateCcw size={14} strokeWidth={1.5} aria-hidden="true" />
                  <span>Bugün</span>
                </Button>
              )}
              <IconButton label="Önceki hafta" onClick={() => setSelectedDate?.(addDays(selectedDate, -7))}>
                <ChevronLeft size={18} strokeWidth={1.5} aria-hidden="true" />
              </IconButton>
              <IconButton label="Sonraki hafta" onClick={() => setSelectedDate?.(addDays(selectedDate, 7))}>
                <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" />
              </IconButton>
              <span
                data-pacey-dock="seat"
                data-pacey-drag=""
                data-pacey-mood={isAllDone ? 'happy' : undefined}
                style={{ '--pacey-size': '52px', marginLeft: '2px' }}
              />
            </div>
          </div>
        </div>

        <div
          className="week-strip"
          id="week-strip"
          role="group"
          aria-label="Kayıt gününü seç"
          style={{ marginBottom: 0 }}
        >
          {days.map((day, index) => {
            const hasCheckin = normalized.some((c) => !c.deleted && c.habit_date === day);
            return (
              <button
                key={day}
                type="button"
                className={`week-day ${day === selectedDate ? 'is-selected' : ''}`}
                aria-pressed={day === selectedDate}
                aria-current={day === todayIso ? 'date' : undefined}
                aria-label={`${longDate(day)}${day === todayIso ? ', Bugün' : ''}`}
                onClick={() => setSelectedDate?.(day)}
                onKeyDown={(e) => selectKey(e, days, index, setSelectedDate)}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}
              >
                <span className="week-day-name mono" style={{ fontSize: '11px' }}>
                  {shortDay(day)}
                </span>
                <strong className="week-day-num mono">{Number(day.slice(-2))}</strong>
                {hasCheckin && (
                  <span
                    aria-hidden="true"
                    className="week-day-dot"
                    style={{ width: 6, height: 6, marginTop: 3, borderRadius: '999px', background: 'currentColor' }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {showFilterToggle && (
        <div className="segmented-control" role="group" aria-label="Alışkanlık filtreleme" style={{ marginBottom: 'var(--space-3)' }}>
          {['planned', 'all'].map((filter, index) => (
            <button
              key={filter}
              type="button"
              className={`segmented-item ${filterMode === filter ? 'is-selected' : ''}`}
              aria-pressed={filterMode === filter}
              onClick={() => setFilterMode?.(filter)}
              onKeyDown={(e) => selectKey(e, ['planned', 'all'], index, setFilterMode)}
            >
              {filter === 'planned' ? 'Planlı' : 'Tümü'}
            </button>
          ))}
        </div>
      )}

      {future && (
        <InlineFeedback tone="neutral" role="status">
          Gelecek günün planını görüntülüyorsun. Kayıt girişi o gün açılır.
        </InlineFeedback>
      )}

      {isAllDone && (
        <InlineFeedback tone="neutral" role="status">
          <strong>Tüm hedefler tamamlandı</strong> — Bu tarihin planlanan hedefleri tamamlandı.
        </InlineFeedback>
      )}

      {!hasHabits && onAddStarterHabits ? (
        <Suspense fallback={<LoadingState label="Başlangıç alışkanlıkları yükleniyor…" />}>
          <OnboardingStarter onAddStarterHabits={onAddStarterHabits} onOpenCustomModal={onOpenAddModal} />
        </Suspense>
      ) : orderedHabits.length === 0 ? (
        <EmptyState
          title={hasHabits && filterMode === 'planned' ? 'Bu tarih için plan yok' : 'İlk alışkanlığınla başla'}
          description={
            hasHabits
              ? 'Planlanmamış günler eksik sayılmaz. İstersen diğer alışkanlıklarını görüntüleyebilirsin.'
              : 'Küçük bir hedef seç; ilerlemeni günlük düzeninde takip et.'
          }
          action={
            <Button
              variant="primary"
              onClick={hasHabits && filterMode === 'planned' ? () => setFilterMode?.('all') : onOpenAddModal}
            >
              {hasHabits && filterMode === 'planned' ? 'Tüm alışkanlıkları gör' : 'İlk Alışkanlığını Ekle'}
            </Button>
          }
        />
      ) : (
        <div id="today-list" className="habit-list" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          {orderedHabits.map((habit) => {
            const h = { ...settingsAt(habit, selectedDate), target: goalFor(habit, selectedDate, normalized, weekStart) };
            const record = recordFor(habit, selectedDate, normalized);
            const value = Number(record?.value || 0);
            const target = Number(h.target || 1);
            const isDone = dailyCompletion(habit, selectedDate, normalized, weekStart);
            const weekly = h.schedule?.type === 'weekly_quota';
            const weeklyState = weekly ? stateFor(habit, selectedDate, normalized, weekStart) : null;
            const entry = entryStates instanceof Map ? entryStates.get(entryKey(h.id, selectedDate)) : entryStates[entryKey(h.id, selectedDate)];
            const error = entry && ['error', 'conflict'].includes(entry.status);
            const displayProgress =
              h.direction === 'at_most'
                ? record
                  ? Math.min(1, target / Math.max(value, 0.000001))
                  : 0
                : Math.min(1, value / target);
            const formId = `entry-${h.id}`;
            const rowComplete = weekly ? weeklyState.status === 'done' : isDone;

            const progressPct = Math.round(displayProgress * 100);
            const smartSteps =
              !isDone && h.direction !== 'at_most'
                ? (target >= 100 ? [10, 25] : target >= 20 ? [5, 10] : target >= 10 ? [5] : [])
                    .filter((step) => value + step < target)
                    .slice(0, 1)
                : [];

            return (
              <article
                key={h.id}
                data-pacey-host=""
                className={`habit-row ${h.tracking === 'check' ? 'is-check' : 'is-quantity'} ${rowComplete ? 'is-complete' : ''}`}
                aria-label={h.name}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 'var(--space-3)',
                }}
              >
                <span
                  data-pacey-dock="perch"
                  data-pacey-mood={rowComplete ? 'happy' : undefined}
                  style={{ '--pacey-size': '34px' }}
                />
                <div className="habit-main" style={{ flex: '1 1 200px', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                    <StatusMarker status={rowComplete ? 'done' : 'missed'} size={12} />
                    <button
                      type="button"
                      onClick={() => onOpenHabitDetail?.(habit)}
                      aria-label={`${h.name} detaylarını görüntüle`}
                      style={{
                        background: 'transparent',
                        border: 0,
                        padding: 0,
                        margin: 0,
                        color: 'inherit',
                        font: 'inherit',
                        textAlign: 'left',
                        cursor: 'pointer',
                        minWidth: '44px',
                        minHeight: '44px',
                        display: 'inline-flex',
                        alignItems: 'center',
                      }}
                    >
                      <strong className="habit-name" style={{ display: 'block', overflowWrap: 'anywhere' }}>
                        {h.name}
                      </strong>
                    </button>
                  </div>

                  {h.tracking === 'quantity' ? (
                    <div className="habit-meta mono" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap', marginTop: '2px', fontSize: '12px', color: 'var(--fg-muted)' }}>
                      <span>
                        {record ? formatNumber(value) : '0'} / {formatNumber(target)} {h.unit}
                      </span>
                      <span style={{ color: rowComplete ? 'var(--signal-text)' : 'var(--fg-muted)', fontWeight: 700 }}>
                        {h.direction === 'at_most'
                          ? record
                            ? isDone
                              ? '· Sınır içinde'
                              : '· Sınır aşıldı'
                            : '· Kayıt yok'
                          : `· %${progressPct}`}
                      </span>
                    </div>
                  ) : (
                    <span className="habit-meta mono" style={{ display: 'block', marginTop: '2px', fontSize: '12px' }}>
                      {formatTarget(h)}
                    </span>
                  )}

                  {weekly && (
                    <p className="weekly-quota-summary mono" style={{ margin: 'var(--space-2) 0 0', fontWeight: 700, fontSize: '12px' }}>
                      Bu hafta {weeklyState.actual} / {weeklyState.goal} gün
                      {weeklyState.status === 'done' ? ' · Haftalık hedef tamamlandı' : ''}
                    </p>
                  )}

                  {weekly && h.tracking === 'check' && (
                    <p className="mono" style={{ fontSize: '12px', marginBottom: 0, marginTop: 'var(--space-1)' }}>
                      Seçili gün: {isDone ? 'Yapıldı' : 'Henüz tamamlanmadı'}
                    </p>
                  )}

                  {Array.isArray(habit.participants) && habit.participants.length > 1 && (() => {
                    const participants = habit.participants;
                    const statuses = participants.map((p) => {
                      const isMe = Boolean(p.is_me || (user?.id && p.user_id === user.id));
                      if (isMe) return { ...p, done: isDone };
                      const pc = participantCheckins.find(
                        (c) => c.habit_id === habit.id && c.user_id === p.user_id && c.habit_date === selectedDate
                      );
                      const pVal = Number(pc?.value || 0);
                      const pDone = h.tracking === 'check'
                        ? pVal >= 1
                        : h.direction === 'at_most'
                          ? Boolean(pc) && pVal <= target
                          : pVal >= target;
                      return { ...p, done: pDone };
                    });
                    const doneCount = statuses.filter((s) => s.done).length;
                    return (
                      <div className="shared-participants-inline" style={{ marginTop: 'var(--space-2)' }}>
                        <button
                          type="button"
                          onClick={() => onOpenHabitDetail?.(habit)}
                          aria-label={`${h.name} katılımcıları: ${doneCount}/${statuses.length} tamamlandı, detayları aç`}
                          className="mono"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 5,
                            minHeight: '44px',
                            minWidth: '44px',
                            fontSize: '12px',
                            fontWeight: 700,
                            padding: '0 12px',
                            borderRadius: '999px',
                            border: 'var(--border-hairline) solid var(--border)',
                            background: 'var(--bg)',
                            color: doneCount === statuses.length ? 'var(--signal-text)' : 'var(--fg)',
                            cursor: 'pointer',
                          }}
                        >
                          <Users size={12} strokeWidth={1.75} aria-hidden="true" />
                          {doneCount}/{statuses.length}
                        </button>
                      </div>
                    );
                  })()}
                </div>

                <div className="habit-actions" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)', maxWidth: '100%' }}>
                  {h.tracking === 'check' ? (
                    <Button
                      variant={isDone ? 'primary' : 'secondary'}
                      size="md"
                      disabled={future}
                      aria-pressed={isDone}
                      aria-label={isDone ? `${h.name} tamamlandı, geri almak için tıkla` : `${h.name} tamamlandı olarak işaretle`}
                      onClick={(e) => {
                        if (!isDone) {
                          triggerHaptic('success');
                          triggerPlayfulSparkBurst(e.currentTarget);
                          emitPaceyReaction({
                            mood: 'happy',
                            move: 'hop',
                            hostEl: e.currentTarget.closest('[data-pacey-host]'),
                            duration: 1200,
                          });
                        } else {
                          triggerHaptic('light');
                        }
                        logCheckin?.(h.id, (previous) => (Number(previous) >= 1 ? 0 : 1));
                        setAnnouncement(`${h.name}: seçili günün kaydı güncellendi.`);
                      }}
                    >
                      {isDone ? (
                        <span
                          aria-hidden="true"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            width: 16,
                            height: 16,
                            borderRadius: '999px',
                            backgroundColor: 'var(--signal-fg)',
                            color: 'var(--signal)',
                            flexShrink: 0,
                          }}
                        >
                          <Check size={12} strokeWidth={3} />
                        </span>
                      ) : (
                        <StatusMarker status="missed" size={12} />
                      )}
                      <span>{isDone ? 'Tamamlandı' : 'Tamamla'}</span>
                    </Button>
                  ) : editingHabitId === h.id ? (
                    <form
                      id={formId}
                      onSubmit={(e) => {
                        e.preventDefault();
                        saveEdit(h.id);
                      }}
                      style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'center', maxWidth: '100%' }}
                    >
                      <input
                        id={`${formId}-amount`}
                        type="text"
                        inputMode="decimal"
                        pattern="[0-9.,]*"
                        autoFocus
                        value={editValue}
                        onChange={(e) => {
                          setEditValue(e.target.value);
                          setEditError('');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            closeEdit(h.id);
                          }
                        }}
                        aria-invalid={Boolean(editError)}
                        aria-describedby={editError ? `${formId}-error` : undefined}
                        aria-label={`${h.name} miktarı (${h.unit || 'birim'})`}
                        className="db-input mono"
                        style={{ width: '112px', minHeight: 44, padding: '8px 10px', fontSize: 16 }}
                      />
                      <Button type="submit" variant="primary" size="md" disabled={future}>
                        Kaydet
                      </Button>
                      <Button type="button" variant="tertiary" size="md" onClick={() => closeEdit(h.id)}>
                        Vazgeç
                      </Button>
                      {editError && (
                        <span id={`${formId}-error`} role="alert" style={{ color: 'var(--danger)', flexBasis: '100%', fontSize: '12px', fontWeight: 600 }}>
                          {editError}
                        </span>
                      )}
                    </form>
                  ) : (
                    <div className="quantity-controls">
                      <div className="quantity-stepper" role="group" aria-label={`${h.name} miktar kontrolü`}>
                        <button
                          type="button"
                          className="quantity-stepper__btn"
                          aria-label={`${h.name} miktarını 1 azalt`}
                          disabled={future || value <= 0}
                          onClick={(e) => quickStep(h, -1, e.currentTarget, value, target)}
                        >
                          <Minus size={16} strokeWidth={1.75} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="quantity-stepper__btn quantity-stepper__btn--value"
                          disabled={future}
                          aria-label={`${h.name} güncel miktar: ${value}, elle girmek için dokun`}
                          title="Elle miktar gir"
                          ref={(el) => {
                            if (el) amountControls.current.set(h.id, el);
                            else amountControls.current.delete(h.id);
                          }}
                          onClick={() => beginEdit(h.id, value)}
                        >
                          {formatNumber(value)}
                        </button>
                        <button
                          type="button"
                          className="quantity-stepper__btn quantity-stepper__btn--plus"
                          aria-label={`${h.name} miktarını 1 artır`}
                          disabled={future || value >= 1000000}
                          onClick={(e) => quickStep(h, 1, e.currentTarget, value, target)}
                        >
                          <Plus size={16} strokeWidth={2.25} aria-hidden="true" />
                        </button>
                      </div>

                      {(smartSteps.length > 0 || (!isDone && h.direction !== 'at_most' && target - value > 1)) && (
                        <div className="quantity-chips">
                          {smartSteps.map((step) => (
                            <Button
                              key={step}
                              variant="secondary"
                              size="md"
                              disabled={future}
                              aria-label={`${h.name} miktarını ${step} artır`}
                              onClick={(e) => quickStep(h, step, e.currentTarget, value, target)}
                              className="mono"
                            >
                              +{formatNumber(step)}
                            </Button>
                          ))}
                          {!isDone && h.direction !== 'at_most' && target - value > 1 && (
                            <Button
                              variant="tertiary"
                              size="md"
                              disabled={future}
                              title={`Kalan ${formatNumber(target - value)} ${h.unit || ''} tamamla`}
                              onClick={(e) => {
                                triggerHaptic('success');
                                triggerPlayfulSparkBurst(e.currentTarget);
                                emitPaceyReaction({
                                  mood: 'happy',
                                  move: 'hop',
                                  hostEl: e.currentTarget.closest('[data-pacey-host]'),
                                  duration: 1200,
                                });
                                logCheckin?.(h.id, target);
                              }}
                            >
                              Tamamla
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {h.tracking === 'quantity' && (
                  <div
                    className="quantity-bottom-bar"
                    role="progressbar"
                    aria-label={`${h.name} ilerleme`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progressPct}
                  >
                    <div className="quantity-bottom-bar__fill" style={{ width: `${progressPct}%` }} />
                  </div>
                )}

                {entry && (
                  <div className="entry-feedback" style={{ flexBasis: '100%', display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
                    <span
                      role={error ? 'alert' : 'status'}
                      aria-atomic="true"
                      className="mono"
                      style={{ fontSize: '12px', color: error ? 'var(--fg)' : 'var(--fg-muted)' }}
                    >
                      {entry.status === 'conflict'
                        ? `Başka bir cihazda değişti. Taslağın ${formatNumber(value)} ${h.unit || ''} olarak korunuyor. ${entry.error || ''}`
                        : entry.status === 'error'
                          ? `Kaydedilemedi. Taslağın korunuyor. ${entry.error || ''}`
                          : entry.status === 'saved'
                            ? 'Kaydedildi'
                            : 'Kaydediliyor…'}
                    </span>
                    {error && (
                      <Button variant="tertiary" size="sm" onClick={() => retryEntry?.(h.id, selectedDate)}>
                        {entry.status === 'conflict' ? 'Güncel kayıt üzerine taslağımı kaydet' : 'Yeniden dene'}
                      </Button>
                    )}
                    {entry.canUndo && (
                      <Button variant="tertiary" size="sm" onClick={() => undoEntry?.(h.id, selectedDate)}>
                        Son kaydı geri al
                      </Button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <div style={{ marginTop: 'var(--space-6)' }}>
        <DailyEngagement
          gamification={gamification}
          checkins={normalized}
        />
      </div>
    </section>
  );
}
