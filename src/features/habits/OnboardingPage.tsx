import { Button, FilterChip, InlineBanner } from '@/components/ui';
import { STARTER_PRESETS } from '@shared/domain';
import { useNavigate } from '@tanstack/react-router';
import { ArrowRight, Check } from 'lucide-react';
import { useState } from 'react';
import { useHabitStore } from './store';

const MAX_STARTER_HABITS = 3;

export function OnboardingPage() {
  const navigate = useNavigate();
  const completeOnboarding = useHabitStore((s) => s.completeOnboarding);
  const skipOnboarding = useHabitStore((s) => s.skipOnboarding);
  const storageError = useHabitStore((s) => s.storageError);

  const [step, setStep] = useState<1 | 2>(1);
  const [selected, setSelected] = useState<string[]>(['water', 'reading']);
  const [busy, setBusy] = useState(false);
  const [limitHint, setLimitHint] = useState(false);

  const togglePreset = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) {
        setLimitHint(false);
        return prev.filter((p) => p !== id);
      }
      if (prev.length >= MAX_STARTER_HABITS) {
        setLimitHint(true);
        return prev;
      }
      setLimitHint(false);
      return [...prev, id];
    });
  };

  const handleSkip = async () => {
    await skipOnboarding();
    void navigate({ to: '/' });
  };

  const handleContinue = async () => {
    setBusy(true);
    try {
      await completeOnboarding(selected);
      void navigate({ to: '/' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[82dvh] max-w-[460px] flex-col justify-between py-4">
      <div className="flex items-center justify-between">
        <span className="text-[18px] font-bold tracking-tight text-[var(--text-primary)]">
          PACE
        </span>
        <Button variant="ghost" size="sm" onClick={handleSkip}>
          Atla
        </Button>
      </div>

      {storageError ? (
        <InlineBanner tone="danger" role="alert">
          {storageError}
        </InlineBanner>
      ) : null}

      {step === 1 ? (
        <div key="onboard-1" className="tab-enter my-auto flex flex-col gap-3">
          <h1 className="text-[28px] font-bold leading-tight tracking-tight text-[var(--text-primary)]">
            Sakin ve sürdürülebilir bir düzen kur.
          </h1>
          <p className="text-[15px] leading-relaxed text-[var(--text-secondary)]">
            Her gün ne yapacağını bil, karmaşa ve gürültü olmadan ilerle. Hesap açmadan hemen
            başlayabilirsin.
          </p>
        </div>
      ) : (
        <div key="onboard-2" className="tab-enter my-auto flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <h1 className="text-[24px] font-bold leading-tight tracking-tight text-[var(--text-primary)]">
              Başlangıç için 1–3 alışkanlık seç
            </h1>
            <p className="text-[14px] text-[var(--text-secondary)]">
              İstediğin zaman düzenleyebilir veya yenisini ekleyebilirsin.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {STARTER_PRESETS.map((preset) => (
              <FilterChip
                key={preset.id}
                label={`${preset.label} · ${preset.subtitle}`}
                selected={selected.includes(preset.id)}
                onClick={() => togglePreset(preset.id)}
              />
            ))}
          </div>
          {limitHint ? (
            <output className="text-[12px] text-[var(--text-secondary)]">
              En fazla 3 alışkanlık seçebilirsin.
            </output>
          ) : null}
        </div>
      )}

      <div className="flex flex-col gap-3">
        {step === 1 ? (
          <Button size="lg" onClick={() => setStep(2)}>
            <span>Başla</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
        ) : (
          <Button size="lg" loading={busy} onClick={handleContinue}>
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>
              {selected.length > 0
                ? `Seçilenlerle Devam Et (${selected.length})`
                : 'Kendi alışkanlığımı ekleyeceğim'}
            </span>
          </Button>
        )}

        <Button variant="ghost" size="sm" onClick={() => void navigate({ to: '/auth' })}>
          Zaten hesabım var · Giriş yap
        </Button>
      </div>
    </div>
  );
}
