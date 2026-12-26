import { Button, IconButton, SurfaceCard, TextInput, Textarea } from '@/components/ui';
import { ApiClientError, socialApi } from '@/lib/api';
import { zodResolver } from '@hookform/resolvers/zod';
import { type CreateGroupInput, createGroupSchema } from '@shared/schemas';
import { useNavigate } from '@tanstack/react-router';
import { ArrowLeft, Check } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';

export function GroupNewPage() {
  const navigate = useNavigate();
  const form = useForm<z.input<typeof createGroupSchema>, unknown, CreateGroupInput>({
    resolver: zodResolver(createGroupSchema),
    defaultValues: { name: '', description: '' },
  });

  const onSubmit = form.handleSubmit(async (data) => {
    try {
      const res = await socialApi.createGroup(data);
      toast.success('Grup oluşturuldu.');
      void navigate({ to: '/social/groups/$groupId', params: { groupId: res.id } });
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Grup oluşturulamadı.');
    }
  });

  return (
    <div className="mx-auto flex max-w-[520px] flex-col gap-5">
      <div className="flex items-center gap-2">
        <IconButton label="Geri dön" onClick={() => void navigate({ to: '/social' })}>
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </IconButton>
        <h1 className="text-[20px] font-bold text-[var(--text-primary)]">Yeni Grup Oluştur</h1>
      </div>

      <form onSubmit={onSubmit} noValidate>
        <SurfaceCard padding="lg" className="flex flex-col gap-4">
          <TextInput
            label="Grup Adı"
            placeholder="Örn. Sabah Okuma Grubu"
            error={form.formState.errors.name?.message}
            {...form.register('name')}
          />
          <Textarea
            label="Kısa Açıklama (İsteğe bağlı)"
            placeholder="Grubun amacı..."
            error={form.formState.errors.description?.message}
            {...form.register('description')}
          />
          <Button type="submit" size="lg" loading={form.formState.isSubmitting}>
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>Grubu Oluştur</span>
          </Button>
        </SurfaceCard>
      </form>
    </div>
  );
}
