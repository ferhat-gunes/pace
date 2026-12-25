import type { Meta, StoryObj } from '@storybook/react';
import { SurfaceCard } from './Card';

const meta: Meta = {
  title: 'Tasarım Sistemi/Tokenlar ve Tipografi',
};
export default meta;

const SWATCHES = [
  { name: 'Turkuaz Birincil', varName: '--accent-primary' },
  { name: 'Turkuaz Yumuşak', varName: '--accent-primary-soft' },
  { name: 'Mercan Vurgu', varName: '--accent-streak' },
  { name: 'Mercan Yumuşak', varName: '--accent-streak-soft' },
  { name: 'Uyarı (Amber)', varName: '--status-warning' },
  { name: 'Tehlike', varName: '--status-danger' },
];

export const GenelBakis: StoryObj = {
  render: () => (
    <div className="flex max-w-[680px] flex-col gap-6">
      <div>
        <h1 className="text-[28px] font-bold tracking-tight text-[var(--text-primary)]">
          PACE — Cam Yüzey Tasarım Dili
        </h1>
        <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
          Urbanist tipografi, tabular-nums sayılar, yarı saydam cam kartlar ve yüksek kontrastlı
          turkuaz/mercan vurguları.
        </p>
      </div>

      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <h2 className="text-[16px] font-semibold">Renk Paleti</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {SWATCHES.map((s) => (
            <div key={s.varName} className="flex items-center gap-2.5">
              <span
                className="h-9 w-9 shrink-0 rounded-[var(--radius-sm)] border border-[var(--border-strong)]"
                style={{ background: `var(${s.varName})` }}
              />
              <div>
                <div className="text-[12px] font-semibold text-[var(--text-primary)]">{s.name}</div>
                <div className="font-mono-num text-[11px] text-[var(--text-muted)]">
                  {s.varName}
                </div>
              </div>
            </div>
          ))}
        </div>
      </SurfaceCard>

      <SurfaceCard padding="lg" className="flex flex-col gap-2">
        <h2 className="text-[16px] font-semibold">Tipografi & Sayısal Disiplin</h2>
        <div className="text-[24px] font-bold">Başlık 24px Bold (Urbanist)</div>
        <div className="text-[15px] font-semibold">Kart Başlığı 15px SemiBold</div>
        <div className="text-[14px] text-[var(--text-secondary)]">
          Gövde metni 14px — Günlük rutinini sakin ve sürdürülebilir bir tempoda takip et.
        </div>
        <div className="font-mono-num text-[20px] font-semibold text-[var(--accent-primary)]">
          1.450 / 2.000 ml · %83
        </div>
      </SurfaceCard>
    </div>
  ),
};
