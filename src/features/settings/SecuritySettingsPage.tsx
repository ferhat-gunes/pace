import {
  Button,
  ConfirmationDialog,
  InlineBanner,
  SkeletonLoader,
  SurfaceCard,
  TextInput,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { useHabitStore } from '@/features/habits/store';
import { ApiClientError, authApi } from '@/lib/api';
import { useNavigate } from '@tanstack/react-router';
import { LogOut, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from './SettingsHeader';

export function SecuritySettingsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const authInitialized = useAuthStore((s) => s.initialized);
  const logoutAll = useAuthStore((s) => s.logoutAll);
  const clearAllLocal = useHabitStore((s) => s.clearAllLocal);

  const [newPass, setNewPass] = useState('');
  const [currentPass, setCurrentPass] = useState('');
  const [savingPass, setSavingPass] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [confirmPass, setConfirmPass] = useState('');
  const [deleteOtpSent, setDeleteOtpSent] = useState(false);
  const [deleteOtp, setDeleteOtp] = useState('');
  const [deleteDevCode, setDeleteDevCode] = useState<string | null>(null);

  if (!authInitialized) {
    return (
      <div className="mx-auto flex max-w-[560px] flex-col gap-5">
        <SettingsHeader title="Hesap Güvenliği" />
        <SkeletonLoader count={2} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto flex max-w-[560px] flex-col gap-5">
        <SettingsHeader title="Hesap Güvenliği" />
        <InlineBanner tone="info">
          Şifre belirleme ve hesap silme işlemleri oturum açtığında kullanılabilir.
        </InlineBanner>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[560px] flex-col gap-5">
      <SettingsHeader title="Hesap Güvenliği" />

      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
          {user.hasPassword ? 'Şifreyi Güncelle' : 'İsteğe Bağlı Şifre Belirle'}
        </h2>
        <p className="text-[13px] text-[var(--text-secondary)]">
          Varsayılan olarak e-postana gelen 6 haneli kod ile giriş yaparsın. İstersen yedek olarak
          şifre de belirleyebilirsin.
        </p>

        {user.hasPassword && (
          <TextInput
            label="Mevcut Şifre"
            type="password"
            value={currentPass}
            onChange={(e) => setCurrentPass(e.target.value)}
            autoComplete="current-password"
          />
        )}
        <TextInput
          label="Yeni Şifre (en az 8 karakter)"
          type="password"
          value={newPass}
          onChange={(e) => setNewPass(e.target.value)}
          autoComplete="new-password"
        />

        <Button
          loading={savingPass}
          onClick={async () => {
            setSavingPass(true);
            try {
              await authApi.setPassword(newPass, user.hasPassword ? currentPass : undefined);
              toast.success('Şifre kaydedildi.');
              setNewPass('');
              setCurrentPass('');
              await useAuthStore.getState().checkSession();
            } catch (err) {
              toast.error(err instanceof ApiClientError ? err.message : 'Şifre kaydedilemedi.');
            } finally {
              setSavingPass(false);
            }
          }}
        >
          {user.hasPassword ? 'Şifreyi Güncelle' : 'Şifre Belirle'}
        </Button>
      </SurfaceCard>

      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">Tüm Cihazlar</h2>
        <Button
          variant="secondary"
          className="w-fit"
          onClick={async () => {
            try {
              await logoutAll();
              toast.success('Tüm oturumlar kapatıldı.');
            } catch (err) {
              toast.error(err instanceof ApiClientError ? err.message : 'Oturumlar kapatılamadı.');
            }
          }}
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Tüm Cihazlardan Çıkış Yap</span>
        </Button>
      </SurfaceCard>

      <SurfaceCard padding="lg" className="flex flex-col gap-3 border-[var(--status-danger)]/40">
        <h2 className="text-[15px] font-semibold text-[var(--status-danger)]">Hesabı Sil</h2>
        <p className="text-[13px] text-[var(--text-secondary)]">
          Hesabın, tüm alışkanlıkların ve grup verilerin kalıcı olarak silinir.
        </p>

        {user.hasPassword ? (
          <TextInput
            label="Onay için mevcut şifreni gir"
            type="password"
            value={confirmPass}
            onChange={(e) => setConfirmPass(e.target.value)}
          />
        ) : (
          <div className="flex flex-col gap-2">
            {!deleteOtpSent ? (
              <Button
                variant="secondary"
                className="w-fit"
                onClick={async () => {
                  try {
                    const res = await authApi.requestOtp(user.email, 'delete_account');
                    setDeleteOtpSent(true);
                    setDeleteDevCode(res.devCode ?? null);
                    toast.success('Silme onay kodu e-postana gönderildi.');
                  } catch (err) {
                    toast.error(err instanceof ApiClientError ? err.message : 'Kod gönderilemedi.');
                  }
                }}
              >
                E-postama Silme Kodu Gönder
              </Button>
            ) : (
              <>
                {deleteDevCode && (
                  <InlineBanner tone="info">
                    Geliştirme kodu: <strong className="font-mono-num">{deleteDevCode}</strong>
                  </InlineBanner>
                )}
                <TextInput
                  label="6 Haneli Silme Kodu"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="123456"
                  value={deleteOtp}
                  onChange={(e) => setDeleteOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
              </>
            )}
          </div>
        )}

        <Button
          variant="danger"
          className="w-fit"
          disabled={user.hasPassword ? !confirmPass : deleteOtp.length !== 6}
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
            await authApi.deleteAccount(
              user.hasPassword ? { password: confirmPass } : { otpCode: deleteOtp },
            );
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
