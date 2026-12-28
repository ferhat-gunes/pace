import { Button, IconButton, InlineBanner, SurfaceCard, TextInput } from '@/components/ui';
import { useHabitStore } from '@/features/habits/store';
import { ApiClientError } from '@/lib/api';
import { zodResolver } from '@hookform/resolvers/zod';
import { type LoginInput, emailSchema, loginSchema } from '@shared/schemas';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { ArrowLeft, Eye, EyeOff, KeyRound, LogIn, Mail } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useAuthStore } from './authStore';

export const PENDING_REDIRECT_KEY = 'pace_pending_redirect';

function isSafeInternalPath(path: string | undefined | null): path is string {
  return Boolean(path?.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\'));
}

export function AuthPage() {
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { redirect?: string };
  const requestOtp = useAuthStore((s) => s.requestOtp);
  const verifyOtp = useAuthStore((s) => s.verifyOtp);
  const login = useAuthStore((s) => s.login);
  const user = useAuthStore((s) => s.user);
  const syncFromServer = useHabitStore((s) => s.syncFromServer);
  const guestCount = useHabitStore((s) =>
    user ? 0 : s.habits.filter((h) => h.userId === 'guest-local').length,
  );

  const [mode, setMode] = useState<'otp' | 'password'>('otp');
  const [otpStep, setOtpStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [devCodeHint, setDevCodeHint] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (isSafeInternalPath(search.redirect)) {
      try {
        sessionStorage.setItem(PENDING_REDIRECT_KEY, search.redirect);
      } catch {
        // ignore storage restrictions
      }
    }
  }, [search.redirect]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  const loginForm = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const finishAuth = async () => {
    await syncFromServer();
    let target = search.redirect;
    if (!target) {
      try {
        target = sessionStorage.getItem(PENDING_REDIRECT_KEY) ?? undefined;
      } catch {
        target = undefined;
      }
    }
    if (!target) {
      try {
        const pendingInvite = sessionStorage.getItem('pace:pending_invite_token');
        if (pendingInvite) target = `/invite/${pendingInvite}`;
      } catch {
        target = undefined;
      }
    }
    try {
      sessionStorage.removeItem(PENDING_REDIRECT_KEY);
      sessionStorage.removeItem('pace:pending_invite_token');
    } catch {
      // ignore
    }
    if (isSafeInternalPath(target)) {
      void navigate({ to: target as '/' });
    } else {
      void navigate({ to: '/' });
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Geçerli bir e-posta adresi gir.');
      return;
    }
    setBusy(true);
    try {
      const res = await requestOtp(parsed.data);
      setEmail(parsed.data);
      setOtpStep('code');
      setCooldown(res.cooldownSec || 60);
      setDevCodeHint(res.devCode ?? null);
      toast.success('6 haneli kod e-postana gönderildi.');
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Kod gönderilemedi.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const clean = code.replace(/\D/g, '').slice(0, 6);
    if (clean.length !== 6) {
      setFormError('6 haneli doğrulama kodunu gir.');
      return;
    }
    setBusy(true);
    try {
      const res = await verifyOtp(email, clean);
      toast.success(
        res.isNewUser
          ? `Hoş geldin! Kullanıcı adın: @${res.user.username ?? 'pace'}`
          : 'Tekrar hoş geldin.',
      );
      await finishAuth();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Kod doğrulanamadı.');
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordLogin = loginForm.handleSubmit(async (data) => {
    setFormError(null);
    try {
      await login(data);
      toast.success('Tekrar hoş geldin.');
      await finishAuth();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Giriş yapılamadı.');
    }
  });

  return (
    <div className="mx-auto flex max-w-[440px] flex-col gap-5 py-4">
      <div className="flex items-center gap-2">
        <IconButton label="Geri dön" onClick={() => void navigate({ to: '/' })}>
          <ArrowLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
        <h1 className="text-[20px] font-bold text-[var(--text-primary)]">
          {mode === 'otp' ? 'E-posta ile Giriş / Kayıt' : 'Şifre ile Giriş'}
        </h1>
      </div>

      {guestCount > 0 && (
        <InlineBanner tone="info">
          Cihazındaki <strong className="font-mono-num">{guestCount}</strong> yerel alışkanlık giriş
          sonrası onayınla hesabına aktarılacak.
        </InlineBanner>
      )}

      {formError && (
        <InlineBanner tone="danger" role="alert">
          {formError}
        </InlineBanner>
      )}

      {mode === 'otp' ? (
        otpStep === 'email' ? (
          <form onSubmit={handleSendOtp} noValidate>
            <SurfaceCard padding="lg" className="flex flex-col gap-4">
              <TextInput
                label="E-posta"
                type="email"
                autoComplete="email"
                placeholder="ornek@eposta.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                hint="Kayıtlı değilsen otomatik hesap açılır; şifre gerekmez."
              />
              <Button type="submit" size="lg" loading={busy}>
                <Mail className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Doğrulama Kodu Gönder</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFormError(null);
                  loginForm.setValue('email', email);
                  setMode('password');
                }}
              >
                <KeyRound className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Şifre ile gir</span>
              </Button>
            </SurfaceCard>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} noValidate>
            <SurfaceCard padding="lg" className="flex flex-col gap-4">
              <p className="text-[13px] text-[var(--text-secondary)]">
                <strong>{email}</strong> adresine gönderilen 6 haneli kodu gir. Gelmediyse spam
                klasörünü kontrol et.
              </p>
              {devCodeHint && (
                <InlineBanner tone="info">
                  Yerel geliştirme kodu: <strong className="font-mono-num">{devCodeHint}</strong>
                </InlineBanner>
              )}
              <TextInput
                label="6 Haneli Kod"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="font-mono-num text-center text-[18px] tracking-[0.25em]"
              />
              <Button type="submit" size="lg" loading={busy}>
                <LogIn className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                <span>Doğrula ve Devam Et</span>
              </Button>
              <div className="flex items-center justify-between gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={cooldown > 0 || busy}
                  onClick={(e) => void handleSendOtp(e)}
                >
                  {cooldown > 0 ? `Tekrar gönder (${cooldown}s)` : 'Kodu tekrar gönder'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setOtpStep('email');
                    setCode('');
                    setFormError(null);
                  }}
                >
                  E-postayı değiştir
                </Button>
              </div>
            </SurfaceCard>
          </form>
        )
      ) : (
        <form onSubmit={handlePasswordLogin} noValidate>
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
              <LogIn className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Giriş Yap</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setFormError(null);
                setMode('otp');
                setOtpStep('email');
              }}
            >
              <Mail className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>E-posta koduyla giriş yap</span>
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
