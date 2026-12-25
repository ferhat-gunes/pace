import { type ThemePreference, useTheme } from '@/app/ThemeProvider';
import {
  Button,
  ConfirmationDialog,
  IconButton,
  InlineBanner,
  SegmentedControl,
  StatTile,
  SurfaceCard,
  TextInput,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { useHabitStore } from '@/features/habits/store';
import { ApiClientError, authApi, notificationsApi, socialApi } from '@/lib/api';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { localDateIso, periodStatistics } from '@shared/domain';
import { usernameSchema } from '@shared/schemas';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeft,
  Bell,
  ChevronRight,
  Database,
  Download,
  Lock,
  LogOut,
  Shield,
  SunMoon,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';

function SettingsHeader({ title, backTo = '/profile' }: { title: string; backTo?: string }) {
  const navigate = useNavigate();
  return (
    <div className="flex items-center gap-2">
      <IconButton label="Geri dön" onClick={() => void navigate({ to: backTo })}>
        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
      </IconButton>
      <h1 className="text-[20px] font-bold text-[var(--text-primary)]">{title}</h1>
    </div>
  );
}

export function ProfilePage() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const habits = useHabitStore((s) => s.habits);
  const checkins = useHabitStore((s) => s.checkins);
  const weekStart = useHabitStore((s) => s.weekStart);
  const clearAllLocal = useHabitStore((s) => s.clearAllLocal);

  const stats = useMemo(
    () => periodStatistics(habits, checkins, 'month', localDateIso(), weekStart),
    [habits, checkins, weekStart],
  );
  const activeCount = habits.filter((h) => !h.archivedAt && !h.paused).length;

  const menuItems = [
    {
      to: '/settings/profile' as const,
      label: 'Profil ve Tercihler',
      desc: 'Kullanıcı adı, hafta başlangıcı',
      icon: User,
    },
    {
      to: '/settings/notifications' as const,
      label: 'Bildirimler ve Hatırlatmalar',
      desc: 'Günlük saat ve sessiz saatler',
      icon: Bell,
    },
    {
      to: '/settings/appearance' as const,
      label: 'Görünüm',
      desc: 'Sistem, Açık veya Koyu tema',
      icon: SunMoon,
    },
    {
      to: '/settings/privacy' as const,
      label: 'Gizlilik ve Engellenenler',
      desc: 'Profil ve davet izinleri',
      icon: Shield,
    },
    {
      to: '/settings/security' as const,
      label: 'Hesap Güvenliği',
      desc: 'Şifre ve kurtarma kodu',
      icon: Lock,
    },
    {
      to: '/settings/data' as const,
      label: 'Veri ve Yedekleme',
      desc: 'JSON dışa/içe aktar ve veri temizliği',
      icon: Database,
    },
  ];

  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-5">
      <SettingsHeader title="Profilim ve Ayarlar" backTo="/" />

      <SurfaceCard padding="lg" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
              <User className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                {user
                  ? user.displayName || (user.username ? `@${user.username}` : user.email)
                  : 'Misafir Kullanıcı'}
              </h2>
              <p className="text-[12px] text-[var(--text-secondary)]">
                {user
                  ? user.username
                    ? `@${user.username} · ${user.email}`
                    : user.email
                  : 'Veriler şimdilik bu cihazda saklanıyor'}
              </p>
            </div>
          </div>

          {user ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                await logout();
                await clearAllLocal();
                toast.success('Oturum kapatıldı.');
              }}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Çıkış Yap</span>
            </Button>
          ) : (
            <Link to="/auth">
              <Button size="sm">Giriş Yap</Button>
            </Link>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <StatTile label="30 Günlük" value={`%${stats.completionRate}`} accent="primary" />
          <StatTile label="Check-in" value={stats.totalCheckins} />
          <StatTile label="Aktif" value={activeCount} />
        </div>
      </SurfaceCard>

      <SurfaceCard padding="sm" className="flex flex-col divide-y divide-[var(--border-subtle)]">
        {menuItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="flex min-h-[56px] items-center justify-between gap-3 rounded-[var(--radius-md)] px-3 py-2.5 hover:bg-[var(--surface-subtle)]"
            >
              <div className="flex items-center gap-3">
                <Icon className="h-5 w-5 text-[var(--text-secondary)]" aria-hidden="true" />
                <div>
                  <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                    {item.label}
                  </div>
                  <div className="text-[12px] text-[var(--text-muted)]">{item.desc}</div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            </Link>
          );
        })}
      </SurfaceCard>
    </div>
  );
}

