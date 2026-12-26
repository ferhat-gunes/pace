import {
  Button,
  InlineBanner,
  SegmentedControl,
  SkeletonLoader,
  SurfaceCard,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { ApiClientError, socialApi } from '@/lib/api';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from './SettingsHeader';

export function PrivacySettingsPage() {
  const user = useAuthStore((s) => s.user);
  const authInitialized = useAuthStore((s) => s.initialized);
  const [loading, setLoading] = useState(Boolean(user));
  const [saving, setSaving] = useState(false);
  const [profileVisibility, setProfileVisibility] = useState<'friends' | 'private'>('friends');
  const [allowFriendRequests, setAllowFriendRequests] = useState<'everyone' | 'nobody'>('everyone');
  const [allowGroupInvites, setAllowGroupInvites] = useState<'everyone' | 'friends' | 'nobody'>(
    'everyone',
  );
  const [blocked, setBlocked] = useState<string[]>([]);

  useEffect(() => {
    if (!authInitialized || !user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    socialApi
      .getPrivacy()
      .then((res) => {
        setProfileVisibility(res.profileVisibility);
        setAllowFriendRequests(res.allowFriendRequests);
        setAllowGroupInvites(res.allowGroupInvites);
        setBlocked(res.blockedUserIds);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [authInitialized, user]);

  if (!authInitialized || loading) {
    return (
      <div className="mx-auto flex max-w-[560px] flex-col gap-5">
        <SettingsHeader title="Gizlilik ve Engellenenler" />
        <SkeletonLoader count={2} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto flex max-w-[560px] flex-col gap-5">
        <SettingsHeader title="Gizlilik ve Engellenenler" />
        <InlineBanner tone="info">
          Gizlilik ayarları bulut hesabınla oturum açtığında yönetilir.
        </InlineBanner>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[560px] flex-col gap-5">
      <SettingsHeader title="Gizlilik ve Engellenenler" />
      <SurfaceCard padding="lg" className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-[var(--text-primary)]">
            Profil Görünürlüğü
          </span>
          <SegmentedControl<'friends' | 'private'>
            ariaLabel="Profil görünürlüğü"
            fullWidth
            value={profileVisibility}
            onChange={setProfileVisibility}
            options={[
              { value: 'friends', label: 'Arkadaşlar' },
              { value: 'private', label: 'Yalnızca Ben' },
            ]}
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-[var(--text-primary)]">
            Arkadaşlık İstekleri
          </span>
          <SegmentedControl<'everyone' | 'nobody'>
            ariaLabel="Arkadaşlık istekleri"
            fullWidth
            value={allowFriendRequests}
            onChange={setAllowFriendRequests}
            options={[
              { value: 'everyone', label: 'Herkes' },
              { value: 'nobody', label: 'Kimse' },
            ]}
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-[var(--text-primary)]">
            Grup Davetleri
          </span>
          <SegmentedControl<'everyone' | 'friends' | 'nobody'>
            ariaLabel="Grup davetleri"
            fullWidth
            value={allowGroupInvites}
            onChange={setAllowGroupInvites}
            options={[
              { value: 'everyone', label: 'Herkes' },
              { value: 'friends', label: 'Arkadaşlar' },
              { value: 'nobody', label: 'Kimse' },
            ]}
          />
        </div>

        <Button
          loading={saving}
          onClick={async () => {
            setSaving(true);
            try {
              await socialApi.updatePrivacy({
                profileVisibility,
                allowFriendRequests,
                allowGroupInvites,
              });
              toast.success('Gizlilik tercihleri güncellendi.');
            } catch (err) {
              toast.error(err instanceof ApiClientError ? err.message : 'Tercihler kaydedilemedi.');
            } finally {
              setSaving(false);
            }
          }}
        >
          Kaydet
        </Button>

        {blocked.length > 0 && (
          <div className="border-t border-[var(--border-subtle)] pt-3">
            <h2 className="text-[13px] font-semibold text-[var(--text-secondary)]">
              Engellenen Kullanıcılar ({blocked.length})
            </h2>
            <div className="mt-2 flex flex-col gap-2">
              {blocked.map((id) => (
                <div key={id} className="flex items-center justify-between text-[13px]">
                  <span className="font-mono-num text-[var(--text-muted)]">{id.slice(0, 8)}</span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      try {
                        await socialApi.unblockUser(id);
                        setBlocked((prev) => prev.filter((b) => b !== id));
                        toast.success('Engel kaldırıldı.');
                      } catch (err) {
                        toast.error(
                          err instanceof ApiClientError ? err.message : 'Engel kaldırılamadı.',
                        );
                      }
                    }}
                  >
                    Engeli Kaldır
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
