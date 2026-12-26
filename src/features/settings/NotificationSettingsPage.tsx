import {
  Button,
  ErrorState,
  InlineBanner,
  SkeletonLoader,
  SurfaceCard,
  TextInput,
  buttonClasses,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { ApiClientError, notificationsApi, socialApi } from '@/lib/api';
import { isStandalonePwa } from '@/lib/pwa';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { Link } from '@tanstack/react-router';
import { Bell, BellOff } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from './SettingsHeader';

export function NotificationSettingsPage() {
  const user = useAuthStore((s) => s.user);
  const authInitialized = useAuthStore((s) => s.initialized);
  const pushEnabled = useAuthStore((s) => s.pushEnabled);
  const setUser = useAuthStore((s) => s.setUser);

  const [loading, setLoading] = useState(Boolean(user));
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingPush, setTogglingPush] = useState(false);
  const [subscribedOnDevice, setSubscribedOnDevice] = useState(false);

  const [dailyEnabled, setDailyEnabled] = useState(true);
  const [reminderTime, setReminderTime] = useState('20:00');
  const [quietStart, setQuietStart] = useState('22:00');
  const [quietEnd, setQuietEnd] = useState('08:30');
  const [savedTz, setSavedTz] = useState('Europe/Istanbul');
  const [initialSnapshot, setInitialSnapshot] = useState('');

  const [permStatus, setPermStatus] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );

  const browserTz = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Istanbul';
    } catch {
      return 'Europe/Istanbul';
    }
  })();

  const loadPrefs = useCallback(async () => {
    if (!authInitialized || !user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setFetchError(null);
    try {
      const res = await notificationsApi.getPreferences();
      const p = res.preferences;
      setDailyEnabled(p.dailyEnabled);
      setReminderTime(p.reminderTime);
      setQuietStart(p.quietStart);
      setQuietEnd(p.quietEnd);
      setSavedTz(p.timezone || browserTz);
      setInitialSnapshot(
        JSON.stringify({
          dailyEnabled: p.dailyEnabled,
          reminderTime: p.reminderTime,
          quietStart: p.quietStart,
          quietEnd: p.quietEnd,
        }),
      );
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager?.getSubscription();
        setSubscribedOnDevice(Boolean(sub));
      }
    } catch (err) {
      setFetchError(
        err instanceof ApiClientError ? err.message : 'Bildirim tercihleri yüklenemedi.',
      );
    } finally {
      setLoading(false);
    }
  }, [authInitialized, user, browserTz]);

  useEffect(() => {
    void loadPrefs();
  }, [loadPrefs]);

  const handleEnablePush = async () => {
    if (typeof Notification === 'undefined' || !user) return;
    setTogglingPush(true);
    try {
      const perm = await Notification.requestPermission();
      setPermStatus(perm);
      if (perm !== 'granted') {
        toast.error('Tarayıcı bildirim izni verilmedi.');
        return;
      }
      if (!('serviceWorker' in navigator)) {
        toast.error('Bu tarayıcı arka plan push bildirimlerini desteklemiyor.');
        return;
      }
      const { publicKey } = await notificationsApi.getPushPublicKey();
      if (!publicKey) {
        toast.error('Sunucu push bildirim anahtarı henüz yapılandırılmamış.');
        return;
      }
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
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error('Geçersiz push aboneliği.');
      }
      await notificationsApi.subscribePush({
        endpoint: json.endpoint,
        keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
      });
      setSubscribedOnDevice(true);
      toast.success('Bu cihazda bildirimler etkinleştirildi.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bildirim aboneliği kurulamadı.');
    } finally {
      setTogglingPush(false);
    }
  };

  const handleDisablePush = async () => {
    setTogglingPush(true);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        const sub = await reg?.pushManager?.getSubscription();
        if (sub) {
          await notificationsApi.unsubscribePush(sub.endpoint);
          await sub.unsubscribe();
        }
      }
      setSubscribedOnDevice(false);
      toast.success('Bu cihazdaki push bildirimleri kapatıldı.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Bildirim aboneliği kapatılamadı.');
    } finally {
      setTogglingPush(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await notificationsApi.updatePreferences({
        dailyEnabled,
        reminderTime,
        quietStart,
        quietEnd,
        timezone: browserTz,
      });
      setSavedTz(browserTz);
      setInitialSnapshot(JSON.stringify({ dailyEnabled, reminderTime, quietStart, quietEnd }));
      toast.success('Bildirim tercihleri kaydedildi.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Tercihler kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  if (!authInitialized || loading) {
    return (
      <div className="mx-auto flex max-w-[600px] flex-col gap-5">
        <SettingsHeader title="Bildirimler ve Hatırlatmalar" />
        <SkeletonLoader count={2} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto flex max-w-[600px] flex-col gap-5">
        <SettingsHeader title="Bildirimler ve Hatırlatmalar" />
        <InlineBanner
          tone="info"
          action={
            <Link to="/auth" className={buttonClasses('primary', 'sm')}>
              Giriş Yap
            </Link>
          }
        >
          Bildirim ve hatırlatma tercihleri bulut hesabınla oturum açtığında kaydedilir.
        </InlineBanner>
      </div>
    );
  }

  if (fetchError) {
    return (
      <div className="mx-auto flex max-w-[600px] flex-col gap-5">
        <SettingsHeader title="Bildirimler ve Hatırlatmalar" />
        <ErrorState message={fetchError} onRetry={() => void loadPrefs()} />
      </div>
    );
  }

  const isDirty =
    JSON.stringify({ dailyEnabled, reminderTime, quietStart, quietEnd }) !== initialSnapshot;

  return (
    <div className="mx-auto flex max-w-[600px] flex-col gap-5">
      <SettingsHeader title="Bildirimler ve Hatırlatmalar" />

      {!pushEnabled ? (
        <InlineBanner tone="info">
          Sunucu push bildirimleri henüz etkinleştirilmedi; uygulama içi Bildirimler kutusu
          çalışmaya devam eder.
        </InlineBanner>
      ) : permStatus === 'unsupported' ? (
        <InlineBanner tone="info">
          {isStandalonePwa()
            ? 'Bu cihaz tarayıcısı web push bildirimlerini desteklemiyor.'
            : "iPhone/iPad'de push bildirimleri almak için PACE'i Safari menüsünden Ana Ekrana Ekle."}
        </InlineBanner>
      ) : permStatus === 'denied' ? (
        <InlineBanner tone="warning" role="alert">
          Tarayıcı bildirim izni reddedilmiş. Push bildirimleri için tarayıcı site ayarlarından izin
          verebilirsin.
        </InlineBanner>
      ) : (
        <SurfaceCard padding="md" className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-[13px] text-[var(--text-secondary)]">
            {subscribedOnDevice
              ? 'Bu cihazda push bildirimleri açık.'
              : 'Bu cihazda push bildirimleri kapalı.'}
          </div>
          {subscribedOnDevice ? (
            <Button
              variant="secondary"
              size="sm"
              loading={togglingPush}
              onClick={() => void handleDisablePush()}
            >
              <BellOff className="h-4 w-4" aria-hidden="true" />
              <span>Bu Cihazda Kapat</span>
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              loading={togglingPush}
              onClick={() => void handleEnablePush()}
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              <span>Bu Cihazda Aç</span>
            </Button>
          )}
        </SurfaceCard>
      )}

      <form onSubmit={handleSave}>
        <SurfaceCard padding="lg" className="flex flex-col gap-4">
          <div className="flex min-h-[44px] items-center justify-between gap-3">
            <label htmlFor="daily-reminder-switch" className="flex-1 cursor-pointer">
              <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                Günlük Hatırlatma
              </div>
              <div id="daily-reminder-desc" className="text-[12px] text-[var(--text-secondary)]">
                Tamamlanmamış alışkanlıklar için sakin bildirim
              </div>
            </label>
            <SwitchPrimitive.Root
              id="daily-reminder-switch"
              aria-describedby="daily-reminder-desc"
              checked={dailyEnabled}
              onCheckedChange={setDailyEnabled}
              className="relative h-7 w-12 shrink-0 rounded-full border-2 border-[var(--border-strong)] bg-[var(--surface-subtle)] transition-colors data-[state=checked]:border-[var(--accent-primary)] data-[state=checked]:bg-[var(--accent-primary)] cursor-pointer"
            >
              <SwitchPrimitive.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-[var(--text-primary)] transition-transform data-[state=checked]:translate-x-5 data-[state=checked]:bg-[var(--on-accent-primary)]" />
            </SwitchPrimitive.Root>
          </div>

          <TextInput
            label="Hatırlatma Saati"
            type="time"
            disabled={!dailyEnabled}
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

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3 py-2 text-[12px] text-[var(--text-secondary)]">
            <span>Saat dilimi: {savedTz}</span>
            {savedTz !== browserTz && (
              <Button
                variant="ghost"
                size="sm"
                onClick={async () => {
                  try {
                    const res = await socialApi.updateProfile({ timezone: browserTz });
                    setUser(res.user);
                    setSavedTz(browserTz);
                    toast.success('Saat dilimi cihazla eşitlendi.');
                  } catch {
                    toast.error('Saat dilimi güncellenemedi.');
                  }
                }}
              >
                Cihazla Eşitle ({browserTz})
              </Button>
            )}
          </div>

          <Button type="submit" disabled={!isDirty} loading={saving}>
            Tercihleri Kaydet
          </Button>
        </SurfaceCard>
      </form>
    </div>
  );
}
