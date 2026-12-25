import {
  Button,
  ConfirmationDialog,
  EmptyState,
  IconButton,
  InlineBanner,
  SegmentedControl,
  SheetModal,
  SkeletonLoader,
  SurfaceCard,
  TextInput,
  Textarea,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import {
  ApiClientError,
  type GroupDetailResponse,
  type GroupSummary,
  habitsApi,
  socialApi,
} from '@/lib/api';
import { zodResolver } from '@hookform/resolvers/zod';
import { formatShortDayTr, localDateIso } from '@shared/domain';
import { type CreateGroupInput, createGroupSchema, usernameSchema } from '@shared/schemas';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeft,
  Ban,
  Check,
  Copy,
  LogOut,
  Plus,
  Search,
  Settings,
  Share2,
  Sparkles,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';

export function SocialPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);

  const [tab, setTab] = useState<'groups' | 'friends'>('groups');
  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [friends, setFriends] = useState<
    Array<{ id: string; username: string | null; displayName: string }>
  >([]);
  const [incoming, setIncoming] = useState<
    Array<{ requestId: string; userId: string; username: string | null; displayName: string }>
  >([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{ id: string; username: string | null; displayName: string }>
  >([]);
  const [loading, setLoading] = useState(false);

  const [handleInput, setHandleInput] = useState('');
  const [handleError, setHandleError] = useState<string | null>(null);

  const loadSocial = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [gRes, fRes] = await Promise.all([socialApi.getGroups(), socialApi.getFriends()]);
      setGroups(gRes.groups);
      setFriends(fRes.friends);
      setIncoming(fRes.incoming);
    } catch {
      // ignore offline
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadSocial();
  }, [loadSocial]);

  useEffect(() => {
    if (!user || searchQuery.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(() => {
      void socialApi
        .searchUsers(searchQuery)
        .then((res) => setSearchResults(res.users))
        .catch(() => {});
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, user]);

  const handleSaveUsername = async () => {
    const parsed = usernameSchema.safeParse(handleInput);
    if (!parsed.success) {
      setHandleError(parsed.error.issues[0]?.message ?? 'Geçersiz kullanıcı adı.');
      return;
    }
    setHandleError(null);
    try {
      const res = await socialApi.updateProfile({ username: parsed.data });
      setUser(res.user);
      toast.success(`@${res.user.username} kaydedildi.`);
    } catch (err) {
      setHandleError(err instanceof ApiClientError ? err.message : 'Kaydedilemedi.');
    }
  };

  const handleShareFriendInvite = async () => {
    try {
      const { token } = await socialApi.createInvite({ type: 'friend' });
      const url = `${window.location.origin}/invite/${token}`;
      if (navigator.share) {
        await navigator.share({ title: 'PACE Arkadaşlık Daveti', url });
      } else {
        await navigator.clipboard?.writeText(url);
        toast.success('Davet bağlantısı kopyalandı.');
      }
    } catch {
      toast.error('Davet bağlantısı oluşturulamadı.');
    }
  };

  if (!user) {
    return (
      <div className="flex flex-col gap-5">
        <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">Sosyal</h1>
        <InlineBanner
          tone="info"
          action={
            <Link to="/auth">
              <Button size="sm">Giriş Yap</Button>
            </Link>
          }
        >
          Arkadaş eklemek ve küçük hesap verebilirlik gruplarına katılmak için oturum açmalısın.
        </InlineBanner>
        <EmptyState
          icon={<Users className="h-6 w-6" aria-hidden="true" />}
          title="Ortak alışkanlıklar seni bekliyor"
          description="3–6 kişilik gruplarla günlük tutarlılığını arkadaşlarınla paylaşabilirsin."
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-[24px] font-bold tracking-tight text-[var(--text-primary)]">Sosyal</h1>
        {tab === 'groups' && user.username && (
          <Link to="/social/groups/new">
            <Button size="sm">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Yeni Grup</span>
            </Button>
          </Link>
        )}
      </div>

      {!user.username && (
        <SurfaceCard padding="lg" className="flex flex-col gap-3 border-[var(--accent-primary)]/40">
          <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
            Önce @kullaniciadi belirle
          </h2>
          <p className="text-[13px] text-[var(--text-secondary)]">
            E-postanı gizli tutmak ve davetlerde görünmek için benzersiz bir kullanıcı adı seç.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
            <div className="flex-1">
              <TextInput
                label="Kullanıcı Adı"
                placeholder="ornek_isim"
                value={handleInput}
                error={handleError ?? undefined}
                onChange={(e) => setHandleInput(e.target.value)}
              />
            </div>
            <Button className="sm:mt-[27px]" onClick={() => void handleSaveUsername()}>
              Kaydet
            </Button>
          </div>
        </SurfaceCard>
      )}

      <SegmentedControl<'groups' | 'friends'>
        ariaLabel="Sosyal sekmesi"
        fullWidth
        value={tab}
        onChange={setTab}
        options={[
          { value: 'groups', label: 'Gruplar' },
          { value: 'friends', label: `Arkadaşlar (${friends.length})` },
        ]}
      />

      {loading ? (
        <SkeletonLoader count={3} />
      ) : tab === 'groups' ? (
        groups.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" aria-hidden="true" />}
            title="Henüz grubun yok"
            description="Ortak alışkanlık takibi için ilk grubunu kurabilir veya davet bağlantısıyla katılabilirsin."
            action={
              <Link to="/social/groups/new">
                <Button>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Yeni Grup Oluştur</span>
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="flex flex-col gap-3">
            {groups.map((g) => (
              <SurfaceCard key={g.id} padding="md" className="hover-lift">
                <Link
                  to="/social/groups/$groupId"
                  params={{ groupId: g.id }}
                  className="flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <h3 className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
                      {g.name}
                    </h3>
                    <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                      {g.memberCount} üye · {g.habitCount} ortak alışkanlık
                    </p>
                  </div>
                  <span className="rounded-[var(--radius-sm)] bg-[var(--surface-subtle)] px-2 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">
                    {g.myRole === 'owner' ? 'Yönetici' : 'Üye'}
                  </span>
                </Link>
              </SurfaceCard>
            ))}
          </div>
        )
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-[42px] h-4 w-4 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <TextInput
                label="Kullanıcı adı ara"
                placeholder="@kullaniciadi"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <Button variant="secondary" onClick={() => void handleShareFriendInvite()}>
              <Share2 className="h-4 w-4" aria-hidden="true" />
              <span>Davet Bağlantısı Paylaş</span>
            </Button>
          </div>

          {searchResults.length > 0 && (
            <SurfaceCard
              padding="sm"
              className="flex flex-col divide-y divide-[var(--border-subtle)]"
            >
              {searchResults.map((u) => (
                <div key={u.id} className="flex items-center justify-between px-2 py-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      u.username &&
                      void navigate({ to: '/users/$username', params: { username: u.username } })
                    }
                    className="text-left cursor-pointer"
                  >
                    <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                      @{u.username}
                    </div>
                    {u.displayName && (
                      <div className="text-[12px] text-[var(--text-muted)]">{u.displayName}</div>
                    )}
                  </button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      try {
                        await socialApi.sendFriendRequest(u.id);
                        toast.success(`@${u.username} kullanıcısına istek gönderildi.`);
                      } catch (err) {
                        toast.error(
                          err instanceof ApiClientError ? err.message : 'İstek gönderilemedi.',
                        );
                      }
                    }}
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Ekle</span>
                  </Button>
                </div>
              ))}
            </SurfaceCard>
          )}

          {incoming.length > 0 && (
            <SurfaceCard padding="md" className="flex flex-col gap-2">
              <h2 className="text-[13px] font-semibold text-[var(--text-secondary)]">
                Gelen İstekler ({incoming.length})
              </h2>
              {incoming.map((req) => (
                <div key={req.requestId} className="flex items-center justify-between py-1.5">
                  <span className="text-[14px] font-semibold text-[var(--text-primary)]">
                    @{req.username ?? 'kullanıcı'}
                  </span>
                  <div className="flex gap-1.5">
                    <Button
                      size="sm"
                      onClick={async () => {
                        await socialApi.respondFriendRequest(req.requestId, 'accept');
                        toast.success('Arkadaş eklendi.');
                        await loadSocial();
                      }}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Kabul</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await socialApi.respondFriendRequest(req.requestId, 'decline');
                        await loadSocial();
                      }}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ))}
            </SurfaceCard>
          )}

          {friends.length === 0 ? (
            <EmptyState
              icon={<Users className="h-6 w-6" aria-hidden="true" />}
              title="Henüz arkadaşın yok"
              description="@kullaniciadi arayarak veya davet bağlantısı paylaşarak arkadaş ekleyebilirsin."
            />
          ) : (
            <SurfaceCard
              padding="sm"
              className="flex flex-col divide-y divide-[var(--border-subtle)]"
            >
              {friends.map((f) => (
                <Link
                  key={f.id}
                  to="/users/$username"
                  params={{ username: f.username ?? f.id }}
                  className="flex items-center justify-between px-3 py-3 hover:bg-[var(--surface-subtle)] rounded-[var(--radius-md)]"
                >
                  <div>
                    <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                      @{f.username ?? 'kullanıcı'}
                    </div>
                    {f.displayName && (
                      <div className="text-[12px] text-[var(--text-muted)]">{f.displayName}</div>
                    )}
                  </div>
                </Link>
              ))}
            </SurfaceCard>
          )}
        </div>
      )}
    </div>
  );
}