export function AppearanceSettingsPage() {
  const { preference, setPreference } = useTheme();
  return (
    <div className="mx-auto flex max-w-[560px] flex-col gap-5">
      <SettingsHeader title="Görünüm" />
      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <span className="text-[14px] font-semibold text-[var(--text-primary)]">Tema Tercihi</span>
        <SegmentedControl<ThemePreference>
          ariaLabel="Tema tercihi"
          fullWidth
          value={preference}
          onChange={setPreference}
          options={[
            { value: 'system', label: 'Sistem' },
            { value: 'light', label: 'Açık' },
            { value: 'dark', label: 'Koyu' },
          ]}
        />
      </SurfaceCard>
    </div>
  );
}

export function ProfileSettingsPage() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const weekStart = useHabitStore((s) => s.weekStart);
  const setWeekStart = useHabitStore((s) => s.setWeekStart);

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [error, setError] = useState<string | null>(null);

  const handleSaveCloud = async () => {
    if (!user) return;
    setError(null);
    let validUsername: string | undefined;
    if (username.trim()) {
      const parsed = usernameSchema.safeParse(username);
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Geçersiz kullanıcı adı.');
        return;
      }
      validUsername = parsed.data;
    }
    try {
      const res = await socialApi.updateProfile({
        displayName: displayName.trim(),
        username: validUsername,
        weekStart,
      });
      setUser(res.user);
      toast.success('Profil güncellendi.');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Profil kaydedilemedi.');
    }
  };

  return (
    <div className="mx-auto flex max-w-[560px] flex-col gap-5">
      <SettingsHeader title="Profil ve Tercihler" />
      {user && (
        <SurfaceCard padding="lg" className="flex flex-col gap-4">
          <TextInput
            label="Görünen Ad"
            placeholder="Adın"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
          <TextInput
            label="Kullanıcı Adı (@)"
            placeholder="ornek_isim"
            value={username}
            error={error ?? undefined}
            onChange={(e) => setUsername(e.target.value)}
          />
          <Button onClick={() => void handleSaveCloud()}>Profili Kaydet</Button>
        </SurfaceCard>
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

export function NotificationSettingsPage() {
  const user = useAuthStore((s) => s.user);
  const [dailyEnabled, setDailyEnabled] = useState(true);
  const [socialEnabled, setSocialEnabled] = useState(true);
  const [reminderTime, setReminderTime] = useState('20:00');
  const [quietStart, setQuietStart] = useState('22:00');
  const [quietEnd, setQuietEnd] = useState('08:30');
  const [permStatus, setPermStatus] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );

  useEffect(() => {
    if (!user) return;
    notificationsApi
      .getPreferences()
      .then((res) => {
        setDailyEnabled(res.preferences.dailyEnabled);
        setSocialEnabled(res.preferences.socialEnabled);
        setReminderTime(res.preferences.reminderTime);
        setQuietStart(res.preferences.quietStart);
        setQuietEnd(res.preferences.quietEnd);
      })
      .catch(() => {});
  }, [user]);

  const handleRequestPush = async () => {
    if (typeof Notification === 'undefined') return;
    const perm = await Notification.requestPermission();
    setPermStatus(perm);
    if (perm !== 'granted') return;

    try {
      if ('serviceWorker' in navigator && user) {
        const { publicKey } = await notificationsApi.getPushPublicKey();
        if (publicKey) {
          const pad = '='.repeat((4 - (publicKey.length % 4)) % 4);
          const b64 = (publicKey + pad).replace(/-/g, '+').replace(/_/g, '/');
          const raw = atob(b64);
          const keyBytes = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i++) keyBytes[i] = raw.charCodeAt(i);
          const reg = await navigator.serviceWorker.ready;
          const sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: keyBytes,
          });
          const json = sub.toJSON();
          if (json.endpoint && json.keys?.p256dh && json.keys?.auth) {
            await notificationsApi.subscribePush({
              endpoint: json.endpoint,
              keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
            });
          }
        }
      }
      toast.success('Bildirimler etkinleştirildi.');
    } catch {
      toast.success('Tarayıcı bildirim izni verildi.');
    }
  };

  const handleSave = async () => {
    if (user) {
      await notificationsApi
        .updatePreferences({
          dailyEnabled,
          socialEnabled,
          reminderTime,
          quietStart,
          quietEnd,
        })
        .catch(() => {});
    }
    toast.success('Bildirim tercihleri kaydedildi.');
  };

  return (
    <div className="mx-auto flex max-w-[560px] flex-col gap-5">
      <SettingsHeader title="Bildirimler ve Hatırlatmalar" />

      {permStatus === 'denied' && (
        <InlineBanner tone="warning">
          Tarayıcı bildirim izni reddedilmiş. Push bildirimleri için tarayıcı site ayarlarından izin
          verebilirsin; uygulama içi Bildirim Merkezi çalışmaya devam eder.
        </InlineBanner>
      )}

      <SurfaceCard padding="lg" className="flex flex-col gap-4">
        {permStatus === 'default' && (
          <Button variant="secondary" onClick={() => void handleRequestPush()}>
            <Bell className="h-4 w-4" aria-hidden="true" />
            <span>Tarayıcı Bildirimlerine İzin Ver</span>
          </Button>
        )}

        <div className="flex items-center justify-between">
          <div>
            <div className="text-[14px] font-semibold text-[var(--text-primary)]">
              Günlük Hatırlatma
            </div>
            <div className="text-[12px] text-[var(--text-secondary)]">
              Tamamlanmamış alışkanlıklar için sakin bildirim
            </div>
          </div>
          <SwitchPrimitive.Root
            checked={dailyEnabled}
            onCheckedChange={setDailyEnabled}
            aria-label="Günlük hatırlatma"
            className="relative h-7 w-12 rounded-full bg-[var(--surface-subtle)] data-[state=checked]:bg-[var(--accent-primary)] transition-colors cursor-pointer"
          >
            <SwitchPrimitive.Thumb className="block h-5 w-5 translate-x-1 rounded-full bg-white transition-transform data-[state=checked]:translate-x-6" />
          </SwitchPrimitive.Root>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <div className="text-[14px] font-semibold text-[var(--text-primary)]">
              Sosyal Bildirimler
            </div>
            <div className="text-[12px] text-[var(--text-secondary)]">
              Arkadaşlık istekleri ve grup teşvikleri
            </div>
          </div>
          <SwitchPrimitive.Root
            checked={socialEnabled}
            onCheckedChange={setSocialEnabled}
            aria-label="Sosyal bildirimler"
            className="relative h-7 w-12 rounded-full bg-[var(--surface-subtle)] data-[state=checked]:bg-[var(--accent-primary)] transition-colors cursor-pointer"
          >
            <SwitchPrimitive.Thumb className="block h-5 w-5 translate-x-1 rounded-full bg-white transition-transform data-[state=checked]:translate-x-6" />
          </SwitchPrimitive.Root>
        </div>

        <TextInput
          label="Hatırlatma Saati"
          type="time"
          value={reminderTime}
          onChange={(e) => setReminderTime(e.target.value)}
        />
        <div className="grid grid-cols-2 gap-3">
          <TextInput
            label="Sessiz Saat Başlangıcı"
            type="time"
            value={quietStart}
            onChange={(e) => setQuietStart(e.target.value)}
          />
          <TextInput
            label="Sessiz Saat Bitişi"
            type="time"
            value={quietEnd}
            onChange={(e) => setQuietEnd(e.target.value)}
          />
        </div>
        <Button onClick={() => void handleSave()}>Kaydet</Button>
      </SurfaceCard>
    </div>
  );
}

