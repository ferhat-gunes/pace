import {
  Button,
  EmptyState,
  SegmentedControl,
  SkeletonLoader,
  SurfaceCard,
  TextInput,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { ApiClientError, type GroupSummary, socialApi } from '@/lib/api';
import { Link, useNavigate } from '@tanstack/react-router';
import { Check, ChevronRight, Plus, Search, Share2, UserPlus, Users, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

export function SocialPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const authInitialized = useAuthStore((s) => s.initialized);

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
  const [searchSettled, setSearchSettled] = useState(false);
  const [loading, setLoading] = useState(true);
  const searchSeqRef = useRef(0);

  const loadSocial = useCallback(async () => {
    if (!user) {
      setGroups([]);
      setFriends([]);
      setIncoming([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [groupsRes, friendsRes] = await Promise.all([
        socialApi.getGroups(),
        socialApi.getFriends(),
      ]);
      setGroups(groupsRes.groups);
      setFriends(friendsRes.friends);
      setIncoming(friendsRes.incoming);
    } catch {
      toast.error('Sosyal veriler yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authInitialized) return;
    void loadSocial();
  }, [authInitialized, loadSocial]);

  useEffect(() => {
    const trimmed = searchQuery.trim().replace(/^@/, '');
    if (!user || trimmed.length < 2) {
      searchSeqRef.current += 1;
      setSearchResults([]);
      setSearchSettled(false);
      return;
    }
    const seq = ++searchSeqRef.current;
    setSearchSettled(false);
    const timer = window.setTimeout(() => {
      socialApi
        .searchUsers(trimmed)
        .then((res) => {
          if (searchSeqRef.current === seq) {
            setSearchResults(res.users);
            setSearchSettled(true);
          }
        })
        .catch(() => {
          if (searchSeqRef.current === seq) {
            setSearchResults([]);
            setSearchSettled(true);
          }
        });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery, user]);

  const handleShareFriendInvite = async () => {
    try {
      const res = await socialApi.createInvite({ type: 'friend' });
      const url = `${window.location.origin}/invite/${res.token}`;
      if (navigator.share) {
        try {
          await navigator.share({ title: 'PACE Arkadaşlık Daveti', url });
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
        }
      }
      if (!navigator.clipboard) {
        toast.info(url);
        return;
      }
      await navigator.clipboard.writeText(url);
      toast.success('Davet bağlantısı kopyalandı.');
    } catch {
      toast.error('Davet bağlantısı oluşturulamadı.');
    }
  };

  if (!authInitialized || (user && loading)) {
    return (
      <div className="mx-auto flex max-w-[720px] flex-col gap-4">
        <SkeletonLoader count={3} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-[520px] py-6">
        <EmptyState
          icon={<Users className="h-6 w-6" aria-hidden="true" />}
          title="Sosyal özellikler için giriş yap"
          description="Arkadaş eklemek, ortak alışkanlık grupları kurmak ve nazik teşvik göndermek için ücretsiz hesap oluşturabilirsin."
          action={
            <Button onClick={() => void navigate({ to: '/auth' })}>Giriş Yap / Kayıt Ol</Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
            Sosyal
          </h1>
          <p className="text-[14px] text-[var(--text-secondary)]">Ortak gruplar ve arkadaşlıklar</p>
        </div>
        {tab === 'groups' && (
          <Link to="/social/groups/new">
            <Button size="sm">
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Yeni Grup</span>
            </Button>
          </Link>
        )}
      </div>

      <SegmentedControl<'groups' | 'friends'>
        ariaLabel="Sosyal görünüm"
        fullWidth
        value={tab}
        onChange={setTab}
        options={[
          { value: 'groups', label: `Gruplar (${groups.length})` },
          {
            value: 'friends',
            label: incoming.length > 0 ? `Arkadaşlar (${incoming.length} istek)` : 'Arkadaşlar',
          },
        ]}
      />

      {tab === 'groups' ? (
        groups.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" aria-hidden="true" />}
            title="Henüz bir gruba üye değilsin"
            description="Arkadaşlarınla ortak bir alışkanlık grubu kurarak haftalık ilerlemeyi birlikte takip edebilirsin."
            action={
              <Link to="/social/groups/new">
                <Button>İlk Grubu Kur</Button>
              </Link>
            }
          />
        ) : (
          <div className="flex flex-col gap-3">
            {groups.map((g) => (
              <Link
                key={g.id}
                to="/social/groups/$groupId"
                params={{ groupId: g.id }}
                className="block"
              >
                <SurfaceCard
                  padding="md"
                  className="flex items-center justify-between gap-3 transition-colors hover:bg-[var(--surface-subtle)]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
                      {g.name}
                    </div>
                    <div className="text-[12px] text-[var(--text-secondary)]">
                      {g.memberCount} üye · {g.myRole === 'owner' ? 'Yönetici' : 'Üye'}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                </SurfaceCard>
              </Link>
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
                aria-label="Kullanıcı adı ara"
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

          {searchSettled && searchResults.length === 0 && (
            <EmptyState
              icon={<Search className="h-6 w-6" aria-hidden="true" />}
              title="Sonuç yok"
              description="Davet bağlantısı paylaşarak da arkadaş ekleyebilirsin."
            />
          )}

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
                        try {
                          await socialApi.respondFriendRequest(req.requestId, 'accept');
                          toast.success('Arkadaş eklendi.');
                          await loadSocial();
                        } catch (err) {
                          toast.error(
                            err instanceof ApiClientError ? err.message : 'İstek yanıtlanamadı.',
                          );
                        }
                      }}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Kabul</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="İsteği reddet"
                      onClick={async () => {
                        try {
                          await socialApi.respondFriendRequest(req.requestId, 'decline');
                          await loadSocial();
                        } catch (err) {
                          toast.error(
                            err instanceof ApiClientError ? err.message : 'İstek yanıtlanamadı.',
                          );
                        }
                      }}
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Reddet</span>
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
