import {
  Button,
  IconButton,
  InlineBanner,
  SegmentedControl,
  SurfaceCard,
  TextInput,
} from '@/components/ui';
import { useHabitStore } from '@/features/habits/store';
import { ApiClientError } from '@/lib/api';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  type LoginInput,
  type RecoverPasswordInput,
  type RegisterInput,
  loginSchema,
  recoverPasswordSchema,
  registerSchema,
} from '@shared/schemas';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { ArrowLeft, Check, Copy, Eye, EyeOff, KeyRound, LogIn } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useAuthStore } from './authStore';

export function AuthPage() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { redirect?: string };
  const login = useAuthStore((s) => s.login);
  const register = useAuthStore((s) => s.register);
  const recover = useAuthStore((s) => s.recover);
  const syncFromServer = useHabitStore((s) => s.syncFromServer);
  const guestCount = useHabitStore((s) => s.habits.length);

  const [mode, setMode] = useState<'login' | 'register' | 'recover'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [recoverySaved, setRecoverySaved] = useState(false);

  const loginForm = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const registerForm = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { email: '', password: '' },
  });

  const recoverForm = useForm<RecoverPasswordInput>({
    resolver: zodResolver(recoverPasswordSchema),
    defaultValues: { email: '', recoveryCode: '', newPassword: '' },
  });

  const finishAuth = async () => {
    await syncFromServer();
    if (search.redirect?.startsWith('/')) {
      void navigate({ to: search.redirect as '/' });
    } else {
      void navigate({ to: '/' });
    }
  };

  const handleLogin = loginForm.handleSubmit(async (data) => {
    setFormError(null);
    try {
      await login(data);
      toast.success('Tekrar hoş geldin.');
      await finishAuth();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Giriş yapılamadı.');
    }
  });

  const handleRegister = registerForm.handleSubmit(async (data) => {
    setFormError(null);
    try {
      const res = await register(data);
      setRecoveryCode(res.recoveryCode);
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Hesap oluşturulamadı.');
    }
  });

  const handleRecover = recoverForm.handleSubmit(async (data) => {
    setFormError(null);
    try {
      const res = await recover(data);
      setRecoveryCode(res.recoveryCode);
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Kurtarma işlemi başarısız.');
    }
  });

  if (recoveryCode) {
    return (
      <div className="mx-auto flex max-w-[460px] flex-col gap-5 py-4">
        <h1 className="text-[22px] font-bold text-[var(--text-primary)]">Kurtarma Kodunu Sakla</h1>
        <InlineBanner tone="warning">
          Bu tek kullanımlık kod şifreni unuttuğunda hesabını kurtarmanı sağlar. Tekrar gösterilmez.
        </InlineBanner>
        <SurfaceCard padding="lg" className="flex flex-col gap-4">
          <div className="rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3.5 font-mono-num text-[14px] font-semibold tracking-wide text-[var(--text-primary)] break-all">
            {recoveryCode}
          </div>
          <Button
            variant="secondary"
            onClick={async () => {
              await navigator.clipboard?.writeText(recoveryCode);
              toast.success('Kurtarma kodu kopyalandı.');
            }}
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
            <span>Kodu Kopyala</span>
          </Button>
          <label className="flex items-center gap-2.5 text-[13px] font-medium text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={recoverySaved}
              onChange={(e) => setRecoverySaved(e.target.checked)}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
            <span>Kurtarma kodumu güvenli bir yere kaydettim.</span>
          </label>
          <Button size="lg" disabled={!recoverySaved} onClick={() => void finishAuth()}>
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>Devam Et</span>
          </Button>
        </SurfaceCard>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[440px] flex-col gap-5 py-4">
      <div className="flex items-center gap-2">
        <IconButton label="Geri dön" onClick={() => void navigate({ to: '/' })}>
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </IconButton>
        <h1 className="text-[20px] font-bold text-[var(--text-primary)]">
          {mode === 'login'
            ? 'Giriş Yap'
            : mode === 'register'
              ? 'Hesap Oluştur'
              : 'Şifre Kurtarma'}
        </h1>
      </div>

      {mode !== 'recover' && (
        <SegmentedControl<'login' | 'register'>
          ariaLabel="Oturum türü"
          fullWidth
          value={mode}
          onChange={(v) => {
            setFormError(null);
            setMode(v);
          }}
          options={[
            { value: 'login', label: 'Giriş Yap' },
            { value: 'register', label: 'Kayıt Ol' },
          ]}
        />
      )}

      {guestCount > 0 && (
        <InlineBanner tone="info">
          Cihazındaki <strong className="font-mono-num">{guestCount}</strong> yerel alışkanlık giriş
          sonrası onayınla hesabına aktarılacaktır.
        </InlineBanner>
      )}

      {formError && (
        <InlineBanner tone="danger" role="alert">
          {formError}
        </InlineBanner>
      )}

      {mode === 'login' && (
        <form onSubmit={handleLogin} noValidate>
          <SurfaceCard padding="lg" className="flex flex-col gap-4">
            <TextInput
              label="E-posta"
              type="email"
              autoComplete="email"
              placeholder="ornek@eposta.com"
              error={loginForm.formState.errors.email?.message}
              {...loginForm.register('email')}
            />
            <div className="relative">
              <TextInput
                label="Şifre"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Şifren"
                error={loginForm.formState.errors.password?.message}
                {...loginForm.register('password')}
                className="pr-12"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-[31px] flex h-[40px] w-[40px] items-center justify-center text-[var(--text-muted)] cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <Button type="submit" size="lg" loading={loginForm.formState.isSubmitting}>
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Giriş Yap</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setFormError(null);
                setMode('recover');
              }}
            >
              Şifremi unuttum · Kurtarma kodu kullan
            </Button>
          </SurfaceCard>
        </form>
      )}

      {mode === 'register' && (
        <form onSubmit={handleRegister} noValidate>
          <SurfaceCard padding="lg" className="flex flex-col gap-4">
            <TextInput
              label="E-posta"
              type="email"
              autoComplete="email"
              placeholder="ornek@eposta.com"
              error={registerForm.formState.errors.email?.message}
              {...registerForm.register('email')}
            />
            <TextInput
              label="Şifre"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="En az 8 karakter"
              error={registerForm.formState.errors.password?.message}
              {...registerForm.register('password')}
            />
            <Button type="submit" size="lg" loading={registerForm.formState.isSubmitting}>
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Hesap Oluştur</span>
            </Button>
          </SurfaceCard>
        </form>
      )}

      {mode === 'recover' && (
        <form onSubmit={handleRecover} noValidate>
          <SurfaceCard padding="lg" className="flex flex-col gap-4">
            <TextInput
              label="E-posta"
              type="email"
              error={recoverForm.formState.errors.email?.message}
              {...recoverForm.register('email')}
            />
            <TextInput
              label="Kurtarma Kodu"
              placeholder="XXXXXXXX-XXXXXXXX-..."
              error={recoverForm.formState.errors.recoveryCode?.message}
              {...recoverForm.register('recoveryCode')}
            />
            <TextInput
              label="Yeni Şifre"
              type="password"
              placeholder="En az 8 karakter"
              error={recoverForm.formState.errors.newPassword?.message}
              {...recoverForm.register('newPassword')}
            />
            <Button type="submit" size="lg" loading={recoverForm.formState.isSubmitting}>
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              <span>Şifreyi Sıfırla</span>
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setMode('login')}>
              Giriş ekranına dön
            </Button>
          </SurfaceCard>
        </form>
      )}

      <Button variant="ghost" onClick={() => void navigate({ to: '/' })}>
        Misafir Olarak Devam Et
      </Button>
    </div>
  );
}
