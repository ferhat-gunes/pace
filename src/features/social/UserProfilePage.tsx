import {
  Button,
  ConfirmationDialog,
  EmptyState,
  IconButton,
  InlineBanner,
  SkeletonLoader,
  SurfaceCard,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { ApiClientError, socialApi } from '@/lib/api';
import { useNavigate } from '@tanstack/react-router';
import { ArrowLeft, Ban, UserMinus, UserPlus, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';

export function UserProfilePage({ username }: { username: string }) {
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.user);
  const [profile, setProfile] = useState<{
    id: string;
    username: string | null;
    displayName: string;
    isFriend: boolean;
    friendshipStatus: string;
    isPrivate: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [confirmRemoveFriend, setConfirmRemoveFriend] = useState(false);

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

  const isSelf = currentUser?.id === profile.id;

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

        {!isSelf && (
          <div className="flex flex-wrap gap-2">
            {profile.isFriend ? (
              <Button variant="secondary" onClick={() => setConfirmRemoveFriend(true)}>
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
                    toast.error(
                      err instanceof ApiClientError ? err.message : 'İstek gönderilemedi.',
                    );
                  }
                }}
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Arkadaş Ekle</span>
              </Button>
            )}

            <Button variant="danger" onClick={() => setConfirmBlock(true)}>
              <Ban className="h-4 w-4" aria-hidden="true" />
              <span>Engelle</span>
            </Button>
          </div>
        )}
      </SurfaceCard>

      <ConfirmationDialog
        open={confirmRemoveFriend}
        onOpenChange={setConfirmRemoveFriend}
        title="Arkadaşlıktan çıkar?"
        description={`@${profile.username ?? 'kullanıcı'} arkadaş listenden çıkarılacak.`}
        confirmLabel="Çıkar"
        destructive
        onConfirm={async () => {
          try {
            await socialApi.removeFriend(profile.id);
            toast.success('Arkadaşlıktan çıkarıldı.');
            await load();
          } catch (err) {
            toast.error(err instanceof ApiClientError ? err.message : 'İşlem tamamlanamadı.');
          }
        }}
      />

      <ConfirmationDialog
        open={confirmBlock}
        onOpenChange={setConfirmBlock}
        title="Kullanıcıyı engelle?"
        description="Engellenen kullanıcı seninle arkadaşlık veya grup etkileşimi kuramaz."
        confirmLabel="Engelle"
        destructive
        onConfirm={async () => {
          try {
            await socialApi.blockUser(profile.id);
            toast.success('Kullanıcı engellendi.');
            void navigate({ to: '/social' });
          } catch (err) {
            toast.error(err instanceof ApiClientError ? err.message : 'Kullanıcı engellenemedi.');
          }
        }}
      />
    </div>
  );
}
