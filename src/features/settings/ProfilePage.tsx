import { type ThemePreference, useTheme } from '@/app/ThemeProvider';
import {
  Button,
  ConfirmationDialog,
  InlineBanner,
  SegmentedControl,
  SurfaceCard,
  buttonClasses,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { useHabitStore } from '@/features/habits/store';
import { ApiClientError, socialApi } from '@/lib/api';
import {
  canPromptInstall,
  checkForSwUpdate,
  isStandalonePwa,
  promptInstall,
  subscribePwaInstall,
} from '@/lib/pwa';
import { Link } from '@tanstack/react-router';
import {
  Bell,
  ChevronRight,
  Copy,
  Database,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  Share2,
  Shield,
  Smartphone,
  User,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from './SettingsHeader';

function formatSyncTime(iso: string | null): string | null {
  if (!iso) return null;
  try {
    return new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' }).format(
      new Date(iso),
    );
  } catch {
    return null;
  }
}

export function ProfilePage() {
  const user = useAuthStore((s) => s.user);
  const pushEnabled = useAuthStore((s) => s.pushEnabled);
  const setUser = useAuthStore((s) => s.setUser);
  const logout = useAuthStore((s) => s.logout);

  const habits = useHabitStore((s) => s.habits);
  const weekStart = useHabitStore((s) => s.weekStart);
  const setWeekStart = useHabitStore((s) => s.setWeekStart);
  const syncState = useHabitStore((s) => s.syncState);
  const pendingCount = useHabitStore((s) => s.pendingCount);
  const syncConflict = useHabitStore((s) => s.syncConflict);
  const lastSyncedAt = useHabitStore((s) => s.lastSyncedAt);

  const { preference, setPreference } = useTheme();

  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [installable, setInstallable] = useState(() => canPromptInstall());
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [sharingInvite, setSharingInvite] = useState(false);

  useEffect(() => {
    return subscribePwaInstall(() => setInstallable(canPromptInstall()));
  }, []);

  const guestHabitsCount = user ? habits.filter((h) => h.userId === 'guest-local').length : 0;
  const activeCount = habits.filter((h) => !h.archivedAt && !h.paused).length;
  const initials = user
    ? (user.displayName || user.username || user.email).slice(0, 2).toUpperCase()
    : '';
  const syncTime = formatSyncTime(lastSyncedAt);

  const syncLabel = syncConflict
    ? 'Eşitleme çakışması var'
    : syncState === 'offline'
      ? 'Çevrimdışı · yerel önbellek aktif'
      : syncState === 'syncing'
        ? 'Bulutla eşitleniyor...'
        : pendingCount > 0
          ? `${pendingCount} değişiklik eşitlenmeyi bekliyor`
          : syncTime
            ? `Bulutla eşitlendi · ${syncTime}`
            : 'Bulut eşitleme hazır';

  const handleCopyUsername = async () => {
    if (!user?.username) return;
    const handle = `@${user.username}`;
    if (!navigator.clipboard) {
      toast.info(handle);
      return;
    }
    await navigator.clipboard.writeText(handle);
    toast.success(`${handle} kopyalandı.`);
  };

  const handleShareInvite = async () => {
    setSharingInvite(true);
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
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Davet bağlantısı oluşturulamadı.');
    } finally {
      setSharingInvite(false);
    }
  };

  const handleWeekStartChange = async (val: '1' | '0') => {
    const prev = weekStart;
    const next = val === '0' ? 0 : 1;
    await setWeekStart(next);
    if (user) {
      try {
        const res = await socialApi.updateProfile({ weekStart: next });
        setUser(res.user);
      } catch (err) {
        await setWeekStart(prev);
        toast.error(
          err instanceof ApiClientError ? err.message : 'Hafta başlangıcı sunucuya kaydedilemedi.',
        );
        return;
      }
    }
    toast.success('Hafta başlangıcı güncellendi.');
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const res = await checkForSwUpdate();
      if (res === 'updated') {
        toast.success('Yeni sürüm indiriliyor, bildirimden yenileyebilirsin.');
      } else if (res === 'up-to-date') {
        toast.info('Uygulama güncel.');
      } else {
        toast.info('Bu tarayıcıda servis çalışanı etkin değil.');
      }
    } catch {
      toast.error('Güncelleme denetlenemedi.');
    } finally {
      setCheckingUpdate(false);
    }
  };

  const authMenuItems = [
    {
      to: '/settings/account' as const,
      label: 'Hesap ve Güvenlik',
      desc: 'Görünen ad, @kullaniciadi, şifre, oturumlar, hesap silme',
      icon: Lock,
    },
    ...(pushEnabled
      ? [
          {
            to: '/settings/notifications' as const,
            label: 'Bildirimler ve Hatırlatmalar',
            desc: 'Günlük hatırlatma saati, sessiz saatler ve push izni',
            icon: Bell,
          },
        ]
      : []),
    {
      to: '/settings/privacy' as const,
      label: 'Gizlilik ve Sosyal',
      desc: 'Arkadaşlık istekleri, grup davetleri ve engellenenler',
      icon: Shield,
    },
    {
      to: '/settings/data' as const,
      label: 'Eşitleme ve Veri',
      desc: 'Bulut eşitleme, JSON yedekleme ve cihaz önbelleği',
      icon: Database,
    },
  ];

  return (
    <div className="mx-auto flex max-w-[600px] flex-col gap-5">
      <SettingsHeader title="Profil ve Ayarlar" backTo="/" useHistoryBack hideBackOnDesktop />

      {user ? (
        <SurfaceCard padding="lg" className="flex flex-col gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--accent-primary-soft)] text-[15px] font-bold text-[var(--accent-primary)]">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-[16px] font-semibold text-[var(--text-primary)]">
                {user.displayName || (user.username ? `@${user.username}` : user.email)}
              </h2>
              <p className="truncate text-[13px] text-[var(--text-secondary)]">{user.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {user.username && (
              <button
                type="button"
                onClick={() => void handleCopyUsername()}
                className="pressable inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-control)] bg-[var(--surface-subtle)] px-3 text-[13px] font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
              >
                <span>@{user.username}</span>
                <Copy className="h-3.5 w-3.5 text-[var(--text-secondary)]" aria-hidden="true" />
              </button>
            )}
            <Button
              variant="secondary"
              size="sm"
              loading={sharingInvite}
              onClick={() => void handleShareInvite()}
            >
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Davet Paylaş</span>
            </Button>
          </div>

          <Link
            to="/settings/data"
            className="flex min-h-[44px] items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-[13px] transition-colors hover:border-[var(--border-control)]"
          >
            <span className="truncate font-medium text-[var(--text-secondary)]">{syncLabel}</span>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
              aria-hidden="true"
            />
          </Link>

          {guestHabitsCount > 0 && (
            <InlineBanner
              tone="warning"
              action={
                <Link to="/settings/data" className={buttonClasses('secondary', 'sm')}>
                  Yönet
                </Link>
              }
            >
              Cihazda buluta aktarılmamış <strong>{guestHabitsCount}</strong> yerel alışkanlık
              duruyor; eşitleme bekliyor.
            </InlineBanner>
          )}
        </SurfaceCard>
      ) : (
        <SurfaceCard padding="lg" className="flex flex-col gap-3.5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
              <User className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">Misafir Modu</h2>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Yalnızca bu cihazda saklanıyor · {activeCount} aktif alışkanlık
              </p>
            </div>
          </div>
          <p className="text-[13px] text-[var(--text-secondary)]">
            Ücretsiz hesapla cihazlar arası eşitleme ve ortak alışkanlık gruplarını açabilirsin.
          </p>
          <div>
            <Link to="/auth" className={buttonClasses('primary', 'md', 'w-full sm:w-fit')}>
              Giriş Yap / Hesap Oluştur
            </Link>
          </div>
        </SurfaceCard>
      )}

      <SurfaceCard padding="lg" className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span
            id="pref-theme-label"
            className="text-[14px] font-semibold text-[var(--text-primary)]"
          >
            Tema
          </span>
          <SegmentedControl<ThemePreference>
            ariaLabelledBy="pref-theme-label"
            fullWidth
            value={preference}
            onChange={setPreference}
            options={[
              { value: 'system', label: 'Sistem' },
              { value: 'light', label: 'Açık' },
              { value: 'dark', label: 'Koyu' },
            ]}
          />
        </div>

        <div className="flex flex-col gap-2">
          <span
            id="pref-weekstart-label"
            className="text-[14px] font-semibold text-[var(--text-primary)]"
          >
            Haftanın İlk Günü
          </span>
          <SegmentedControl<'1' | '0'>
            ariaLabelledBy="pref-weekstart-label"
            fullWidth
            value={String(weekStart) as '1' | '0'}
            onChange={(val) => void handleWeekStartChange(val)}
            options={[
              { value: '1', label: 'Pazartesi' },
              { value: '0', label: 'Pazar' },
            ]}
          />
        </div>
      </SurfaceCard>

      <nav aria-label="Ayar kategorileri">
        <SurfaceCard padding="sm" className="flex flex-col divide-y divide-[var(--border-subtle)]">
          {user ? (
            authMenuItems.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="flex min-h-[56px] items-center justify-between gap-3 px-3 py-2.5 transition-colors hover:bg-[var(--surface-subtle)] first:rounded-t-[var(--radius-md)] last:rounded-b-[var(--radius-md)]"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Icon
                      className="h-5 w-5 shrink-0 text-[var(--text-secondary)]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                        {item.label}
                      </div>
                      <div className="text-[12px] text-[var(--text-muted)]">{item.desc}</div>
                    </div>
                  </div>
                  <ChevronRight
                    className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                    aria-hidden="true"
                  />
                </Link>
              );
            })
          ) : (
            <Link
              to="/settings/data"
              className="flex min-h-[56px] items-center justify-between gap-3 rounded-[var(--radius-md)] px-3 py-2.5 transition-colors hover:bg-[var(--surface-subtle)]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Database
                  className="h-5 w-5 shrink-0 text-[var(--text-secondary)]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Veri ve Yedekleme
                  </div>
                  <div className="text-[12px] text-[var(--text-muted)]">
                    JSON dışa/içe aktar ve yerel verileri yönet
                  </div>
                </div>
              </div>
              <ChevronRight
                className="h-4 w-4 shrink-0 text-[var(--text-muted)]"
                aria-hidden="true"
              />
            </Link>
          )}
        </SurfaceCard>
      </nav>

      <SurfaceCard padding="md" className="flex flex-col gap-3">
        <a
          href="mailto:info@ferhatgunes.com.tr?subject=PACE%20Geri%20Bildirim"
          className="flex min-h-[44px] items-center justify-between gap-3 rounded-[var(--radius-md)] px-2 py-1.5 text-[14px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--surface-subtle)]"
        >
          <span className="flex items-center gap-2.5">
            <Mail className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <span>Geri Bildirim ve Destek</span>
          </span>
          <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
        </a>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-2 pt-2.5 text-[13px]">
          <span className="flex items-center gap-2 text-[var(--text-secondary)]">
            <Smartphone className="h-4 w-4" aria-hidden="true" />
            <span>{isStandalonePwa() ? 'Uygulama Modu (PWA)' : 'Tarayıcı Modu'}</span>
          </span>
          <div className="flex items-center gap-2">
            {installable && (
              <Button
                variant="secondary"
                size="sm"
                onClick={async () => {
                  await promptInstall();
                  setInstallable(canPromptInstall());
                }}
              >
                Ana Ekrana Ekle
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              loading={checkingUpdate}
              onClick={() => void handleCheckUpdate()}
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Güncelleme</span>
            </Button>
          </div>
        </div>

        <p className="px-2 text-[12px] text-[var(--text-muted)]">
          {user
            ? 'Alışkanlıkların cihazında önbelleklenir ve hesabınla güvenle eşitlenir.'
            : 'Verilerin yalnızca bu tarayıcıda saklanır; tarayıcı verisi silinirse kaybolabilir.'}{' '}
          · PACE v1.0.0
        </p>
      </SurfaceCard>

      {user && (
        <Button variant="secondary" className="w-full" onClick={() => setLogoutConfirmOpen(true)}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Çıkış Yap</span>
        </Button>
      )}

      <ConfirmationDialog
        open={logoutConfirmOpen}
        onOpenChange={setLogoutConfirmOpen}
        title="Oturum kapatılsın mı?"
        description={
          pendingCount > 0
            ? `Dikkat: Henüz sunucuya gönderilmemiş ${pendingCount} yerel değişikliğin var. Çıkış yaparsan bu cihazdaki bekleyen kayıtlar silinir.`
            : 'Bu cihazdaki yerel önbellek temizlenecek; hesabındaki veriler bulutta saklanmaya devam eder.'
        }
        confirmLabel="Çıkış Yap"
        destructive={pendingCount > 0}
        busy={loggingOut}
        onConfirm={async () => {
          setLoggingOut(true);
          try {
            await logout();
            setLogoutConfirmOpen(false);
            toast.success('Oturum kapatıldı.');
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Oturum kapatılamadı.');
          } finally {
            setLoggingOut(false);
          }
        }}
      />
    </div>
  );
}
