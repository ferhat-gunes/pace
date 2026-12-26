import { IconButton } from '@/components/ui';
import { useNavigate } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';

export function SettingsHeader({
  title,
  backTo = '/profile',
}: {
  title: string;
  backTo?: string;
}) {
  const navigate = useNavigate();
  return (
    <div className="flex items-center gap-2">
      <IconButton label="Geri dön" onClick={() => void navigate({ to: backTo })}>
        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
      </IconButton>
      <h1 className="text-[20px] font-bold text-[var(--text-primary)]">{title}</h1>
    </div>
  );
}
