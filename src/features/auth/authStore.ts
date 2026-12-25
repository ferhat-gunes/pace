import { type AuthUser, authApi } from '@/lib/api';
import type { LoginInput, RecoverPasswordInput, RegisterInput } from '@shared/schemas';
import { create } from 'zustand';

interface AuthState {
  initialized: boolean;
  user: AuthUser | null;
  pushEnabled: boolean;

  checkSession: () => Promise<AuthUser | null>;
  login: (input: LoginInput) => Promise<AuthUser>;
  register: (input: RegisterInput) => Promise<{ user: AuthUser; recoveryCode: string }>;
  recover: (input: RecoverPasswordInput) => Promise<{ user: AuthUser; recoveryCode: string }>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  initialized: false,
  user: null,
  pushEnabled: false,

  checkSession: async () => {
    try {
      const [meRes, capRes] = await Promise.all([
        authApi.me(),
        authApi.capabilities().catch(() => ({ version: 2, pushEnabled: false })),
      ]);
      set({
        initialized: true,
        user: meRes.user,
        pushEnabled: capRes.pushEnabled,
      });
      return meRes.user;
    } catch {
      // Static preview or offline: remain in local-first guest mode gracefully
      set({ initialized: true, user: null });
      return null;
    }
  },

  login: async (input) => {
    const res = await authApi.login(input);
    set({ user: res.user, initialized: true });
    return res.user;
  },

  register: async (input) => {
    const res = await authApi.register(input);
    set({ user: res.user, initialized: true });
    return res;
  },

  recover: async (input) => {
    const res = await authApi.recover(input);
    set({ user: res.user, initialized: true });
    return res;
  },

  logout: async () => {
    await authApi.logout().catch(() => {});
    set({ user: null });
  },

  logoutAll: async () => {
    await authApi.logoutAll();
    set({ user: null });
  },

  setUser: (user) => set({ user }),
}));
