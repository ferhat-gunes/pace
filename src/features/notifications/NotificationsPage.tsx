import { Button, EmptyState, IconButton, SkeletonLoader, SurfaceCard } from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { type NotificationItem, notificationsApi } from '@/lib/api';
import { localDateIso } from '@shared/domain';
import { useNavigate } from '@tanstack/react-router';
import { ArrowLeft, Bell, CheckCheck, Sparkles, UserPlus, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

function groupLabel(createdAt: string): 'BUGÜN' | 'DÜN' | 'DAHA ÖNCE' {
  const today = localDateIso();
  const datePart = createdAt.slice(0, 10);
  if (datePart === today) return 'BUGÜN';
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  if (datePart === localDateIso(yesterdayDate)) return 'DÜN';
  return 'DAHA ÖNCE';
}

export function NotificationsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await notificationsApi.list();
      setItems(res.notifications);
    } catch {
      // ignore offline
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReadAll = async () => {
    if (!user) return;
    await notificationsApi.readAll().catch(() => {});
    setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })));
    toast.success('Tüm bildirimler okundu işaretlendi.');
  };

  const groups: Array<'BUGÜN' | 'DÜN' | 'DAHA ÖNCE'> = ['BUGÜN', 'DÜN', 'DAHA ÖNCE'];

  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <IconButton label="Geri dön" onClick={() => void navigate({ to: '/' })}>
            <ArrowLeft className="h-5 w-5" aria-hidden="true" />
          </IconButton>
          <h1 className="text-[20px] font-bold text-[var(--text-primary)]">Bildirimler</h1>
        </div>
        {items.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => void handleReadAll()}>
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            <span>Tümünü Okundu İşaretle</span>
          </Button>
        )}
      </div>

      {loading ? (
        <SkeletonLoader count={3} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" aria-hidden="true" />}
          title="Şimdilik yeni bir bildirimin yok."
          description="Günlük hatırlatmaların, arkadaşlık isteklerin ve grup teşviklerin burada gruplanır."
        />
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map((grp) => {
            const list = items.filter((i) => groupLabel(i.createdAt) === grp);
            if (list.length === 0) return null;
            return (
              <div key={grp} className="flex flex-col gap-2">
                <h2 className="px-1 text-[11px] font-semibold tracking-wider text-[var(--text-muted)]">
                  {grp}
                </h2>
                <SurfaceCard
                  padding="sm"
                  className="flex flex-col divide-y divide-[var(--border-subtle)]"
                >
                  {list.map((n) => {
                    const msg = String(n.payload.message ?? 'Yeni bildirim');
                    const Icon =
                      n.type === 'friend_request'
                        ? UserPlus
                        : n.type === 'reaction'
                          ? Sparkles
                          : n.type === 'group_invite'
                            ? Users
                            : Bell;
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          if (typeof n.payload.groupId === 'string') {
                            void navigate({
                              to: '/social/groups/$groupId',
                              params: { groupId: n.payload.groupId },
                            });
                          } else if (n.type === 'friend_request') {
                            void navigate({ to: '/social' });
                          }
                        }}
                        className="flex items-start gap-3 rounded-[var(--radius-md)] px-3 py-3 text-left hover:bg-[var(--surface-subtle)] cursor-pointer"
                      >
                        <div className="relative mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--surface-subtle)] text-[var(--accent-primary)]">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                          {!n.readAt && (
                            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[var(--accent-streak)]" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-medium text-[var(--text-primary)]">
                            {msg}
                          </p>
                          <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                            {n.createdAt.slice(11, 16)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </SurfaceCard>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
