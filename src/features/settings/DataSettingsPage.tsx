import {
  Button,
  ConfirmationDialog,
  InlineBanner,
  SkeletonLoader,
  SurfaceCard,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { useHabitStore } from '@/features/habits/store';
import { ApiClientError } from '@/lib/api';
import { localDateIso } from '@shared/domain';
import { paceBackupSchema } from '@shared/schemas';
import { Download, RefreshCw, Trash2, Upload } from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from './SettingsHeader';

function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Henüz yok';
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function DataSettingsPage() {
  const user = useAuthStore((s) => s.user);
  const hydrated = useHabitStore((s) => s.hydrated);
  const habits = useHabitStore((s) => s.habits);
  const checkins = useHabitStore((s) => s.checkins);
  const syncState = useHabitStore((s) => s.syncState);
  const pendingCount = useHabitStore((s) => s.pendingCount);
  const lastSyncedAt = useHabitStore((s) => s.lastSyncedAt);
  const syncConflict = useHabitStore((s) => s.syncConflict);
  const flushPendingQueue = useHabitStore((s) => s.flushPendingQueue);
  const syncFromServer = useHabitStore((s) => s.syncFromServer);
  const resolveConflictKeepLocal = useHabitStore((s) => s.resolveConflictKeepLocal);
  const resolveConflictUseServer = useHabitStore((s) => s.resolveConflictUseServer);
  const migrateGuestToCloud = useHabitStore((s) => s.migrateGuestToCloud);
  const discardGuestHabits = useHabitStore((s) => s.discardGuestHabits);
  const refreshCacheFromServer = useHabitStore((s) => s.refreshCacheFromServer);
  const exportBackup = useHabitStore((s) => s.exportBackup);
  const importBackup = useHabitStore((s) => s.importBackup);
  const clearAllLocal = useHabitStore((s) => s.clearAllLocal);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [syncingNow, setSyncingNow] = useState(false);
  const [migratingGuest, setMigratingGuest] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    rawJson: string;
    habitsCount: number;
    checkinsCount: number;
  } | null>(null);
  const [importing, setImporting] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  if (!hydrated) {
    return (
      <div className="mx-auto flex max-w-[600px] flex-col gap-5">
        <SettingsHeader title={user ? 'Eşitleme ve Veri' : 'Veri ve Yedekleme'} />
        <SkeletonLoader count={3} />
      </div>
    );
  }

  const guestHabitsCount = user ? habits.filter((h) => h.userId === 'guest-local').length : 0;

  const handleSyncNow = async () => {
    setSyncingNow(true);
    try {
      await flushPendingQueue();
      await syncFromServer();
      toast.success('Bulut eşitleme tamamlandı.');
    } catch {
      toast.error('Eşitleme sırasında hata oluştu.');
    } finally {
      setSyncingNow(false);
    }
  };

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

  const handleFileSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const rawJson = await file.text();
      const parsed = paceBackupSchema.parse(JSON.parse(rawJson));
      setPendingImport({
        rawJson,
        habitsCount: parsed.habits.length,
        checkinsCount: parsed.checkins.length,
      });
    } catch {
      toast.error('Seçilen JSON yedek dosyası geçersiz veya bozuk.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport) return;
    setImporting(true);
    try {
      const res = await importBackup(pendingImport.rawJson);
      setPendingImport(null);
      toast.success(`${res.habitsCount} alışkanlık ve ${res.checkinsCount} kayıt içe aktarıldı.`);
    } catch (err) {
      toast.error(
        err instanceof ApiClientError
          ? err.message
          : 'Yedek sunucuya aktarılamadı; bağlantını kontrol et.',
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-[600px] flex-col gap-5">
      <SettingsHeader title={user ? 'Eşitleme ve Veri' : 'Veri ve Yedekleme'} />

      {user && (
        <SurfaceCard padding="lg" className="flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="type-section font-semibold text-[var(--text-primary)]">
              Bulut Eşitleme
            </h2>
            <span className="type-caption font-semibold text-[var(--text-secondary)]">
              {syncState === 'offline'
                ? 'Çevrimdışı'
                : syncState === 'error'
                  ? 'Hata'
                  : syncState === 'syncing'
                    ? 'Eşitleniyor'
                    : 'Çevrimiçi'}
            </span>
          </div>
          <p className="type-body text-[var(--text-secondary)]">
            Son eşitleme: <strong>{formatSyncTime(lastSyncedAt)}</strong> · Bekleyen işlem:{' '}
            <strong className="font-mono-num">{pendingCount}</strong>
          </p>

          {syncConflict && (
            <InlineBanner tone="warning" role="alert">
              <div className="flex flex-col gap-2">
                <span>
                  <strong>{syncConflict.habitName}</strong> ({syncConflict.day}) için cihazdaki
                  değer ({syncConflict.localValue}) ile sunucu çakıştı.
                </span>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => void resolveConflictKeepLocal()}
                  >
                    Cihazdakini Koru
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => void resolveConflictUseServer()}>
                    Sunucudakini Al
                  </Button>
                </div>
              </div>
            </InlineBanner>
          )}

          {guestHabitsCount > 0 && (
            <InlineBanner tone="warning">
              <div className="flex flex-col gap-2">
                <span>
                  Cihazda buluta aktarılmamış <strong>{guestHabitsCount}</strong> yerel alışkanlık
                  var. Bunlar işlenene kadar bulut eşitleme bekletilir.
                </span>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    loading={migratingGuest}
                    onClick={async () => {
                      setMigratingGuest(true);
                      try {
                        await migrateGuestToCloud(false);
                        toast.success('Yerel alışkanlıklar bulut hesabına aktarıldı.');
                      } finally {
                        setMigratingGuest(false);
                      }
                    }}
                  >
                    Tümünü Aktar
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={migratingGuest}
                    onClick={async () => {
                      setMigratingGuest(true);
                      try {
                        await migrateGuestToCloud(true);
                        toast.success('Yeni alışkanlıklar aktarıldı.');
                      } finally {
                        setMigratingGuest(false);
                      }
                    }}
                  >
                    Aynı Adları Atla
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={migratingGuest}
                    onClick={async () => {
                      setMigratingGuest(true);
                      try {
                        await discardGuestHabits();
                        toast.success('Yerel taslaklar temizlendi ve bulut verisi indirildi.');
                      } finally {
                        setMigratingGuest(false);
                      }
                    }}
                  >
                    Yerel Taslakları Sil
                  </Button>
                </div>
              </div>
            </InlineBanner>
          )}

          <Button
            variant="secondary"
            className="w-full sm:w-fit"
            loading={syncingNow}
            disabled={syncState === 'offline'}
            onClick={() => void handleSyncNow()}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Şimdi Eşitle</span>
          </Button>
        </SurfaceCard>
      )}

      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <h2 className="type-section font-semibold text-[var(--text-primary)]">JSON Yedekleme</h2>
        <p className="type-body text-[var(--text-secondary)]">
          Mevcut veri: <strong className="font-mono-num">{habits.length}</strong> alışkanlık ·{' '}
          <strong className="font-mono-num">{checkins.length}</strong> kayıt. Tüm geçmişini JSON
          dosyası olarak dışa veya içe aktarabilirsin.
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
            onChange={(e) => void handleFileSelect(e)}
          />
        </div>
      </SurfaceCard>

      <SurfaceCard padding="lg" className="flex flex-col gap-3 border-[var(--status-danger)]">
        <h2 className="type-section font-semibold text-[var(--status-danger-text)]">
          {user ? 'Cihaz Önbelleğini Sıfırla' : 'Yerel Verileri Temizle'}
        </h2>
        <p className="type-body text-[var(--text-secondary)]">
          {user
            ? 'Bu cihazdaki yerel önbelleği temizler ve hesabındaki verileri buluttan yeniden indirir. Hesabındaki veriler silinmez.'
            : 'Bu cihazdaki tüm yerel alışkanlıkları ve kayıtları kalıcı olarak siler.'}
        </p>
        <Button variant="danger" className="w-full sm:w-fit" onClick={() => setConfirmClear(true)}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          <span>{user ? 'Önbelleği Sıfırla ve Yenile' : 'Tüm Yerel Verileri Sil'}</span>
        </Button>
      </SurfaceCard>

      <ConfirmationDialog
        open={Boolean(pendingImport)}
        onOpenChange={(open) => !open && setPendingImport(null)}
        title="Yedek içe aktarılsın mı?"
        description={
          pendingImport
            ? user
              ? `Dosyada ${pendingImport.habitsCount} alışkanlık ve ${pendingImport.checkinsCount} kayıt bulundu. Mevcut bulut verilerinle birleştirilecek.`
              : `Dosyada ${pendingImport.habitsCount} alışkanlık ve ${pendingImport.checkinsCount} kayıt bulundu. Bu cihazdaki mevcut yerel verilerin yerini alacak.`
            : ''
        }
        confirmLabel="İçe Aktar"
        busy={importing}
        onConfirm={() => void handleConfirmImport()}
      />

      <ConfirmationDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title={user ? 'Cihaz önbelleği yenilensin mi?' : 'Tüm yerel veriler silinsin mi?'}
        description={
          user
            ? pendingCount > 0
              ? `Dikkat: Henüz eşitlenmemiş ${pendingCount} değişikliğin var. Sıfırlarsan bu değişiklikler kaybolur ve buluttaki son durum indirilir.`
              : 'Yerel önbellek temizlenip buluttaki verilerin yeniden indirilecek.'
            : 'Bu işlem geri alınamaz. Devam etmeden önce JSON yedeği alman önerilir.'
        }
        confirmLabel={user ? 'Sıfırla ve Yenile' : 'Verileri Sil'}
        destructive
        busy={clearing}
        onConfirm={async () => {
          setClearing(true);
          try {
            if (user) {
              await refreshCacheFromServer();
              toast.success('Cihaz önbelleği bulutla yenilendi.');
            } else {
              await clearAllLocal();
              toast.success('Yerel veriler temizlendi.');
            }
            setConfirmClear(false);
          } catch {
            toast.error('İşlem tamamlanamadı.');
          } finally {
            setClearing(false);
          }
        }}
      />
    </div>
  );
}
