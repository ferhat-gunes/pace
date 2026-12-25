import { IconButton, SyncStatusDot } from '@/components/ui';
import { useAuthStore } from '@/features/auth/authStore';
import { useHabitStore } from '@/features/habits/store';
import { notificationsApi } from '@/lib/api';
import { Link, useRouterState } from '@tanstack/react-router';
import { BarChart3, Bell, CalendarCheck2, ListChecks, Plus, User, Users } from 'lucide-react';
import { AnimatePresence, LazyMotion, MotionConfig, domMax, m } from 'motion/react';
import { type ReactNode, useEffect, useState } from 'react';
import { Toaster } from 'sonner';

const PRIMARY_NAV = [
  { to: '/' as const, label: 'Bugün', icon: CalendarCheck2 },
  { to: '/habits' as const, label: 'Alışkanlıklar', icon: ListChecks },
  { to: '/progress' as const, label: 'İlerleme', icon: BarChart3 },
  { to: '/social' as const, label: 'Sosyal', icon: Users },
];

const CHROMELESS_PREFIXES = ['/onboarding', '/auth', '/habits/new'];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const syncState = useHabitStore((s) => s.syncState);
  const flushPendingQueue = useHabitStore((s) => s.flushPendingQueue);
  const syncFromServer = useHabitStore((s) => s.syncFromServer);
  const checkSession = useAuthStore((s) => s.checkSession);
  const user = useAuthStore((s) => s.user);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const refreshUnread = () => {
      if (!useAuthStore.getState().user) {
        setUnreadCount(0);
        return;
      }
      notificationsApi
        .list()
        .then((res) =>
          setUnreadCount(res.unreadCount ?? res.notifications.filter((n) => !n.readAt).length),
        )
        .catch(() => {});
    };

    void checkSession().then((u) => {
      if (u) {
        void syncFromServer();
        refreshUnread();
      }
    });

    const onOnline = () => void flushPendingQueue();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void flushPendingQueue();
        refreshUnread();
      }
    };

    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [checkSession, flushPendingQueue, syncFromServer]);

  const isPrimaryTab = PRIMARY_NAV.some((item) => item.to === pathname);
  const hideChrome =
    CHROMELESS_PREFIXES.some((prefix) => pathname.startsWith(prefix)) ||
    pathname.startsWith('/invite/') ||
    (/^\/habits\/[^/]+/.test(pathname) && pathname !== '/habits');

  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domMax}>
        <div className="min-h-[100dvh] lg:flex">
          {/* Masaüstü Sol Kenar Çubuğu (>= 1024px) */}
          {!hideChrome && (
            <aside
              aria-label="Ana gezinme"
              className="hidden lg:flex lg:w-[240px] lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-[var(--border-subtle)] lg:bg-[var(--surface-card)] lg:px-4 lg:py-6"
            >
              <div className="flex flex-col gap-6">
                <div className="flex items-center justify-between px-2">
                  <Link
                    to="/"
                    className="text-[20px] font-bold tracking-tight text-[var(--text-primary)]"
                  >
                    PACE
                  </Link>
                  <SyncStatusDot state={syncState} />
                </div>

                <Link
                  to="/habits/new"
                  className="pressable inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[var(--radius-md)] bg-[var(--accent-primary)] px-4 text-[14px] font-semibold text-[var(--on-accent-primary)] hover:bg-[var(--accent-primary-hover)]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Yeni Alışkanlık</span>
                </Link>

                <nav className="flex flex-col gap-1">
                  {PRIMARY_NAV.map((item) => {
                    const active = pathname === item.to;
                    const NavIcon = item.icon;
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        aria-current={active ? 'page' : undefined}
                        className={`relative flex min-h-[44px] items-center gap-3 rounded-[var(--radius-md)] px-3 text-[14px] font-semibold transition-colors ${
                          active
                            ? 'text-[var(--accent-primary)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {active && (
                          <m.span
                            layoutId="desktop-nav-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                            className="absolute inset-0 rounded-[var(--radius-md)] bg-[var(--accent-primary-soft)]"
                          />
                        )}
                        <NavIcon
                          className="relative z-10 h-5 w-5"
                          strokeWidth={active ? 2.25 : 1.75}
                          aria-hidden="true"
                        />
                        <span className="relative z-10">{item.label}</span>
                      </Link>
                    );
                  })}
                </nav>
              </div>

              <div className="flex flex-col gap-1 border-t border-[var(--border-subtle)] pt-4">
                <Link
                  to="/notifications"
                  aria-current={pathname === '/notifications' ? 'page' : undefined}
                  className={`pressable flex min-h-[44px] items-center gap-3 rounded-[var(--radius-md)] px-3 text-[14px] font-semibold ${
                    pathname === '/notifications'
                      ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="relative inline-flex">
                    <Bell className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                    {unreadCount > 0 && (
                      <span
                        aria-label={`${unreadCount} okunmamış bildirim`}
                        className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-[var(--accent-streak)]"
                      />
                    )}
                  </span>
                  <span>Bildirimler</span>
                </Link>
                <Link
                  to="/profile"
                  aria-current={
                    pathname === '/profile' || pathname.startsWith('/settings') ? 'page' : undefined
                  }
                  className={`pressable flex min-h-[44px] items-center gap-3 rounded-[var(--radius-md)] px-3 text-[14px] font-semibold ${
                    pathname === '/profile' || pathname.startsWith('/settings')
                      ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <User className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Profil ve Ayarlar</span>
                </Link>
              </div>
            </aside>
          )}

          {/* Ana İçerik Alanı */}
          <div className="flex min-h-[100dvh] flex-1 flex-col">
            {isPrimaryTab && (
              <header className="mx-auto flex w-full max-w-[920px] items-center justify-between px-5 pt-4 lg:hidden">
                <span className="text-[18px] font-bold tracking-tight text-[var(--text-primary)]">
                  PACE
                </span>
                <div className="flex items-center gap-1">
                  <SyncStatusDot state={syncState} />
                  <Link to="/notifications" aria-label="Bildirimler" className="relative">
                    <IconButton label="Bildirimler" className="pointer-events-none">
                      <Bell className="h-5 w-5" aria-hidden="true" />
                    </IconButton>
                    {unreadCount > 0 && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[var(--accent-streak)]"
                      />
                    )}
                  </Link>
                  <Link
                    to="/profile"
                    aria-label="Profil ve ayarlar"
                    className="inline-flex h-[44px] w-[44px] items-center justify-center rounded-[var(--radius-pill)]"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--accent-primary-soft)] text-[13px] font-bold text-[var(--accent-primary)]">
                      {user?.username ? (
                        user.username.slice(0, 2).toUpperCase()
                      ) : (
                        <User className="h-4 w-4" aria-hidden="true" />
                      )}
                    </span>
                  </Link>
                </div>
              </header>
            )}

            <main
              id="main-content"
              className={`mx-auto w-full max-w-[920px] flex-1 px-5 py-4 ${
                !hideChrome ? 'pb-28 lg:py-8 lg:pb-12' : 'py-6'
              }`}
            >
              <m.div
                key={pathname}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
              >
                {children}
              </m.div>
            </main>
          </div>

          {/* Mobil Yüzen Hap Navigasyon + Ayrık + FAB (< 1024px) */}
          {isPrimaryTab && (
            <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-center gap-3 px-4 pb-[calc(14px+env(safe-area-inset-bottom))] pt-2 lg:hidden">
              <nav
                aria-label="Alt gezinme"
                className="glass-surface flex items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-elevated)] p-1.5 shadow-[var(--shadow-float)]"
              >
                {PRIMARY_NAV.map((item) => {
                  const active = pathname === item.to;
                  const NavIcon = item.icon;
                  return (
                    <Link
                      key={item.to}
                      to={item.to}
                      aria-label={item.label}
                      aria-current={active ? 'page' : undefined}
                      className={`relative flex h-[44px] items-center gap-2 rounded-[var(--radius-pill)] px-3.5 text-[13px] font-semibold transition-colors ${
                        active
                          ? 'text-[var(--on-accent-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {active && (
                        <m.span
                          layoutId="mobile-nav-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-[var(--radius-pill)] bg-[var(--accent-primary)]"
                        />
                      )}
                      <m.span
                        animate={{ scale: active ? 1.06 : 1 }}
                        transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                        className="relative z-10 inline-flex items-center"
                      >
                        <NavIcon
                          className="h-5 w-5 shrink-0"
                          strokeWidth={active ? 2.25 : 1.75}
                          aria-hidden="true"
                        />
                      </m.span>
                      <AnimatePresence initial={false}>
                        {active && (
                          <m.span
                            key={`${item.to}-label`}
                            initial={{ opacity: 0, width: 0 }}
                            animate={{ opacity: 1, width: 'auto' }}
                            exit={{ opacity: 0, width: 0 }}
                            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
                            className="relative z-10 overflow-hidden whitespace-nowrap"
                          >
                            {item.label}
                          </m.span>
                        )}
                      </AnimatePresence>
                    </Link>
                  );
                })}
              </nav>

              <m.div
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.92 }}
                transition={{ type: 'spring', stiffness: 450, damping: 28 }}
              >
                <Link
                  to="/habits/new"
                  aria-label="Yeni alışkanlık ekle"
                  className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--accent-streak)] text-[var(--on-accent-streak)] shadow-[var(--shadow-float)]"
                >
                  <Plus className="h-6 w-6" strokeWidth={2.25} aria-hidden="true" />
                </Link>
              </m.div>
            </div>
          )}
        </div>

        <Toaster
          position="bottom-center"
          offset={88}
          toastOptions={{
            style: {
              background: 'var(--surface-elevated)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
            },
          }}
        />
      </LazyMotion>
    </MotionConfig>
  );
}
