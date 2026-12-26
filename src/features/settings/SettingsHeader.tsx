import { IconButton } from '@/components/ui';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';

export function SettingsHeader({
  title,
  backTo = '/profile',
  useHistoryBack = false,
  hideBackOnDesktop = false,
}: {
  title: string;
  backTo?: string;
  useHistoryBack?: boolean;
  hideBackOnDesktop?: boolean;
}) {
  const navigate = useNavigate();
  const router = useRouter();

  const handleBack = () => {
    if (useHistoryBack && typeof window !== 'undefined' && window.history.length > 1) {
      router.history.back();
      return;
    }
    void navigate({ to: backTo });
  };

  return (
    <div className="flex items-center gap-2">
      <div className={hideBackOnDesktop ? 'lg:hidden' : ''}>
        <IconButton label="Önceki sayfaya dön" onClick={handleBack}>
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </IconButton>
      </div>
      <h1 className="text-[22px] font-bold tracking-tight text-[var(--text-primary)]">{title}</h1>
    </div>
  );
}