export function GroupNewPage() {
  const navigate = useNavigate();
  const form = useForm<z.input<typeof createGroupSchema>, unknown, CreateGroupInput>({
    resolver: zodResolver(createGroupSchema),
    defaultValues: { name: '', description: '' },
  });

  const onSubmit = form.handleSubmit(async (data) => {
    try {
      const res = await socialApi.createGroup(data);
      toast.success('Grup oluşturuldu.');
      void navigate({ to: '/social/groups/$groupId', params: { groupId: res.id } });
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Grup oluşturulamadı.');
    }
  });

  return (
    <div className="mx-auto flex max-w-[520px] flex-col gap-5">
      <div className="flex items-center gap-2">
        <IconButton label="Geri dön" onClick={() => void navigate({ to: '/social' })}>
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </IconButton>
        <h1 className="text-[20px] font-bold text-[var(--text-primary)]">Yeni Grup Oluştur</h1>
      </div>

      <form onSubmit={onSubmit} noValidate>
        <SurfaceCard padding="lg" className="flex flex-col gap-4">
          <TextInput
            label="Grup Adı"
            placeholder="Örn. Sabah Okuma Grubu"
            error={form.formState.errors.name?.message}
            {...form.register('name')}
          />
          <Textarea
            label="Kısa Açıklama (İsteğe bağlı)"
            placeholder="Grubun amacı..."
            error={form.formState.errors.description?.message}
            {...form.register('description')}
          />
          <Button type="submit" size="lg" loading={form.formState.isSubmitting}>
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>Grubu Oluştur</span>
          </Button>
        </SurfaceCard>
      </form>
    </div>
  );
}

