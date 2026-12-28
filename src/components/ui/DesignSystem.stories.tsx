import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { Button } from './Button';
import { SurfaceCard } from './Card';
import { ProgressRing } from './Charts';
import { FilterChip, SegmentedControl } from './SegmentedControl';

const meta: Meta = {
  title: 'Tasarım Sistemi/Tokenlar ve Tipografi',
};
export default meta;

const SWATCHES = [
  { name: 'Zemin', varName: '--bg-canvas' },
  { name: 'Yüzey', varName: '--bg-surface' },
  { name: 'Ana metin', varName: '--text-primary' },
  { name: 'İkincil metin', varName: '--text-secondary' },
  { name: 'Ayırıcı', varName: '--border-subtle' },
  { name: 'Kontrol kenarlığı', varName: '--border-control' },
  { name: 'Marka dolgu', varName: '--brand-fill' },
  { name: 'Marka yazı', varName: '--brand-text' },
  { name: 'Marka zemin', varName: '--brand-subtle' },
  { name: 'CTA dolgu', varName: '--cta-fill' },
  { name: 'CTA yazı', varName: '--cta-text' },
  { name: 'İlerleme dolu', varName: '--progress-fill' },
  { name: 'İlerleme boş', varName: '--progress-empty' },
  { name: 'Odak', varName: '--focus-ring' },
];

const TYPE_SCALE = [
  { className: 'type-caption', label: 'Caption 12/16' },
  { className: 'type-label', label: 'Label, nav, chip 14/20' },
  { className: 'type-body', label: 'Body, button, input 16/24' },
  { className: 'type-section', label: 'Section 18/24' },
  { className: 'type-title', label: 'Page title 24/32' },
  { className: 'type-welcome', label: 'Welcome 28/36' },
];

export const GenelBakis: StoryObj = {
  render: () => {
    const [period, setPeriod] = useState<'week' | 'month' | 'year'>('week');
    const [chip, setChip] = useState(true);

    return (
      <div className="flex max-w-[680px] flex-col gap-6">
        <div className="flex items-center gap-3">
          <img src="/assets/icons/pace.svg" alt="PACE" className="h-14 w-14 rounded-none" />
          <div>
            <h1 className="type-welcome font-bold tracking-tight text-[var(--text-primary)]">
              PACE — Renk sistemi
            </h1>
            <p className="mt-1 type-body text-[var(--text-secondary)]">
              Keskin köşe, radius yok. Açık zemin #F8F9FB, koyu zemin #111318. CTA yazısı sarı
              üzerinde koyu kalır. Tekil seçiciler dolgu ve alt çizgi kullanır; onay işareti yoktur.
            </p>
          </div>
        </div>

        <SurfaceCard padding="lg" className="flex flex-col gap-3">
          <h2 className="type-section font-semibold">Renk Paleti</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {SWATCHES.map((s) => (
              <div key={s.varName} className="flex items-center gap-2.5">
                <span
                  className="h-9 w-9 shrink-0 rounded-none border border-[var(--border-control)]"
                  style={{ background: `var(${s.varName})` }}
                />
                <div>
                  <div className="type-caption font-semibold text-[var(--text-primary)]">
                    {s.name}
                  </div>
                  <div className="font-mono-num type-caption text-[var(--text-muted)]">
                    {s.varName}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </SurfaceCard>

        <SurfaceCard padding="lg" className="flex flex-col gap-3">
          <h2 className="type-section font-semibold">Ortak kontroller</h2>
          <div className="flex flex-wrap gap-2">
            <Button>Birincil</Button>
            <Button variant="secondary">İkincil</Button>
            <Button variant="ghost">Hayalet</Button>
            <Button disabled>Pasif</Button>
          </div>
          <SegmentedControl
            ariaLabel="Dönem"
            fullWidth
            value={period}
            onChange={setPeriod}
            options={[
              { value: 'week', label: 'Hafta' },
              { value: 'month', label: 'Ay' },
              { value: 'year', label: 'Yıl' },
            ]}
          />
          <FilterChip label="Seçili çip" selected={chip} onClick={() => setChip((v) => !v)} />
        </SurfaceCard>

        <SurfaceCard padding="lg" className="flex items-center gap-4">
          <ProgressRing percent={68} />
          <div className="flex flex-col gap-2">
            <h2 className="type-section font-semibold">İlerleme</h2>
            <div className="h-1.5 w-48 overflow-hidden rounded-none border border-[var(--border-control)] bg-[var(--progress-empty)]">
              <div className="h-full w-[68%] rounded-none bg-[var(--progress-fill)]" />
            </div>
            <span className="font-mono-num type-label text-[var(--text-secondary)]">
              Kare kutu alttan %68 dolar
            </span>
          </div>
        </SurfaceCard>

        <SurfaceCard padding="lg" className="flex flex-col gap-2">
          <h2 className="type-section font-semibold">Tipografi</h2>
          <p className="type-caption text-[var(--text-secondary)]">
            Host Grotesk arayüz, Geist Mono sayılar. Türkçe: ğüşıöç ĞÜŞİÖÇ.
          </p>
          {TYPE_SCALE.map((step) => (
            <div key={step.className} className={`${step.className} text-[var(--text-primary)]`}>
              {step.label} · Pijamalı hasta yağız şoföre çabucak güvendi.
            </div>
          ))}
          <div className="font-mono-num type-title font-semibold text-[var(--accent-ink)]">
            1.450 / 2.000 ml · %83
          </div>
        </SurfaceCard>
      </div>
    );
  },
};
