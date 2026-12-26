import {
  Button,
  InlineBanner,
  SegmentedControl,
  SkeletonLoader,
  SurfaceCard,
  TextInput,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { useHabitStore } from '@/features/habits/store';
import { ApiClientError, socialApi } from '@/lib/api';
import { usernameSchema } from '@shared/schemas';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from './SettingsHeader';

export function ProfileSettingsPage() {
  const user = useAuthStore((s) => s.user);
  const authInitialized = useAuthStore((s) => s.initialized);
  const setUser = useAuthStore((s) => s.setUser);
  const weekStart = useHabitStore((s) => s.weekStart);
  const setWeekStart = useHabitStore((s) => s.setWeekStart);

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setDisplayName(user.displayName ?? '');
    setUsername(user.username ?? '');
  }, [user]);

  const usernameLocked = Boolean(user?.usernameChangedAt);

  if (!authInitialized) {
    return (
      <div className="mx-auto flex max-w-[560px] flex-col gap-5">
        <SettingsHeader title="Profil ve Tercihler" />
        <SkeletonLoader count={2} />
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[560px] flex-col gap-5">
      <SettingsHeader title="Profil ve Tercihler" />

      {user ? (
        <SurfaceCard padding="lg" className="flex flex-col gap-4">
          <TextInput
            label="Görünen Ad"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Adın"
          />

          <TextInput
            label="Kullanıcı Adı"
            value={username}
            disabled={usernameLocked}
            onChange={(e) => setUsername(e.target.value.toLowerCase())}
            placeholder="ornek_isim"
            hint={
              usernameLocked
                ? 'Kullanıcı adı bir kez değiştirildiği için artık sabit.'
                : 'Otomatik atanan kullanıcı adını yalnızca 1 kez değiştirebilirsin.'
            }
          />

          {usernameLocked && (
            <InlineBanner tone="info">
              Kullanıcı adın <strong>@{user.username}</strong> olarak kilitli.
            </InlineBanner>
          )}

          <Button
            loading={saving}
            onClick={async () => {
              const trimmedUser = username.trim().toLowerCase();
              if (!usernameLocked && trimmedUser !== (user.username ?? '')) {
                const parsed = usernameSchema.safeParse(trimmedUser);
                if (!parsed.success) {
                  toast.error(parsed.error.issues[0]?.message ?? 'Geçersiz kullanıcı adı.');
                  return;
                }
              }
              setSaving(true);
              try {
                const res = await socialApi.updateProfile({
                  displayName,
                  ...(usernameLocked || trimmedUser === (user.username ?? '')
                    ? {}
                    : { username: trimmedUser }),
                });
                setUser(res.user);
                toast.success('Profil güncellendi.');
              } catch (err) {
                toast.error(err instanceof ApiClientError ? err.message : 'Güncellenemedi.');
              } finally {
                setSaving(false);
              }
            }}
          >
            Profili Kaydet
          </Button>
        </SurfaceCard>
      ) : (
        <InlineBanner tone="info">
          Kullanıcı adı ve bulut profili için giriş yapabilirsin; hafta başlangıcı misafir modda da
          kaydedilir.
        </InlineBanner>
      )}

      <SurfaceCard padding="lg" className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-[14px] font-semibold text-[var(--text-primary)]">
            Haftanın İlk Günü
          </span>
          <SegmentedControl<'1' | '0'>
            ariaLabel="Haftanın ilk günü"
            fullWidth
            value={String(weekStart) as '1' | '0'}
            onChange={(val) => {
              const next = val === '0' ? 0 : 1;
              void setWeekStart(next);
              if (user) {
                void socialApi.updateProfile({ weekStart: next }).catch(() => {});
              }
              toast.success('Hafta başlangıcı güncellendi.');
            }}
            options={[
              { value: '1', label: 'Pazartesi' },
              { value: '0', label: 'Pazar' },
            ]}
          />
        </div>
      </SurfaceCard>
    </div>
  );
}
