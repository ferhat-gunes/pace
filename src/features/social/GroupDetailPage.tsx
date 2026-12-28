import {
  Button,
  ConfirmationDialog,
  EmptyState,
  IconButton,
  SheetModal,
  SkeletonLoader,
  SurfaceCard,
  TextInput,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { useHabitStore } from '@/features/habits/store';
import { ApiClientError, type GroupDetailResponse, habitsApi, socialApi } from '@/lib/api';
import { formatShortDayTr, localDateIso } from '@shared/domain';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeft,
  BellRing,
  Check,
  Copy,
  LogOut,
  Plus,
  Settings,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

function isGroupCheckinDone(
  habit: GroupDetailResponse['habits'][number],
  checkin: GroupDetailResponse['checkins'][number] | undefined,
): boolean {
  if (!checkin) return false;
  if (habit.tracking === 'check') return checkin.value >= 1;
  if (habit.direction === 'at_most') return checkin.value <= habit.target;
  return checkin.value >= habit.target;
}

export function GroupDetailPage({ groupId }: { groupId: string }) {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const [detail, setDetail] = useState<GroupDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [pendingMemberAction, setPendingMemberAction] = useState<{
    type: 'transfer' | 'remove';
    userId: string;
    username: string;
  } | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await socialApi.getGroupDetail(groupId);
      setDetail(res);
      setEditName(res.group.name);
      setEditDesc(res.group.description);
    } catch {
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    void load();
  }, [load]);

  const today = localDateIso();

  const handleGenerateInvite = async () => {
    try {
      const res = await socialApi.createInvite({ type: 'group', groupId });
      setInviteUrl(`${window.location.origin}/invite/${res.token}`);
    } catch {
      toast.error('Davet bağlantısı oluşturulamadı.');
    }
  };

  const handleReaction = async (targetUserId: string, type: 'cheer' | 'nudge') => {
    try {
      await socialApi.sendReaction(groupId, {
        targetUserId,
        habitDate: today,
        reactionType: type,
        message: '',
      });
      toast.success(type === 'cheer' ? 'Alkış gönderildi.' : 'Nazik dürtme gönderildi.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Teşvik gönderilemedi.');
    }
  };

  const handleLeave = async () => {
    try {
      await socialApi.leaveGroup(groupId);
      await useHabitStore.getState().syncFromServer();
      toast.success('Gruptan ayrıldın.');
      void navigate({ to: '/social' });
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Gruptan ayrılınamadı.');
    }
  };

  const handleConfirmMemberAction = async () => {
    if (!pendingMemberAction) return;
    const action = pendingMemberAction;
    setPendingMemberAction(null);
    try {
      if (action.type === 'transfer') {
        await socialApi.transferGroup(groupId, action.userId);
        toast.success(`Yöneticilik @${action.username} kullanıcısına devredildi.`);
        setSettingsOpen(false);
      } else {
        await socialApi.removeGroupMember(groupId, action.userId);
        toast.success('Üye çıkarıldı.');
      }
      await load();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'İşlem tamamlanamadı.');
    }
  };

  if (loading) return <SkeletonLoader count={3} />;
  if (!detail) {
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" aria-hidden="true" />}
        title="Grup bulunamadı"
        description="Bu gruba erişimin olmayabilir."
        action={<Button onClick={() => void navigate({ to: '/social' })}>Sosyal'e Dön</Button>}
      />
    );
  }

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <IconButton label="Geri dön" onClick={() => void navigate({ to: '/social' })}>
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </IconButton>
          <div>
            <h1 className="text-[20px] font-bold text-[var(--text-primary)]">
              {detail.group.name}
            </h1>
            <p className="text-[12px] text-[var(--text-secondary)]">
              {detail.members.length} üye · {detail.habits.length} ortak alışkanlık
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <IconButton label="Üye davet et" onClick={() => void handleGenerateInvite()}>
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </IconButton>
          <IconButton label="Grup ayarları" onClick={() => setSettingsOpen(true)}>
            <Settings className="h-5 w-5" aria-hidden="true" />
          </IconButton>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
          Ortak Alışkanlıklar (Bugün)
        </h2>
        <Link to="/habits/new" search={{ groupId }}>
          <Button size="sm">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Gruba Ekle</span>
          </Button>
        </Link>
      </div>

      {detail.habits.length === 0 ? (
        <SurfaceCard padding="md">
          <p className="text-[13px] text-[var(--text-secondary)]">
            Bu grupta henüz ortak alışkanlık yok. İlk alışkanlığı ekleyebilirsin.
          </p>
        </SurfaceCard>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {detail.habits.map((h) => {
            const myCheckin = detail.checkins.find(
              (ck) => ck.habitId === h.id && ck.userId === user?.id && ck.habitDate === today,
            );
            const done = isGroupCheckinDone(h, myCheckin);
            return (
              <SurfaceCard
                key={h.id}
                padding="md"
                className="flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                    {h.name}
                  </div>
                  <div className="text-[12px] text-[var(--text-secondary)]">
                    {h.tracking === 'quantity' ? `${h.target} ${h.unit}` : 'Günlük'}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant={done ? 'primary' : 'secondary'}
                  onClick={async () => {
                    try {
                      const nextValue = done ? 0 : h.tracking === 'check' ? 1 : h.target;
                      await habitsApi.upsertCheckin(h.id, today, {
                        value: nextValue,
                        idempotencyKey: crypto.randomUUID(),
                        deleted: done,
                      });
                      await Promise.all([load(), useHabitStore.getState().syncFromServer()]);
                    } catch (err) {
                      toast.error(
                        err instanceof ApiClientError ? err.message : 'İşlem kaydedilemedi.',
                      );
                    }
                  }}
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{done ? 'Tamamlandı' : 'İşaretle'}</span>
                </Button>
              </SurfaceCard>
            );
          })}
        </div>
      )}

      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
          Haftalık Grup Matrisi
        </h2>
        <section aria-label="Haftalık grup tamamlama tablosu" className="overflow-x-auto">
          <table className="w-full min-w-[460px] border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                <th className="py-2 text-left font-medium">Üye</th>
                {detail.weekDays.map((d) => (
                  <th key={d} className="py-2 text-center font-medium">
                    {formatShortDayTr(d)}
                  </th>
                ))}
                <th className="py-2 text-right font-medium">Teşvik</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {detail.members.map((m) => {
                const isMe = m.userId === user?.id;
                const totalHabits = detail.habits.length;
                return (
                  <tr key={m.userId} className={isMe ? 'bg-[var(--accent-primary-soft)]/30' : ''}>
                    <td className="py-2.5 pr-2 font-semibold text-[var(--text-primary)]">
                      {isMe ? 'Ben' : `@${m.username ?? 'üye'}`}
                    </td>
                    {detail.weekDays.map((d) => {
                      const doneCount = detail.habits.filter((h) => {
                        const ck = detail.checkins.find(
                          (c) => c.userId === m.userId && c.habitDate === d && c.habitId === h.id,
                        );
                        return isGroupCheckinDone(h, ck);
                      }).length;
                      const allDone = totalHabits > 0 && doneCount >= totalHabits;
                      const partial = totalHabits > 1 && doneCount > 0 && doneCount < totalHabits;
                      return (
                        <td key={d} className="py-2.5 text-center">
                          <span
                            className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 font-mono-num text-[11px] font-semibold ${
                              allDone
                                ? 'bg-[var(--accent-primary)] text-[var(--on-accent-primary)]'
                                : partial
                                  ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                                  : 'bg-[var(--surface-subtle)] text-[var(--text-muted)]'
                            }`}
                          >
                            {allDone ? (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : partial ? (
                              `${doneCount}/${totalHabits}`
                            ) : (
                              '·'
                            )}
                          </span>
                        </td>
                      );
                    })}
                    <td className="py-2.5 text-right">
                      {!isMe && (
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleReaction(m.userId, 'cheer')}
                          >
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Alkış</span>
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void handleReaction(m.userId, 'nudge')}
                          >
                            <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Dürt</span>
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </SurfaceCard>

      <SheetModal
        open={Boolean(inviteUrl)}
        onOpenChange={(open) => !open && setInviteUrl(null)}
        title="Gruba Davet Et"
        description="Bağlantı 7 gün boyunca geçerlidir."
      >
        <div className="flex flex-col gap-3">
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono-num text-[12px] break-all">
            {inviteUrl}
          </div>
          <Button
            onClick={async () => {
              if (!inviteUrl) return;
              if (!navigator.clipboard) {
                toast.info('Bağlantıyı manuel kopyalayabilirsin.');
                return;
              }
              await navigator.clipboard.writeText(inviteUrl);
              toast.success('Davet bağlantısı kopyalandı.');
            }}
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            <span>Bağlantıyı Kopyala</span>
          </Button>
        </div>
      </SheetModal>

      <SheetModal
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        title="Grup Ayarları"
        description={detail.group.name}
      >
        <div className="flex flex-col gap-3">
          {detail.myRole === 'owner' && (
            <div className="flex flex-col gap-2 border-b border-[var(--border-subtle)] pb-3">
              <TextInput
                label="Grup Adı"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
              />
              <Button
                size="sm"
                onClick={async () => {
                  try {
                    await socialApi.updateGroup(groupId, { name: editName, description: editDesc });
                    toast.success('Grup güncellendi.');
                    setSettingsOpen(false);
                    await load();
                  } catch (err) {
                    toast.error(err instanceof ApiClientError ? err.message : 'Güncellenemedi.');
                  }
                }}
              >
                Grup Adını Kaydet
              </Button>
            </div>
          )}

          {detail.myRole === 'owner' && detail.members.length > 1 && (
            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-[var(--text-secondary)]">
                Üye Yönetimi
              </span>
              {detail.members
                .filter((m) => m.userId !== user?.id)
                .map((m) => (
                  <div key={m.userId} className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium text-[var(--text-primary)]">
                      @{m.username ?? 'üye'}
                    </span>
                    <div className="flex gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setPendingMemberAction({
                            type: 'transfer',
                            userId: m.userId,
                            username: m.username ?? 'üye',
                          })
                        }
                      >
                        Devret
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() =>
                          setPendingMemberAction({
                            type: 'remove',
                            userId: m.userId,
                            username: m.username ?? 'üye',
                          })
                        }
                      >
                        Çıkar
                      </Button>
                    </div>
                  </div>
                ))}
            </div>
          )}

          {detail.myRole === 'owner' && detail.members.length > 1 ? (
            <p className="text-[14px] text-[var(--text-secondary)]">
              Gruptan ayrılmadan önce sahipliği başka bir üyeye devret.
            </p>
          ) : (
            <Button
              variant="danger"
              onClick={() => {
                setSettingsOpen(false);
                setConfirmLeave(true);
              }}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Gruptan Ayrıl</span>
            </Button>
          )}
        </div>
      </SheetModal>

      <ConfirmationDialog
        open={confirmLeave}
        onOpenChange={setConfirmLeave}
        title="Gruptan ayrıl?"
        description="Gruptan ayrıldığında ortak alışkanlık matrisinden çıkarılırsın."
        confirmLabel="Ayrıl"
        destructive
        onConfirm={() => void handleLeave()}
      />

      <ConfirmationDialog
        open={Boolean(pendingMemberAction)}
        onOpenChange={(open) => !open && setPendingMemberAction(null)}
        title={
          pendingMemberAction?.type === 'transfer' ? 'Yöneticiliği devret?' : 'Üyeyi gruptan çıkar?'
        }
        description={
          pendingMemberAction?.type === 'transfer'
            ? `@${pendingMemberAction.username} kullanıcısına grup yöneticiliği devredilecek.`
            : `@${pendingMemberAction?.username} gruptan çıkarılacak.`
        }
        confirmLabel={pendingMemberAction?.type === 'transfer' ? 'Devret' : 'Çıkar'}
        destructive={pendingMemberAction?.type === 'remove'}
        onConfirm={() => void handleConfirmMemberAction()}
      />
    </div>
  );
}
