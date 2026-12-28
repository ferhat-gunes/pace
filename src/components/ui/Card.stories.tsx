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
        <h3 className="type-section font-semibold">Yüzey Kartı</h3>
        <p className="mt-1 type-body text-[var(--text-secondary)]">
          Tüm kartlar aynı yüzey, kenarlık, yarıçap ve gölge tokenlarını kullanır.
        </p>
      </SurfaceCard>
    </div>
  ),
};
