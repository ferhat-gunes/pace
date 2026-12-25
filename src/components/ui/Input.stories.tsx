import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { NumericStepper, TextInput, Textarea } from './Input';

const meta: Meta = {
  title: 'UI/Form Bileşenleri',
};
export default meta;

export const Alanlar: StoryObj = {
  render: () => {
    const [qty, setQty] = useState(5);
    return (
      <div className="flex max-w-[420px] flex-col gap-4">
        <TextInput label="Alışkanlık Adı" placeholder="Örn. 20 sayfa kitap oku" />
        <TextInput
          label="Hatalı Alan Örneği"
          defaultValue=""
          error="Alışkanlık adı boş bırakılamaz."
        />
        <Textarea label="Kısa Açıklama" placeholder="İsteğe bağlı not..." />
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-semibold">Su Bardakları</span>
          <NumericStepper label="Su" value={qty} min={0} max={12} unit="brd" onChange={setQty} />
        </div>
      </div>
    );
  },
};
