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
    </div>
  ),
};
