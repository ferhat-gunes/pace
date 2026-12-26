import { Button, StatTile, SurfaceCard } from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { useHabitStore } from '@/features/habits/store';
import { localDateIso, periodStatistics } from '@shared/domain';
import { Link } from '@tanstack/react-router';
import { Bell, ChevronRight, Database, Lock, LogOut, Shield, SunMoon, User } from 'lucide-react';
import { useMemo } from 'react';
import { toast } from 'sonner';
import { SettingsHeader } from './SettingsHeader';

export function ProfilePage() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const habits = useHabitStore((s) => s.habits);
  const checkins = useHabitStore((s) => s.checkins);
  const weekStart = useHabitStore((s) => s.weekStart);

  const stats = useMemo(
    () => periodStatistics(habits, checkins, 'month', localDateIso(), weekStart),
    [habits, checkins, weekStart],
  );
  const activeCount = habits.filter((h) => !h.archivedAt && !h.paused).length;

  const menuItems = [
    {
      to: '/settings/profile' as const,
      label: 'Profil ve Tercihler',
      desc: 'Kullanıcı adı, hafta başlangıcı',
      icon: User,
    },
    {
      to: '/settings/notifications' as const,
      label: 'Bildirimler ve Hatırlatmalar',
      desc: 'Günlük saat ve sessiz saatler',
      icon: Bell,
    },
    {
      to: '/settings/appearance' as const,
      label: 'Görünüm',
      desc: 'Sistem, Açık veya Koyu tema',
      icon: SunMoon,
    },
    {
      to: '/settings/privacy' as const,
      label: 'Gizlilik ve Engellenenler',
      desc: 'Profil ve davet izinleri',
      icon: Shield,
    },
    {
      to: '/settings/security' as const,
      label: 'Hesap Güvenliği',
      desc: 'Şifre ve kurtarma kodu',
      icon: Lock,
    },
    {
      to: '/settings/data' as const,
      label: 'Veri ve Yedekleme',
      desc: 'JSON dışa/içe aktar ve veri temizliği',
      icon: Database,
    },
  ];

  return (
    <div className="mx-auto flex max-w-[640px] flex-col gap-5">
      <SettingsHeader title="Profilim ve Ayarlar" backTo="/" />

      <SurfaceCard padding="lg" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]">
              <User className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                {user
                  ? user.displayName || (user.username ? `@${user.username}` : user.email)
                  : 'Misafir Kullanıcı'}
              </h2>
              <p className="text-[12px] text-[var(--text-secondary)]">
                {user
                  ? user.username
                    ? `@${user.username} · ${user.email}`
                    : user.email
                  : 'Veriler şimdilik bu cihazda saklanıyor'}
              </p>
            </div>
          </div>

          {user ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                await logout();
                toast.success('Oturum kapatıldı.');
              }}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Çıkış Yap</span>
            </Button>
          ) : (
            <Link to="/auth">
              <Button size="sm">Giriş Yap</Button>
            </Link>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          <StatTile label="30 Günlük" value={`%${stats.completionRate}`} accent="primary" />
          <StatTile label="Check-in" value={stats.totalCheckins} />
          <StatTile label="Aktif" value={activeCount} />
        </div>
      </SurfaceCard>

      <SurfaceCard padding="sm" className="flex flex-col divide-y divide-[var(--border-subtle)]">
        {menuItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className="flex min-h-[56px] items-center justify-between gap-3 rounded-[var(--radius-md)] px-3 py-2.5 hover:bg-[var(--surface-subtle)]"
            >
              <div className="flex items-center gap-3">
                <Icon className="h-5 w-5 text-[var(--text-secondary)]" aria-hidden="true" />
                <div>
                  <div className="text-[14px] font-semibold text-[var(--text-primary)]">
                    {item.label}
                  </div>
                  <div className="text-[12px] text-[var(--text-muted)]">{item.desc}</div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
            </Link>
          );
        })}
      </SurfaceCard>
    </div>
  );
}
