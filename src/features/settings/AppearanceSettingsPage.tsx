import { type ThemePreference, useTheme } from '@/app/ThemeProvider';
import { SegmentedControl, SurfaceCard } from '@/components/ui';
import { SettingsHeader } from './SettingsHeader';

export function AppearanceSettingsPage() {
  const { preference, setPreference } = useTheme();
  return (
    <div className="mx-auto flex max-w-[560px] flex-col gap-5">
      <SettingsHeader title="Görünüm" />
      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <span className="text-[14px] font-semibold text-[var(--text-primary)]">Tema Tercihi</span>
        <SegmentedControl<ThemePreference>
          ariaLabel="Tema tercihi"
          fullWidth
          value={preference}
          onChange={setPreference}
          options={[
            { value: 'system', label: 'Sistem' },
            { value: 'light', label: 'Açık' },
            { value: 'dark', label: 'Koyu' },
          ]}
        />
      </SurfaceCard>
    </div>
  );
}
