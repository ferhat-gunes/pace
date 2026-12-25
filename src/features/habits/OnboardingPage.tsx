import { Button, FilterChip } from '@/components/ui';
import { STARTER_PRESETS } from '@shared/domain';
import { useNavigate } from '@tanstack/react-router';
import { ArrowRight, Check } from 'lucide-react';
import { AnimatePresence, m } from 'motion/react';
import { useState } from 'react';
import { useHabitStore } from './store';

export function OnboardingPage() {
  const navigate = useNavigate();
  const completeOnboarding = useHabitStore((s) => s.completeOnboarding);
  const skipOnboarding = useHabitStore((s) => s.skipOnboarding);

  const [step, setStep] = useState<1 | 2>(1);
  const [selected, setSelected] = useState<string[]>(['water', 'reading']);
  const [busy, setBusy] = useState(false);

  const togglePreset = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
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

      <AnimatePresence mode="wait">
        {step === 1 ? (
          <m.div
            key="onboard-1"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="my-auto flex flex-col gap-3"
          >
            <h1 className="text-[28px] font-bold leading-tight tracking-tight text-[var(--text-primary)]">
              Sakin ve sürdürülebilir bir düzen kur.
            </h1>
            <p className="text-[15px] leading-relaxed text-[var(--text-secondary)]">
              Her gün ne yapacağını bil, karmaşa ve gürültü olmadan ilerle. Hesap açmadan hemen
              başlayabilirsin.
            </p>
          </m.div>
        ) : (
          <m.div
            key="onboard-2"
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 12 }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="my-auto flex flex-col gap-5"
          >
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
          </m.div>
        )}
      </AnimatePresence>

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