export function PrivacySettingsPage() {
  const user = useAuthStore((s) => s.user);
  const [profileVisibility, setProfileVisibility] = useState<'friends' | 'private'>('friends');
  const [allowFriendRequests, setAllowFriendRequests] = useState<'everyone' | 'nobody'>('everyone');
  const [allowGroupInvites, setAllowGroupInvites] = useState<'everyone' | 'friends' | 'nobody'>(
    'everyone',
  );
  const [blocked, setBlocked] = useState<string[]>([]);

  useEffect(() => {
    if (!user) return;
    socialApi
      .getPrivacy()
      .then((res) => {
        setProfileVisibility(res.profileVisibility);
        setAllowFriendRequests(res.allowFriendRequests);
        setAllowGroupInvites(res.allowGroupInvites);
        setBlocked(res.blockedUserIds);
      })
      .catch(() => {});
  }, [user]);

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
          onClick={async () => {
            await socialApi.updatePrivacy({
              profileVisibility,
              allowFriendRequests,
              allowGroupInvites,
            });
            toast.success('Gizlilik tercihleri kaydedildi.');
          }}
        >
          Kaydet
        </Button>
      </SurfaceCard>

      {blocked.length > 0 && (
        <SurfaceCard padding="lg" className="flex flex-col gap-2">
          <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
            Engellenen Kullanıcılar ({blocked.length})
          </h2>
          {blocked.map((id) => (
            <div key={id} className="flex items-center justify-between py-1">
              <span className="font-mono-num text-[12px] text-[var(--text-secondary)]">{id}</span>
              <Button
                size="sm"
                variant="secondary"
                onClick={async () => {
                  const res = await socialApi.unblockUser(id);
                  setBlocked(res.blockedUserIds);
                  toast.success('Engel kaldırıldı.');
                }}
              >
                Engeli Kaldır
              </Button>
            </div>
          ))}
        </SurfaceCard>
      )}
    </div>
  );
}

