import type { Meta, StoryObj } from '@storybook/react';
import { StatTile, SurfaceCard } from './Card';

const meta: Meta<typeof SurfaceCard> = {
  title: 'UI/Card & StatTile',
  component: SurfaceCard,
};
export default meta;

export const Kartlar: StoryObj = {
  render: () => (
    <div className="flex max-w-[640px] flex-col gap-4">
      <div className="grid grid-cols-3 gap-3">
        <StatTile label="Tamamlanma" value="%83" delta="+%12" accent="primary" />
        <StatTile label="Mevcut Seri" value="6 gün" accent="streak" />
        <StatTile label="Toplam" value={42} />
      </div>
      <SurfaceCard padding="lg">
        <h3 className="text-[16px] font-semibold">Yarı Saydam Cam Kart</h3>
        <p className="mt-1 text-[13px] text-[var(--text-secondary)]">
          Tüm kartlar arka plan gradyanını yumuşakça geçirir ve aynı kenarlık/gölge tokenlarını
          kullanır.
        </p>
      </SurfaceCard>
    </div>
  ),
};
