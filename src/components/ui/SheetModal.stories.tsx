import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { Button } from './Button';
import { ConfirmationDialog } from './ConfirmationDialog';
import { SheetModal } from './SheetModal';

const meta: Meta = {
  title: 'UI/Modal ve Bottom Sheet',
};
export default meta;

export const Diyaloglar: StoryObj = {
  render: () => {
    const [sheetOpen, setSheetOpen] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);

    return (
      <div className="flex gap-3">
        <Button variant="secondary" onClick={() => setSheetOpen(true)}>
          Sheet / Modal Aç
        </Button>
        <Button variant="danger" onClick={() => setConfirmOpen(true)}>
          Silme Onayı Aç
        </Button>

        <SheetModal
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          title="Alışkanlık İşlemleri"
          description="Mobilde alttan açılır, masaüstünde ortalanır."
        >
          <div className="flex flex-col gap-2">
            <Button variant="secondary" onClick={() => setSheetOpen(false)}>
              Duraklat (Seriyi Koru)
            </Button>
            <Button variant="ghost" onClick={() => setSheetOpen(false)}>
              Kapat
            </Button>
          </div>
        </SheetModal>

        <ConfirmationDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Alışkanlığı kalıcı sil?"
          description="Bu işlem geri alınamaz. Tüm geçmiş kayıtlar da silinir."
          confirmLabel="Kalıcı Sil"
          destructive
          onConfirm={() => setConfirmOpen(false)}
        />
      </div>
    );
  },
};