export function GroupDetailPage({ groupId }: { groupId: string }) {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const [detail, setDetail] = useState<GroupDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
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
      const url = `${window.location.origin}/invite/${res.token}`;
      setInviteUrl(url);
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
      toast.success('Gruptan ayrıldın.');
      void navigate({ to: '/social' });
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Gruptan ayrılınamadı.');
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
            const done = Boolean(myCheckin && myCheckin.value > 0);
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
                    await habitsApi.upsertCheckin(h.id, today, {
                      value: done ? 0 : h.target || 1,
                      idempotencyKey: crypto.randomUUID(),
                      deleted: done,
                    });
                    await load();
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
                      const doneCount = detail.checkins.filter(
                        (ck) => ck.userId === m.userId && ck.habitDate === d,
                      ).length;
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
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => void handleReaction(m.userId, 'cheer')}
                        >
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Alkış</span>
                        </Button>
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
              await navigator.clipboard?.writeText(inviteUrl);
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
                        onClick={async () => {
                          await socialApi.transferGroup(groupId, m.userId);
                          toast.success(
                            `Yöneticilik @${m.username ?? 'üye'} kullanıcısına devredildi.`,
                          );
                          setSettingsOpen(false);
                          await load();
                        }}
                      >
                        Devret
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={async () => {
                          await socialApi.removeGroupMember(groupId, m.userId);
                          toast.success('Üye çıkarıldı.');
                          await load();
                        }}
                      >
                        Çıkar
                      </Button>
                    </div>
                  </div>
                ))}
            </div>
          )}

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
    </div>
  );
}

