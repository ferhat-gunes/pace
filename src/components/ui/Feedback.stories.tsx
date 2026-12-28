import type { Meta, StoryObj } from '@storybook/react';
import { CalendarCheck2 } from 'lucide-react';
import { Button } from './Button';
import { EmptyState, ErrorState, InlineBanner, SkeletonLoader, SyncStatusDot } from './Feedback';

const meta: Meta = {
  title: 'UI/Geri Bildirim ve Durumlar',
};
export default meta;

export const Durumlar: StoryObj = {
  render: () => (
    <div className="flex max-w-[520px] flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <SyncStatusDot state="syncing" />
        <SyncStatusDot state="offline" />
        <SyncStatusDot state="error" />
      </div>
      <InlineBanner tone="info">Kural değişiklikleri bugünden itibaren geçerlidir.</InlineBanner>
      <InlineBanner tone="warning">Kayıt başka bir cihazda güncellendi.</InlineBanner>
      <InlineBanner tone="danger">Tarayıcı depolama alanı kullanılamıyor.</InlineBanner>
      <EmptyState
        icon={<CalendarCheck2 className="h-6 w-6" aria-hidden="true" />}
        title="Bugün için planlı alışkanlığın yok."
        description="İlk alışkanlığını oluşturarak günlük düzenini kurmaya başlayabilirsin."
        action={<Button>Yeni Alışkanlık Ekle</Button>}
      />
      <ErrorState message="Sunucuya bağlanılamadı." onRetry={() => {}} />
      <SkeletonLoader count={2} />
      <div className="flex items-center justify-between border border-[var(--border-control)] bg-[var(--surface-card)] px-3 py-2">
        <span className="type-label font-semibold text-[var(--text-primary)]">Kare anahtar</span>
        <span className="inline-flex h-7 w-12 items-center border-2 border-[var(--border-control)] bg-[var(--cta-fill)] px-0.5">
          <span className="ml-auto block h-5 w-5 bg-[var(--cta-text)]" />
        </span>
      </div>
      <nav aria-label="Örnek gezinme" className="flex border border-[var(--border-control)]">
        <span className="flex h-[var(--control-h)] flex-1 items-center justify-center bg-[var(--cta-fill)] type-caption font-semibold text-[var(--cta-text)] underline">
          Bugün
        </span>
        <span className="flex h-[var(--control-h)] flex-1 items-center justify-center type-caption font-semibold text-[var(--text-secondary)]">
          İlerleme
        </span>
      </nav>
    </div>
  ),
};
