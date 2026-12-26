import { Button, ConfirmationDialog, SurfaceCard } from '@/components/ui';
import { useHabitStore } from '@/features/habits/store';
import { localDateIso } from '@shared/domain';
import { Download, Trash2, Upload } from 'lucide-react';
import { type ChangeEvent, useRef, useState } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from './SettingsHeader';

export function DataSettingsPage() {
  const exportBackup = useHabitStore((s) => s.exportBackup);
  const importBackup = useHabitStore((s) => s.importBackup);
  const clearAllLocal = useHabitStore((s) => s.clearAllLocal);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleExport = () => {
    const payload = exportBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pace-yedek-${localDateIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Yedek dosyası indirildi.');
  };

  const handleImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const res = await importBackup(text);
      toast.success(`${res.habitsCount} alışkanlık ve ${res.checkinsCount} kayıt içe aktarıldı.`);
    } catch {
      toast.error('Yedek dosyası geçersiz veya bozuk.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="mx-auto flex max-w-[560px] flex-col gap-5">
      <SettingsHeader title="Veri ve Yedekleme" />
      <SurfaceCard padding="lg" className="flex flex-col gap-3">
        <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">JSON Yedekleme</h2>
        <p className="text-[13px] text-[var(--text-secondary)]">
          Tüm alışkanlıklarını ve geçmiş kayıtlarını standart JSON dosyası olarak dışa veya içe
          aktarabilirsin.
        </p>
        <div className="flex flex-wrap gap-2.5 pt-1">
          <Button variant="secondary" onClick={handleExport}>
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>JSON Dışa Aktar</span>
          </Button>
          <Button variant="secondary" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>JSON İçe Aktar</span>
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => void handleImport(e)}
          />
        </div>
      </SurfaceCard>

      <SurfaceCard padding="lg" className="flex flex-col gap-3 border-[var(--status-danger)]/40">
        <h2 className="text-[15px] font-semibold text-[var(--status-danger)]">Tehlikeli Alan</h2>
        <p className="text-[13px] text-[var(--text-secondary)]">
          Bu cihazdaki tüm yerel alışkanlıkları ve kayıtları kalıcı olarak temizler.
        </p>
        <Button variant="danger" className="w-fit" onClick={() => setConfirmClear(true)}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          <span>Yerel Verileri Temizle</span>
        </Button>
      </SurfaceCard>

      <ConfirmationDialog
        open={confirmClear}
        onOpenChange={setConfirmClear}
        title="Tüm yerel verileri sil?"
        description="Bu işlem geri alınamaz. Devam etmeden önce JSON yedeği alman önerilir."
        confirmLabel="Verileri Sil"
        destructive
        onConfirm={async () => {
          await clearAllLocal();
          setConfirmClear(false);
          toast.success('Yerel veriler temizlendi.');
        }}
      />
    </div>
  );
}
