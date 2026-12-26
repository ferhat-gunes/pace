import { Button, EmptyState, SkeletonLoader, SurfaceCard } from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { useHabitStore } from '@/features/habits/store';
import { ApiClientError, socialApi } from '@/lib/api';
import { useNavigate } from '@tanstack/react-router';
import { Check, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

export function InvitePreviewPage({ token }: { token: string }) {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const authInitialized = useAuthStore((s) => s.initialized);
  const [invite, setInvite] = useState<{
    token: string;
    type: 'group' | 'friend';
    inviterUsername: string | null;
    inviterDisplayName: string;
    group: { id: string; name: string; memberCount: number } | null;
    alreadyMember?: boolean;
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
      if (action === 'decline') {
        void navigate({ to: '/' });
        return;
      }
      sessionStorage.setItem('pace:pending_invite_token', token);
      void navigate({ to: '/auth', search: { redirect: `/invite/${token}` } });
      return;
    }
    try {
      const res = await socialApi.respondInvite(token, action);
      if (action === 'decline') {
        toast.info('Davet reddedildi.');
        void navigate({ to: '/social' });
      } else if (res.groupId) {
        await useHabitStore.getState().syncFromServer();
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

  if (loading || !authInitialized) return <SkeletonLoader count={2} />;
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
          {user && invite.alreadyMember && invite.group ? (
            <Button
              className="flex-1"
              onClick={() => {
                const gid = invite.group?.id;
                if (gid) {
                  void navigate({
                    to: '/social/groups/$groupId',
                    params: { groupId: gid },
                  });
                }
              }}
            >
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>Zaten bu gruptasın · Gruba Git</span>
            </Button>
          ) : (
            <>
              <Button className="flex-1" onClick={() => void handleRespond('accept')}>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>{user ? 'Katıl / Kabul Et' : 'Giriş Yap ve Katıl'}</span>
              </Button>
              <Button variant="secondary" onClick={() => void handleRespond('decline')}>
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Reddet</span>
              </Button>
            </>
          )}
        </div>
      </SurfaceCard>
    </div>
  );
}
