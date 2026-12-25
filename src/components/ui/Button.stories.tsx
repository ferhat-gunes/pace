import type { Meta, StoryObj } from '@storybook/react';
import { Bell, Check, Plus, Trash2 } from 'lucide-react';
import { Button, IconButton } from './Button';

const meta: Meta<typeof Button> = {
  title: 'UI/Button',
  component: Button,
};
export default meta;

export const Varyantlar: StoryObj<typeof Button> = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="primary">
        <Check className="h-4 w-4" aria-hidden="true" />
        <span>Birincil</span>
      </Button>
      <Button variant="coral">
        <Plus className="h-4 w-4" aria-hidden="true" />
        <span>Mercan CTA</span>
      </Button>
      <Button variant="secondary">İkincil Cam</Button>
      <Button variant="ghost">Hayalet</Button>
      <Button variant="danger">
        <Trash2 className="h-4 w-4" aria-hidden="true" />
        <span>Sil</span>
      </Button>
      <Button loading>Yükleniyor</Button>
      <IconButton label="Bildirimler" variant="secondary">
        <Bell className="h-5 w-5" aria-hidden="true" />
      </IconButton>
    </div>
  ),
};
