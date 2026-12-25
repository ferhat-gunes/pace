import { Button, EmptyState, ErrorState, SkeletonLoader } from '@/components/ui';
import { HabitDetailPage } from '@/features/habits/HabitDetailPage';
import { HabitFormPage } from '@/features/habits/HabitFormPage';
import { HabitsPage } from '@/features/habits/HabitsPage';
import { OnboardingPage } from '@/features/habits/OnboardingPage';
import { TodayPage } from '@/features/habits/TodayPage';
import { useHabitStore } from '@/features/habits/store';
import {
  Link,
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  redirect,
} from '@tanstack/react-router';
import { Compass } from 'lucide-react';
import { Suspense, lazy, useEffect } from 'react';
import { AppShell } from './AppShell';

const ProgressPage = lazy(() =>
  import('@/features/progress/ProgressPage').then((m) => ({ default: m.ProgressPage })),
);
const SocialPage = lazy(() =>
  import('@/features/social/SocialPages').then((m) => ({ default: m.SocialPage })),
);
const GroupNewPage = lazy(() =>
  import('@/features/social/SocialPages').then((m) => ({ default: m.GroupNewPage })),
);
const GroupDetailPage = lazy(() =>
  import('@/features/social/SocialPages').then((m) => ({ default: m.GroupDetailPage })),
);
const UserProfilePage = lazy(() =>
  import('@/features/social/SocialPages').then((m) => ({ default: m.UserProfilePage })),
);
const InvitePreviewPage = lazy(() =>
  import('@/features/social/SocialPages').then((m) => ({ default: m.InvitePreviewPage })),
);
const AuthPage = lazy(() =>
  import('@/features/auth/AuthPage').then((m) => ({ default: m.AuthPage })),
);
const NotificationsPage = lazy(() =>
  import('@/features/notifications/NotificationsPage').then((m) => ({
    default: m.NotificationsPage,
  })),
);
const ProfilePage = lazy(() =>
  import('@/features/settings/ProfileAndSettingsPages').then((m) => ({ default: m.ProfilePage })),
);
const AppearanceSettingsPage = lazy(() =>
  import('@/features/settings/ProfileAndSettingsPages').then((m) => ({
    default: m.AppearanceSettingsPage,
  })),
);
const ProfileSettingsPage = lazy(() =>
  import('@/features/settings/ProfileAndSettingsPages').then((m) => ({
    default: m.ProfileSettingsPage,
  })),
);
const DataSettingsPage = lazy(() =>
  import('@/features/settings/ProfileAndSettingsPages').then((m) => ({
    default: m.DataSettingsPage,
  })),
);
const NotificationSettingsPage = lazy(() =>
  import('@/features/settings/ProfileAndSettingsPages').then((m) => ({
    default: m.NotificationSettingsPage,
  })),
);
const PrivacySettingsPage = lazy(() =>
  import('@/features/settings/ProfileAndSettingsPages').then((m) => ({
    default: m.PrivacySettingsPage,
  })),
);
const SecuritySettingsPage = lazy(() =>
  import('@/features/settings/ProfileAndSettingsPages').then((m) => ({
    default: m.SecuritySettingsPage,
  })),
);

function RootLayout() {
  const hydrate = useHabitStore((s) => s.hydrate);
  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  return (
    <AppShell>
      <Suspense fallback={<SkeletonLoader count={3} />}>
        <Outlet />
      </Suspense>
    </AppShell>
  );
}

const rootRoute = createRootRoute({
  component: RootLayout,
});

const todayRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: ({ location }) => {
    const params = new URLSearchParams(location.searchStr);
    const joinToken = params.get('join') || params.get('invite');
    if (joinToken) {
      throw redirect({ to: '/invite/$token', params: { token: joinToken } });
    }
    const state = useHabitStore.getState();
    if (state.hydrated && !state.onboardingCompleted && state.habits.length === 0) {
      throw redirect({ to: '/onboarding' });
    }
  },
  component: TodayPage,
});

const onboardingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/onboarding',
  component: OnboardingPage,
});

const habitsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/habits',
  component: HabitsPage,
});

const habitNewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/habits/new',
  component: () => <HabitFormPage />,
});

const habitDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/habits/$habitId',
  component: () => {
    const { habitId } = habitDetailRoute.useParams();
    return <HabitDetailPage habitId={habitId} />;
  },
});

const habitEditRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/habits/$habitId/edit',
  component: () => {
    const { habitId } = habitEditRoute.useParams();
    return <HabitFormPage editHabitId={habitId} />;
  },
});

const progressRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/progress',
  component: ProgressPage,
});

const socialRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/social',
  component: SocialPage,
});

const groupNewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/social/groups/new',
  component: GroupNewPage,
});

const groupDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/social/groups/$groupId',
  component: () => {
    const { groupId } = groupDetailRoute.useParams();
    return <GroupDetailPage groupId={groupId} />;
  },
});

const userProfileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/users/$username',
  component: () => {
    const { username } = userProfileRoute.useParams();
    return <UserProfilePage username={username} />;
  },
});

const invitePreviewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/invite/$token',
  component: () => {
    const { token } = invitePreviewRoute.useParams();
    return <InvitePreviewPage token={token} />;
  },
});

const authRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/auth',
  component: AuthPage,
});

const notificationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/notifications',
  component: NotificationsPage,
});

const profileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/profile',
  component: ProfilePage,
});

const settingsProfileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings/profile',
  component: ProfileSettingsPage,
});

const settingsNotificationsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings/notifications',
  component: NotificationSettingsPage,
});

const settingsAppearanceRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings/appearance',
  component: AppearanceSettingsPage,
});

const settingsPrivacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings/privacy',
  component: PrivacySettingsPage,
});

const settingsSecurityRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings/security',
  component: SecuritySettingsPage,
});

const settingsDataRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings/data',
  component: DataSettingsPage,
});

const routeTree = rootRoute.addChildren([
  todayRoute,
  onboardingRoute,
  habitsRoute,
  habitNewRoute,
  habitDetailRoute,
  habitEditRoute,
  progressRoute,
  socialRoute,
  groupNewRoute,
  groupDetailRoute,
  userProfileRoute,
  invitePreviewRoute,
  authRoute,
  notificationsRoute,
  profileRoute,
  settingsProfileRoute,
  settingsNotificationsRoute,
  settingsAppearanceRoute,
  settingsPrivacyRoute,
  settingsSecurityRoute,
  settingsDataRoute,
]);

export const router = createRouter({
  routeTree,
  defaultNotFoundComponent: () => (
    <div className="mx-auto max-w-[460px] py-10">
      <EmptyState
        icon={<Compass className="h-6 w-6" aria-hidden="true" />}
        title="Sayfa bulunamadı"
        description="Aradığın sayfa taşınmış veya mevcut olmayabilir."
        action={
          <Link to="/">
            <Button>Bugün'e Dön</Button>
          </Link>
        }
      />
    </div>
  ),
  defaultErrorComponent: ({ reset }) => (
    <div className="mx-auto max-w-[460px] py-10">
      <ErrorState
        title="Beklenmeyen bir hata oluştu"
        message="Sayfa yüklenirken bir sorun yaşandı. Yeniden deneyebilirsin."
        onRetry={reset}
      />
    </div>
  ),
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
