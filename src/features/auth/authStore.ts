import { ApiClientError, type AuthUser, authApi, notificationsApi } from '@/lib/api';
import type { LoginInput } from '@shared/schemas';
import { create } from 'zustand';

const CACHED_USER_KEY = 'pace_cached_user';

function readCachedUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(CACHED_USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

function writeCachedUser(user: AuthUser | null) {
  try {
    if (user) {
      localStorage.setItem(CACHED_USER_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(CACHED_USER_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

interface AuthState {
  initialized: boolean;
  user: AuthUser | null;
  pushEnabled: boolean;
  unreadCount: number;

  checkSession: () => Promise<AuthUser | null>;
  requestOtp: (email: string) => Promise<{ cooldownSec: number; devCode?: string }>;
  verifyOtp: (email: string, code: string) => Promise<{ user: AuthUser; isNewUser: boolean }>;
  login: (input: LoginInput) => Promise<AuthUser>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
  refreshUnread: () => Promise<void>;
  clearUnread: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  initialized: false,
  user: null,
  pushEnabled: false,
  unreadCount: 0,

  checkSession: async () => {
    try {
      const [meRes, capRes] = await Promise.all([
        authApi.me(),
        authApi.capabilities().catch(() => ({ version: 2, pushEnabled: false })),
      ]);
      writeCachedUser(meRes.user);
      set({
        initialized: true,
        user: meRes.user,
        pushEnabled: capRes.pushEnabled,
      });
      return meRes.user;
    } catch (err) {
      // Only clear user on explicit 401; keep cached user on offline/network errors
      if (err instanceof ApiClientError && err.status === 401) {
        writeCachedUser(null);
        set({ initialized: true, user: null, unreadCount: 0 });
        return null;
      }
      const cached = get().user ?? readCachedUser();
      set({ initialized: true, user: cached });
      return cached;
    }
  },

  requestOtp: async (email) => {
    return authApi.requestOtp(email, 'login');
  },

  verifyOtp: async (email, code) => {
    const res = await authApi.verifyOtp(email, code);
    writeCachedUser(res.user);
    set({ user: res.user, initialized: true });
    return res;
  },

  login: async (input) => {
    const res = await authApi.login(input);
    writeCachedUser(res.user);
    set({ user: res.user, initialized: true });
    return res.user;
  },

  logout: async () => {
    await authApi.logout().catch(() => {});
    writeCachedUser(null);
    set({ user: null, unreadCount: 0 });
    const { useHabitStore } = await import('@/features/habits/store');
    await useHabitStore.getState().clearAllLocal();
  },

  logoutAll: async () => {
    await authApi.logoutAll();
    writeCachedUser(null);
    set({ user: null, unreadCount: 0 });
    const { useHabitStore } = await import('@/features/habits/store');
    await useHabitStore.getState().clearAllLocal();
  },

  setUser: (user) => {
    writeCachedUser(user);
    set({ user });
  },

  refreshUnread: async () => {
    if (!get().user || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      if (!get().user) set({ unreadCount: 0 });
      return;
    }
    try {
      const res = await notificationsApi.list();
      set({
        unreadCount: res.unreadCount ?? res.notifications.filter((n) => !n.readAt).length,
      });
    } catch {
      // ignore transient offline errors
    }
  },

  clearUnread: () => set({ unreadCount: 0 }),
}));