export function SecuritySettingsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const logoutAll = useAuthStore((s) => s.logoutAll);
  const clearAllLocal = useHabitStore((s) => s.clearAllLocal);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [newRecovery, setNewRecovery] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  if (!user) {
    return (
      <div className="mx-auto flex max-w-[560px] flex-col gap-5">
        <SettingsHeader title="Hesap Güvenliği" />
        <InlineBanner tone="info">
          Şifre ve kurtarma kodu yönetimi oturum açtıktan sonra burada yer alır.
        </InlineBanner>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[560px] flex-col gap-5">
      <SettingsHeader title="Hesap Güvenliği" />

      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Şifre Değiştir</h2>
        <TextInput
          label="Mevcut Şifre"
          type="password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
        <TextInput
          label="Yeni Şifre"
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
        <Button
          onClick={async () => {
            try {
              await authApi.changePassword(currentPassword, newPassword);
              setCurrentPassword('');
              setNewPassword('');
              toast.success('Şifre güncellendi.');
            } catch (err) {
              toast.error(err instanceof ApiClientError ? err.message : 'Şifre değiştirilemedi.');
            }
          }}
        >
          Şifreyi Güncelle
        </Button>
      </SurfaceCard>

      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
          Kurtarma Kodu ve Oturumlar
        </h2>
        <TextInput
          label="Doğrulama için Mevcut Şifren"
          type="password"
          value={confirmPass}
          onChange={(e) => setConfirmPass(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={async () => {
              try {
                const res = await authApi.regenerateRecoveryCode(confirmPass);
                setNewRecovery(res.recoveryCode);
                toast.success('Yeni kurtarma kodu oluşturuldu.');
              } catch (err) {
                toast.error(err instanceof ApiClientError ? err.message : 'Kod yenilenemedi.');
              }
            }}
          >
            Kurtarma Kodunu Yenile
          </Button>
          <Button
            variant="secondary"
            onClick={async () => {
              await logoutAll();
              toast.success('Tüm cihazlardaki oturumlar kapatıldı.');
              void navigate({ to: '/auth' });
            }}
          >
            Tüm Oturumlardan Çıkış
          </Button>
        </div>

        {newRecovery && (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3 font-mono-num text-[13px] break-all">
            {newRecovery}
          </div>
        )}
      </SurfaceCard>

      <SurfaceCard padding="lg" className="flex flex-col gap-3 border-[var(--status-danger)]/40">
        <h2 className="text-[15px] font-semibold text-[var(--status-danger)]">Hesabı Sil</h2>
        <p className="text-[13px] text-[var(--text-secondary)]">
          Bulut hesabın ve tüm ilişkili verilerin kalıcı olarak silinir.
        </p>
        <Button
          variant="danger"
          className="w-fit"
          disabled={!confirmPass}
          onClick={() => setConfirmDeleteOpen(true)}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          <span>Hesabı Kalıcı Sil</span>
        </Button>
      </SurfaceCard>

      <ConfirmationDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Hesabını kalıcı olarak sil?"
        description="Bu işlem geri alınamaz. Tüm alışkanlıkların, grupların ve geçmiş kayıtların silinir."
        confirmLabel="Hesabı Sil"
        destructive
        onConfirm={async () => {
          try {
            await authApi.deleteAccount(confirmPass);
            await clearAllLocal();
            useAuthStore.getState().setUser(null);
            setConfirmDeleteOpen(false);
            toast.success('Hesap kalıcı olarak silindi.');
            void navigate({ to: '/onboarding' });
          } catch (err) {
            toast.error(err instanceof ApiClientError ? err.message : 'Hesap silinemedi.');
          }
        }}
      />
    </div>
  );
}

export function DataSettingsPage() {
  const exportBackup = useHabitStore((s) => s.exportBackup);
  const importBackup = useHabitStore((s) => s.importBackup);
  const clearAllLocal = useHabitStore((s) => s.clearAllLocal);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleExport = () => {
    const payload = exportBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pace-yedek-${localDateIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Yedek dosyası indirildi.');
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await importBackup(text);
      toast.success(`${res.habitsCount} alışkanlık ve ${res.checkinsCount} kayıt içe aktarıldı.`);
    } catch {
      toast.error('Yedek dosyası geçersiz veya bozuk.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="mx-auto flex max-w-[560px] flex-col gap-5">
      <SettingsHeader title="Veri ve Yedekleme" />
      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">JSON Yedekleme</h2>
        <p className="text-[13px] text-[var(--text-secondary)]">
          Tüm alışkanlıklarını ve geçmiş kayıtlarını standart JSON dosyası olarak dışa veya içe
          aktarabilirsin.
        </p>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <Button variant="secondary" onClick={handleExport}>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>JSON Dışa Aktar</span>
          </Button>
          <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>JSON İçe Aktar</span>
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => void handleImport(e)}
          />
        </div>
      </SurfaceCard>

      <SurfaceCard padding="lg" className="flex flex-col gap-3 border-[var(--status-danger)]/40">
        <h2 className="text-[15px] font-semibold text-[var(--status-danger)]">Tehlikeli Alan</h2>
        <p className="text-[13px] text-[var(--text-secondary)]">
          Bu cihazdaki tüm yerel alışkanlıkları ve kayıtları kalıcı olarak temizler.
        </p>
        <Button variant="danger" className="w-fit" onClick={() => setConfirmClear(true)}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          <span>Yerel Verileri Temizle</span>
        </Button>
      </SurfaceCard>

      <ConfirmationDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Tüm yerel verileri sil?"
        description="Bu işlem geri alınamaz. Devam etmeden önce JSON yedeği alman önerilir."
        confirmLabel="Verileri Sil"
        destructive
        onConfirm={async () => {
          await clearAllLocal();
          setConfirmClear(false);
          toast.success('Yerel veriler temizlendi.');
        }}
      />
    </div>
  );
}