export function UserProfilePage({ username }: { username: string }) {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<{
    id: string;
    username: string | null;
    displayName: string;
    isFriend: boolean;
    friendshipStatus: string;
    isPrivate: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await socialApi.getUserProfile(username);
      setProfile(res.profile);
    } catch {
      setProfile(null);
    } finally {
      setLoading(false);
    }
  }, [username]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <SkeletonLoader count={2} />;
  if (!profile) {
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" aria-hidden="true" />}
        title="Profil bulunamadı"
        description="Bu kullanıcı mevcut değil veya profili gizli."
        action={<Button onClick={() => void navigate({ to: '/social' })}>Geri Dön</Button>}
      />
    );
  }

  return (
    <div className="mx-auto flex max-w-[520px] flex-col gap-5">
      <div className="flex items-center gap-2">
        <IconButton label="Geri dön" onClick={() => void navigate({ to: '/social' })}>
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </IconButton>
        <h1 className="text-[20px] font-bold text-[var(--text-primary)]">@{profile.username}</h1>
      </div>

      <SurfaceCard padding="lg" className="flex flex-col gap-4">
        <div>
          <div className="text-[18px] font-bold text-[var(--text-primary)]">
            {profile.displayName || `@${profile.username}`}
          </div>
          <div className="text-[13px] text-[var(--text-secondary)]">@{profile.username}</div>
        </div>

        {profile.isPrivate ? (
          <InlineBanner tone="info">Bu kullanıcının profili gizli.</InlineBanner>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {profile.isFriend ? (
            <Button
              variant="secondary"
              onClick={async () => {
                await socialApi.removeFriend(profile.id);
                toast.success('Arkadaşlıktan çıkarıldı.');
                await load();
              }}
            >
              <UserMinus className="h-4 w-4" aria-hidden="true" />
              <span>Arkadaşlıktan Çıkar</span>
            </Button>
          ) : profile.friendshipStatus === 'pending' ? (
            <Button variant="secondary" disabled>
              İstek Gönderildi
            </Button>
          ) : (
            <Button
              onClick={async () => {
                try {
                  await socialApi.sendFriendRequest(profile.id);
                  toast.success('Arkadaşlık isteği gönderildi.');
                  await load();
                } catch (err) {
                  toast.error(err instanceof ApiClientError ? err.message : 'İstek gönderilemedi.');
                }
              }}
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Arkadaş Ekle</span>
            </Button>
          )}

          <Button
            variant="danger"
            onClick={async () => {
              await socialApi.blockUser(profile.id);
              toast.success('Kullanıcı engellendi.');
              void navigate({ to: '/social' });
            }}
          >
            <Ban className="h-4 w-4" aria-hidden="true" />
            <span>Engelle</span>
          </Button>
        </div>
      </SurfaceCard>
    </div>
  );
}

export function InvitePreviewPage({ token }: { token: string }) {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const [invite, setInvite] = useState<{
    token: string;
    type: 'group' | 'friend';
    inviterUsername: string | null;
    inviterDisplayName: string;
    group: { id: string; name: string; memberCount: number } | null;
    expiresAt: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    socialApi
      .previewInvite(token)
      .then((res) => {
        setInvite(res.invite);
        setErrorMsg(null);
      })
      .catch((err) => {
        setErrorMsg(
          err instanceof ApiClientError ? err.message : 'Bu davet bağlantısı artık geçerli değil.',
        );
      })
      .finally(() => setLoading(false));
  }, [token]);

  const handleRespond = async (action: 'accept' | 'decline') => {
    if (!user) {
      void navigate({ to: '/auth', search: { redirect: `/invite/${token}` } });
      return;
    }
    try {
      const res = await socialApi.respondInvite(token, action);
      if (action === 'decline') {
        toast.info('Davet reddedildi.');
        void navigate({ to: '/social' });
      } else if (res.groupId) {
        toast.success('Gruba katıldın.');
        void navigate({ to: '/social/groups/$groupId', params: { groupId: res.groupId } });
      } else {
        toast.success('Arkadaşlık isteği kabul edildi.');
        void navigate({ to: '/social' });
      }
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'İşlem tamamlanamadı.');
    }
  };

  if (loading) return <SkeletonLoader count={2} />;
  if (errorMsg || !invite) {
    return (
      <div className="mx-auto max-w-[460px] py-6">
        <EmptyState
          icon={<Users className="h-6 w-6" aria-hidden="true" />}
          title="Davet Geçersiz"
          description={errorMsg ?? 'Bu davet bağlantısı artık geçerli değil.'}
          action={<Button onClick={() => void navigate({ to: '/' })}>Ana Sayfaya Dön</Button>}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[460px] flex-col gap-5 py-6">
      <h1 className="text-[22px] font-bold text-[var(--text-primary)]">
        {invite.type === 'group' ? 'Grup Daveti' : 'Arkadaşlık Daveti'}
      </h1>
      <SurfaceCard padding="lg" className="flex flex-col gap-4">
        <p className="text-[14px] text-[var(--text-secondary)]">
          <strong>@{invite.inviterUsername ?? 'kullanıcı'}</strong> seni{' '}
          {invite.type === 'group' && invite.group
            ? `"${invite.group.name}" (${invite.group.memberCount} üye) grubuna`
            : 'arkadaş olarak eklemeye'}{' '}
          davet ediyor.
        </p>

        <div className="flex gap-2.5">
          <Button className="flex-1" onClick={() => void handleRespond('accept')}>
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{user ? 'Katıl / Kabul Et' : 'Giriş Yap ve Katıl'}</span>
          </Button>
          <Button variant="secondary" onClick={() => void handleRespond('decline')}>
            <X className="h-4 w-4" aria-hidden="true" />
            <span>Reddet</span>
          </Button>
        </div>
      </SurfaceCard>
    </div>
  );
}
