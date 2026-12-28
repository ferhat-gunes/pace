import {
  Button,
  ErrorState,
  InlineBanner,
  SegmentedControl,
  SkeletonLoader,
  SurfaceCard,
  buttonClasses,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { ApiClientError, socialApi } from '@/lib/api';
import { Link } from '@tanstack/react-router';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from './SettingsHeader';

interface BlockedUserItem {
  id: string;
  username: string | null;
  displayName: string;
}

export function PrivacySettingsPage() {
  const user = useAuthStore((s) => s.user);
  const authInitialized = useAuthStore((s) => s.initialized);
  const [loading, setLoading] = useState(Boolean(user));
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [profileVisibility, setProfileVisibility] = useState<'friends' | 'private'>('friends');
  const [allowFriendRequests, setAllowFriendRequests] = useState<'everyone' | 'nobody'>('everyone');
  const [allowGroupInvites, setAllowGroupInvites] = useState<'everyone' | 'friends' | 'nobody'>(
    'everyone',
  );
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserItem[]>([]);
  const [unblockingId, setUnblockingId] = useState<string | null>(null);

  const loadPrivacy = useCallback(async () => {
    if (!authInitialized || !user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setFetchError(null);
    try {
      const res = await socialApi.getPrivacy();
      setProfileVisibility(res.profileVisibility);
      setAllowFriendRequests(res.allowFriendRequests);
      setAllowGroupInvites(res.allowGroupInvites);
      setBlockedUsers(
        res.blockedUsers ??
          res.blockedUserIds.map((id) => ({ id, username: null, displayName: '' })),
      );
    } catch (err) {
      setFetchError(err instanceof ApiClientError ? err.message : 'Gizlilik ayarları yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [authInitialized, user]);

  useEffect(() => {
    void loadPrivacy();
  }, [loadPrivacy]);

  const updateSetting = async (patch: {
    profileVisibility?: 'friends' | 'private';
    allowFriendRequests?: 'everyone' | 'nobody';
    allowGroupInvites?: 'everyone' | 'friends' | 'nobody';
  }) => {
    const prevVisibility = profileVisibility;
    const prevFriend = allowFriendRequests;
    const prevGroup = allowGroupInvites;
    if (patch.profileVisibility) setProfileVisibility(patch.profileVisibility);
    if (patch.allowFriendRequests) setAllowFriendRequests(patch.allowFriendRequests);
    if (patch.allowGroupInvites) setAllowGroupInvites(patch.allowGroupInvites);

    try {
      await socialApi.updatePrivacy({
        profileVisibility: patch.profileVisibility ?? profileVisibility,
        allowFriendRequests: patch.allowFriendRequests ?? allowFriendRequests,
        allowGroupInvites: patch.allowGroupInvites ?? allowGroupInvites,
      });
      toast.success('Gizlilik tercihi güncellendi.');
    } catch (err) {
      setProfileVisibility(prevVisibility);
      setAllowFriendRequests(prevFriend);
      setAllowGroupInvites(prevGroup);
      toast.error(err instanceof ApiClientError ? err.message : 'Tercih kaydedilemedi.');
    }
  };

  if (!authInitialized || loading) {
    return (
      <div className="mx-auto flex max-w-[600px] flex-col gap-5">
        <SettingsHeader title="Gizlilik ve Sosyal" />
        <SkeletonLoader count={2} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto flex max-w-[600px] flex-col gap-5">
        <SettingsHeader title="Gizlilik ve Sosyal" />
        <InlineBanner
          tone="info"
          action={
            <Link to="/auth" className={buttonClasses('primary', 'sm')}>
              Giriş Yap
            </Link>
          }
        >
          Gizlilik ve sosyal izinler bulut hesabınla oturum açtığında yönetilir.
        </InlineBanner>
      </div>
    );
  }

  if (fetchError) {
    return (
      <div className="mx-auto flex max-w-[600px] flex-col gap-5">
        <SettingsHeader title="Gizlilik ve Sosyal" />
        <ErrorState message={fetchError} onRetry={() => void loadPrivacy()} />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[600px] flex-col gap-5">
      <SettingsHeader title="Gizlilik ve Sosyal" />

      <SurfaceCard padding="lg" className="flex flex-col gap-4">
        <p className="text-[13px] text-[var(--text-secondary)]">
          Bireysel alışkanlıkların hiçbir zaman başkalarıyla paylaşılmaz; yalnızca ortak gruplardaki
          katılımın görünür.
        </p>

        <div className="flex flex-col gap-2">
          <span
            id="privacy-visibility-label"
            className="text-[14px] font-semibold text-[var(--text-primary)]"
          >
            Profil görünürlüğü
          </span>
          <SegmentedControl<'friends' | 'private'>
            ariaLabelledBy="privacy-visibility-label"
            fullWidth
            value={profileVisibility}
            onChange={(val) => void updateSetting({ profileVisibility: val })}
            options={[
              { value: 'friends', label: 'Arkadaşlar' },
              { value: 'private', label: 'Gizli' },
            ]}
          />
        </div>

        <div className="flex flex-col gap-2">
          <span
            id="privacy-friends-label"
            className="text-[14px] font-semibold text-[var(--text-primary)]"
          >
            Arkadaşlık İstekleri
          </span>
          <SegmentedControl<'everyone' | 'nobody'>
            ariaLabelledBy="privacy-friends-label"
            fullWidth
            value={allowFriendRequests}
            onChange={(val) => void updateSetting({ allowFriendRequests: val })}
            options={[
              { value: 'everyone', label: 'Herkes' },
              { value: 'nobody', label: 'Kimse' },
            ]}
          />
        </div>

        <div className="flex flex-col gap-2">
          <span
            id="privacy-groups-label"
            className="text-[14px] font-semibold text-[var(--text-primary)]"
          >
            Grup Davetleri
          </span>
          <SegmentedControl<'everyone' | 'friends' | 'nobody'>
            ariaLabelledBy="privacy-groups-label"
            fullWidth
            value={allowGroupInvites}
            onChange={(val) => void updateSetting({ allowGroupInvites: val })}
            options={[
              { value: 'everyone', label: 'Herkes' },
              { value: 'friends', label: 'Arkadaşlar' },
              { value: 'nobody', label: 'Kimse' },
            ]}
          />
        </div>
      </SurfaceCard>

      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
          Engellenen Kullanıcılar ({blockedUsers.length})
        </h2>
        {blockedUsers.length === 0 ? (
          <p className="text-[13px] text-[var(--text-muted)]">Engellediğin kullanıcı yok.</p>
        ) : (
          <div className="flex flex-col divide-y divide-[var(--border-subtle)]">
            {blockedUsers.map((b) => (
              <div key={b.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                    {b.displayName || (b.username ? `@${b.username}` : 'Kullanıcı')}
                  </div>
                  {b.username && (
                    <div className="truncate text-[12px] text-[var(--text-muted)]">
                      @{b.username}
                    </div>
                  )}
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={unblockingId === b.id}
                  onClick={async () => {
                    setUnblockingId(b.id);
                    try {
                      await socialApi.unblockUser(b.id);
                      setBlockedUsers((prev) => prev.filter((item) => item.id !== b.id));
                      toast.success('Engel kaldırıldı.');
                    } catch (err) {
                      toast.error(
                        err instanceof ApiClientError ? err.message : 'Engel kaldırılamadı.',
                      );
                    } finally {
                      setUnblockingId(null);
                    }
                  }}
                >
                  Engeli Kaldır
                </Button>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
