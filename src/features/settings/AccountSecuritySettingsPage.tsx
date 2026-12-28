import {
  Button,
  ConfirmationDialog,
  InlineBanner,
  SegmentedControl,
  SkeletonLoader,
  SurfaceCard,
  TextInput,
  buttonClasses,
} from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { useHabitStore } from '@/features/habits/store';
import { ApiClientError, authApi, socialApi } from '@/lib/api';
import { usernameSchema } from '@shared/schemas';
import { Link, useNavigate } from '@tanstack/react-router';
import { LogOut, Trash2 } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from './SettingsHeader';

export function AccountSecuritySettingsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const authInitialized = useAuthStore((s) => s.initialized);
  const setUser = useAuthStore((s) => s.setUser);
  const checkSession = useAuthStore((s) => s.checkSession);
  const logoutAll = useAuthStore((s) => s.logoutAll);
  const pendingCount = useHabitStore((s) => s.pendingCount);

  const syncedUserIdRef = useRef<string | null>(null);
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [confirmUsernameOpen, setConfirmUsernameOpen] = useState(false);

  const [passResetMode, setPassResetMode] = useState<'password' | 'otp'>('password');
  const [currentPass, setCurrentPass] = useState('');
  const [passOtpSent, setPassOtpSent] = useState(false);
  const [passOtp, setPassOtp] = useState('');
  const [sendingPassOtp, setSendingPassOtp] = useState(false);
  const [newPass, setNewPass] = useState('');
  const [savingPass, setSavingPass] = useState(false);

  const [confirmLogoutAllOpen, setConfirmLogoutAllOpen] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  const [deleteMethod, setDeleteMethod] = useState<'password' | 'otp'>(
    user?.hasPassword ? 'password' : 'otp',
  );
  const [confirmPass, setConfirmPass] = useState('');
  const [deleteOtpSent, setDeleteOtpSent] = useState(false);
  const [deleteOtp, setDeleteOtp] = useState('');
  const [deleteDevCode, setDeleteDevCode] = useState<string | null>(null);
  const [sendingDeleteOtp, setSendingDeleteOtp] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [blockingGroups, setBlockingGroups] = useState<Array<{ id: string; name: string }>>([]);

  useEffect(() => {
    if (!user) {
      syncedUserIdRef.current = null;
      return;
    }
    if (syncedUserIdRef.current !== user.id) {
      syncedUserIdRef.current = user.id;
      setDisplayName(user.displayName ?? '');
      setUsername(user.username ?? '');
      setDeleteMethod(user.hasPassword ? 'password' : 'otp');
    }
  }, [user]);

  if (!authInitialized) {
    return (
      <div className="mx-auto flex max-w-[600px] flex-col gap-5">
        <SettingsHeader title="Hesap ve Güvenlik" />
        <SkeletonLoader count={3} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto flex max-w-[600px] flex-col gap-5">
        <SettingsHeader title="Hesap ve Güvenlik" />
        <InlineBanner
          tone="info"
          action={
            <Link to="/auth" className={buttonClasses('primary', 'sm')}>
              Giriş Yap
            </Link>
          }
        >
          Profil bilgileri, şifre ve hesap yönetimi oturum açtığında kullanılabilir.
        </InlineBanner>
      </div>
    );
  }

  const usernameLocked = Boolean(user.usernameChangedAt);
  const trimmedUsername = username.trim().toLowerCase();
  const usernameChanged = !usernameLocked && trimmedUsername !== (user.username ?? '');
  const displayNameChanged = displayName.trim() !== (user.displayName ?? '');
  const profileDirty = displayNameChanged || usernameChanged;

  const commitProfileSave = async () => {
    setSavingProfile(true);
    try {
      const res = await socialApi.updateProfile({
        displayName: displayName.trim(),
        ...(usernameChanged ? { username: trimmedUsername } : {}),
      });
      setUser(res.user);
      setDisplayName(res.user.displayName ?? '');
      setUsername(res.user.username ?? '');
      setConfirmUsernameOpen(false);
      toast.success('Profil güncellendi.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Güncellenemedi.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleProfileSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!profileDirty) return;
    if (usernameChanged) {
      const parsed = usernameSchema.safeParse(trimmedUsername);
      if (!parsed.success) {
        toast.error(parsed.error.issues[0]?.message ?? 'Geçersiz kullanıcı adı.');
        return;
      }
      setConfirmUsernameOpen(true);
      return;
    }
    void commitProfileSave();
  };

  const handleSendPasswordOtp = async () => {
    setSendingPassOtp(true);
    try {
      const res = await authApi.requestOtp(user.email, 'login');
      setPassOtpSent(true);
      if (res.devCode) {
        toast.info(`Geliştirme kodu: ${res.devCode}`);
      } else {
        toast.success('Doğrulama kodu e-postana gönderildi.');
      }
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Kod gönderilemedi.');
    } finally {
      setSendingPassOtp(false);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (newPass.length < 8) {
      toast.error('Yeni şifre en az 8 karakter olmalıdır.');
      return;
    }
    setSavingPass(true);
    try {
      await authApi.setPassword(
        newPass,
        user.hasPassword
          ? passResetMode === 'otp'
            ? { otpCode: passOtp }
            : { currentPassword: currentPass }
          : undefined,
      );
      toast.success('Şifre kaydedildi.');
      setNewPass('');
      setCurrentPass('');
      setPassOtp('');
      setPassOtpSent(false);
      setPassResetMode('password');
      await checkSession();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Şifre kaydedilemedi.');
    } finally {
      setSavingPass(false);
    }
  };

  const handleSendDeleteOtp = async () => {
    setSendingDeleteOtp(true);
    try {
      const res = await authApi.requestOtp(user.email, 'delete_account');
      setDeleteOtpSent(true);
      setDeleteDevCode(res.devCode ?? null);
      toast.success('Silme onay kodu e-postana gönderildi.');
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Kod gönderilemedi.');
    } finally {
      setSendingDeleteOtp(false);
    }
  };

  const canSubmitPassword =
    newPass.length >= 8 &&
    (!user.hasPassword ||
      (passResetMode === 'password' ? currentPass.length > 0 : passOtp.length === 6));

  const canDelete =
    deleteMethod === 'password' && user.hasPassword
      ? confirmPass.length > 0
      : deleteOtp.length === 6;

  return (
    <div className="mx-auto flex max-w-[600px] flex-col gap-5">
      <SettingsHeader title="Hesap ve Güvenlik" />

      <form onSubmit={handleProfileSubmit}>
        <SurfaceCard padding="lg" className="flex flex-col gap-4">
          <h2 className="type-section font-semibold text-[var(--text-primary)]">
            Kimlik Bilgileri
          </h2>

          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3.5 py-2.5">
            <div className="type-caption font-semibold text-[var(--text-secondary)]">E-posta</div>
            <div className="type-label font-medium text-[var(--text-primary)]">{user.email}</div>
            <div className="type-caption text-[var(--text-muted)]">
              Varsayılan giriş yöntemi: 6 haneli e-posta kodu
            </div>
          </div>

          <TextInput
            label="Görünen Ad"
            value={displayName}
            maxLength={40}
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
                ? `@${user.username} kullanıcı adın bir kez değiştirildiği için artık sabit.`
                : 'Otomatik atanan kullanıcı adını yalnızca 1 kez değiştirebilirsin.'
            }
          />

          <Button type="submit" disabled={!profileDirty} loading={savingProfile}>
            Değişiklikleri Kaydet
          </Button>
        </SurfaceCard>
      </form>

      <form onSubmit={handlePasswordSubmit}>
        <SurfaceCard padding="lg" className="flex flex-col gap-3.5">
          <h2 className="type-section font-semibold text-[var(--text-primary)]">
            {user.hasPassword ? 'Yedek Şifreyi Güncelle' : 'İsteğe Bağlı Şifre Belirle'}
          </h2>
          <p className="type-body text-[var(--text-secondary)]">
            Varsayılan olarak e-postana gelen 6 haneli kod ile giriş yaparsın. İstersen yedek olarak
            şifre belirleyebilir veya güncelleyebilirsin.
          </p>

          {user.hasPassword && (
            <SegmentedControl<'password' | 'otp'>
              ariaLabel="Şifre doğrulama yöntemi"
              fullWidth
              value={passResetMode}
              onChange={setPassResetMode}
              options={[
                { value: 'password', label: 'Mevcut şifreyle' },
                { value: 'otp', label: 'E-posta koduyla sıfırla' },
              ]}
            />
          )}

          {user.hasPassword && passResetMode === 'password' && (
            <TextInput
              label="Mevcut Şifre"
              type="password"
              value={currentPass}
              onChange={(e) => setCurrentPass(e.target.value)}
              autoComplete="current-password"
            />
          )}

          {user.hasPassword && passResetMode === 'otp' && (
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  loading={sendingPassOtp}
                  onClick={() => void handleSendPasswordOtp()}
                >
                  {passOtpSent ? 'Kodu Tekrar Gönder' : 'E-postama Kod Gönder'}
                </Button>
              </div>
              {passOtpSent && (
                <TextInput
                  label="6 Haneli Doğrulama Kodu"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="123456"
                  value={passOtp}
                  onChange={(e) => setPassOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
              )}
            </div>
          )}

          <TextInput
            label="Yeni Şifre (en az 8 karakter)"
            type="password"
            value={newPass}
            onChange={(e) => setNewPass(e.target.value)}
            autoComplete="new-password"
          />

          <Button type="submit" disabled={!canSubmitPassword} loading={savingPass}>
            {user.hasPassword ? 'Şifreyi Güncelle' : 'Şifre Belirle'}
          </Button>
        </SurfaceCard>
      </form>

      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <h2 className="type-section font-semibold text-[var(--text-primary)]">Aktif Oturumlar</h2>
        <p className="type-body text-[var(--text-secondary)]">
          Diğer tarayıcı ve cihazlardaki tüm oturumları kapatır. Bu cihazdaki oturumun da sonlanır.
        </p>
        <Button
          variant="secondary"
          className="w-full sm:w-fit"
          onClick={() => setConfirmLogoutAllOpen(true)}
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          <span>Tüm Cihazlardan Çıkış Yap</span>
        </Button>
      </SurfaceCard>

      <SurfaceCard padding="lg" className="flex flex-col gap-3.5 border-[var(--status-danger)]">
        <h2 className="type-section font-semibold text-[var(--status-danger-text)]">
          Hesabı Kalıcı Olarak Sil
        </h2>
        <p className="type-body text-[var(--text-secondary)]">
          Hesabın, tüm alışkanlıkların ve grup verilerin kalıcı olarak silinir.
        </p>

        {blockingGroups.length > 0 && (
          <InlineBanner tone="danger" role="alert">
            <div className="flex flex-col gap-1.5">
              <span>
                Hesabını silmeden önce yöneticisi olduğun şu grupları başka bir üyeye devretmelisin:
              </span>
              <div className="flex flex-wrap gap-2">
                {blockingGroups.map((g) => (
                  <Link
                    key={g.id}
                    to="/social/groups/$groupId"
                    params={{ groupId: g.id }}
                    className="font-semibold underline"
                  >
                    {g.name}
                  </Link>
                ))}
              </div>
            </div>
          </InlineBanner>
        )}

        {user.hasPassword && (
          <SegmentedControl<'password' | 'otp'>
            ariaLabel="Silme doğrulama yöntemi"
            fullWidth
            value={deleteMethod}
            onChange={setDeleteMethod}
            options={[
              { value: 'password', label: 'Şifreyle onayla' },
              { value: 'otp', label: 'E-posta koduyla onayla' },
            ]}
          />
        )}

        {deleteMethod === 'password' && user.hasPassword ? (
          <TextInput
            label="Onay için mevcut şifreni gir"
            type="password"
            value={confirmPass}
            onChange={(e) => setConfirmPass(e.target.value)}
          />
        ) : (
          <div className="flex flex-col gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              className="w-fit"
              loading={sendingDeleteOtp}
              onClick={() => void handleSendDeleteOtp()}
            >
              {deleteOtpSent ? 'Kodu Tekrar Gönder' : 'E-postama Silme Kodu Gönder'}
            </Button>
            {deleteOtpSent && (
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
          className="w-full sm:w-fit"
          disabled={!canDelete}
          onClick={() => setConfirmDeleteOpen(true)}
        >
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          <span>Hesabı Kalıcı Olarak Sil</span>
        </Button>
      </SurfaceCard>

      <ConfirmationDialog
        open={confirmUsernameOpen}
        onOpenChange={setConfirmUsernameOpen}
        title="Kullanıcı adı sabitlensin mi?"
        description={`Kullanıcı adını @${trimmedUsername} olarak değiştirmek üzeresin. Bu işlem yalnızca 1 kez yapılabilir ve sonrasında değiştirilemez.`}
        confirmLabel="Onayla ve Kaydet"
        busy={savingProfile}
        onConfirm={() => void commitProfileSave()}
      />

      <ConfirmationDialog
        open={confirmLogoutAllOpen}
        onOpenChange={setConfirmLogoutAllOpen}
        title="Tüm cihazlardan çıkış yapılsın mı?"
        description={
          pendingCount > 0
            ? `Dikkat: Bu cihazda eşitlenmemiş ${pendingCount} değişikliğin var. Tüm oturumları kapatırsan yerel bekleyen kayıtlar silinir.`
            : 'Tüm telefon ve tarayıcılardaki aktif oturumların kapatılacak.'
        }
        confirmLabel="Tümünden Çıkış Yap"
        destructive
        busy={loggingOutAll}
        onConfirm={async () => {
          setLoggingOutAll(true);
          try {
            await logoutAll();
            setConfirmLogoutAllOpen(false);
            toast.success('Tüm oturumlar kapatıldı.');
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Oturumlar kapatılamadı.');
          } finally {
            setLoggingOutAll(false);
          }
        }}
      />

      <ConfirmationDialog
        open={confirmDeleteOpen}
        onOpenChange={setConfirmDeleteOpen}
        title="Hesabın kalıcı olarak silinsin mi?"
        description="Bu işlem geri alınamaz. Tüm alışkanlıkların, grupların ve geçmiş kayıtların silinir."
        confirmLabel="Hesabı Sil"
        destructive
        busy={deletingAccount}
        onConfirm={async () => {
          setDeletingAccount(true);
          try {
            await authApi.deleteAccount(
              deleteMethod === 'password' && user.hasPassword
                ? { password: confirmPass }
                : { otpCode: deleteOtp },
            );
            await useHabitStore.getState().clearAllLocal();
            useAuthStore.getState().setUser(null);
            setConfirmDeleteOpen(false);
            toast.success('Hesap kalıcı olarak silindi.');
            void navigate({ to: '/onboarding' });
          } catch (err) {
            setConfirmDeleteOpen(false);
            if (err instanceof ApiClientError && err.code === 'TRANSFER_REQUIRED') {
              const details = err.details as
                | { groups?: Array<{ id: string; name: string }> }
                | undefined;
              setBlockingGroups(details?.groups ?? []);
            }
            toast.error(err instanceof ApiClientError ? err.message : 'Hesap silinemedi.');
          } finally {
            setDeletingAccount(false);
          }
        }}
      />
    </div>
  );
}
