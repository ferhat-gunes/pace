import { Button, InlineBanner, SkeletonLoader, SurfaceCard, TextInput } from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { ApiClientError, notificationsApi } from '@/lib/api';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { Bell } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from './SettingsHeader';

export function NotificationSettingsPage() {
  const user = useAuthStore((s) => s.user);
  const authInitialized = useAuthStore((s) => s.initialized);
  const [loading, setLoading] = useState(Boolean(user));
  const [saving, setSaving] = useState(false);
  const [dailyEnabled, setDailyEnabled] = useState(true);
  const [socialEnabled, setSocialEnabled] = useState(true);
  const [reminderTime, setReminderTime] = useState('20:00');
  const [quietStart, setQuietStart] = useState('22:00');
  const [quietEnd, setQuietEnd] = useState('08:30');
  const [permStatus, setPermStatus] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );

  useEffect(() => {
    if (!authInitialized || !user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    notificationsApi
      .getPreferences()
      .then((res) => {
        setDailyEnabled(res.preferences.dailyEnabled);
        setSocialEnabled(res.preferences.socialEnabled);
        setReminderTime(res.preferences.reminderTime);
        setQuietStart(res.preferences.quietStart);
        setQuietEnd(res.preferences.quietEnd);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [authInitialized, user]);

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
    if (!user) return;
    setSaving(true);
    try {
      await notificationsApi.updatePreferences({
        dailyEnabled,
        socialEnabled,
        reminderTime,
        quietStart,
        quietEnd,
      });
      toast.success('Bildirim tercihleri kaydedildi.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Tercihler kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  if (!authInitialized || loading) {
    return (
      <div className="mx-auto flex max-w-[560px] flex-col gap-5">
        <SettingsHeader title="Bildirimler ve Hatırlatmalar" />
        <SkeletonLoader count={2} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto flex max-w-[560px] flex-col gap-5">
        <SettingsHeader title="Bildirimler ve Hatırlatmalar" />
        <InlineBanner tone="info">
          Bildirim ve hatırlatma tercihleri bulut hesabınla oturum açtığında kaydedilir.
        </InlineBanner>
      </div>
    );
  }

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
        <Button loading={saving} onClick={() => void handleSave()}>
          Kaydet
        </Button>
      </SurfaceCard>
    </div>
  );
}
