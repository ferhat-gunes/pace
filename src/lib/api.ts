import type {
  AuthUser,
  Checkin,
  CreateGroupInput,
  CreateHabitInput,
  CreateInviteInput,
  Habit,
  LoginInput,
  PaceBackup,
  PrivacySettings,
  ReactionInput,
  UpdateHabitInput,
  UpsertCheckinInput,
} from '@shared/schemas';

export type { AuthUser };

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const timeoutSignal = AbortSignal.timeout(15_000);
  const signal = init.signal ? AbortSignal.any([init.signal, timeoutSignal]) : timeoutSignal;

  const response = await fetch(`/api/v1${path}`, {
    credentials: 'include',
    ...init,
    signal,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errObj = (
      parsed as { error?: { code?: string; message?: string; details?: unknown } } | null
    )?.error;
    throw new ApiClientError(
      response.status,
      errObj?.code ?? 'HTTP_ERROR',
      errObj?.message ?? 'Sunucu isteği tamamlanamadı.',
      errObj?.details,
    );
  }

  return parsed as T;
}

export const authApi = {
  capabilities: () => apiRequest<{ version: number; pushEnabled: boolean }>('/auth/capabilities'),
  me: () => apiRequest<{ user: AuthUser | null }>('/auth/me'),
  login: (input: LoginInput) =>
    apiRequest<{ user: AuthUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  requestOtp: (email: string, purpose: 'login' | 'delete_account' = 'login') =>
    apiRequest<{ ok: boolean; cooldownSec: number; devCode?: string }>('/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify({ email, purpose }),
    }),
  verifyOtp: (email: string, code: string) =>
    apiRequest<{ user: AuthUser; isNewUser: boolean }>('/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    }),
  setPassword: (newPassword: string, opts?: { currentPassword?: string; otpCode?: string }) =>
    apiRequest<{ ok: boolean; hasPassword: boolean }>('/auth/password/set', {
      method: 'POST',
      body: JSON.stringify({ newPassword, ...opts }),
    }),
  logout: () => apiRequest<{ ok: boolean }>('/auth/logout', { method: 'POST', body: '{}' }),
  logoutAll: () => apiRequest<{ ok: boolean }>('/auth/logout-all', { method: 'POST', body: '{}' }),
  deleteAccount: (payload: { password?: string; otpCode?: string }) =>
    apiRequest<{ ok: boolean }>('/auth/account', {
      method: 'DELETE',
      body: JSON.stringify(payload),
    }),
};

export const habitsApi = {
  list: (since?: string) =>
    apiRequest<{ habits: Habit[]; checkins: Checkin[] }>(
      since ? `/habits?since=${encodeURIComponent(since)}` : '/habits',
    ),
  create: (input: CreateHabitInput) =>
    apiRequest<{ habit: Habit }>('/habits', { method: 'POST', body: JSON.stringify(input) }),
  update: (id: string, input: UpdateHabitInput) =>
    apiRequest<{ ok: boolean }>(`/habits/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  resetBiriken: (id: string, resetDate?: string) =>
    apiRequest<{ ok: boolean; birikenResetAt: string }>(`/habits/${id}/biriken/reset`, {
      method: 'POST',
      body: JSON.stringify(resetDate ? { resetDate } : {}),
    }),
  remove: (id: string) => apiRequest<{ ok: boolean }>(`/habits/${id}`, { method: 'DELETE' }),
  upsertCheckin: (habitId: string, day: string, input: UpsertCheckinInput) =>
    apiRequest<{ ok: boolean; revision: number }>(`/habits/${habitId}/check-ins/${day}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  importBackup: (backup: PaceBackup) =>
    apiRequest<{ ok: boolean; importedHabits: number; importedCheckins: number }>(
      '/backup/import',
      { method: 'POST', body: JSON.stringify(backup) },
    ),
};

export interface GroupSummary {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  memberCount: number;
  habitCount: number;
  myRole: string;
}

export interface GroupDetailResponse {
  group: { id: string; name: string; description: string; ownerId: string };
  myRole: string;
  members: Array<{
    userId: string;
    role: string;
    username: string | null;
    displayName: string;
  }>;
  habits: Array<{
    id: string;
    rootId?: string;
    name: string;
    tracking: string;
    direction?: string;
    target: number;
    unit: string;
  }>;
  weekDays: string[];
  checkins: Array<{
    habitId: string;
    userId: string;
    habitDate: string;
    value: number;
  }>;
}

export const socialApi = {
  updateProfile: (input: {
    displayName?: string;
    username?: string;
    weekStart?: 0 | 1;
    timezone?: string;
  }) =>
    apiRequest<{ user: AuthUser }>('/profile', { method: 'PATCH', body: JSON.stringify(input) }),
  getPrivacy: () =>
    apiRequest<
      PrivacySettings & {
        blockedUserIds: string[];
        blockedUsers?: Array<{ id: string; username: string | null; displayName: string }>;
      }
    >('/privacy'),
  updatePrivacy: (input: PrivacySettings) =>
    apiRequest<{ ok: boolean }>('/privacy', { method: 'PATCH', body: JSON.stringify(input) }),
  blockUser: (userId: string) =>
    apiRequest<{ ok: boolean; blockedUserIds: string[] }>(`/privacy/block/${userId}`, {
      method: 'POST',
    }),
  unblockUser: (userId: string) =>
    apiRequest<{ ok: boolean; blockedUserIds: string[] }>(`/privacy/block/${userId}`, {
      method: 'DELETE',
    }),
  searchUsers: (q: string) =>
    apiRequest<{ users: Array<{ id: string; username: string | null; displayName: string }> }>(
      `/users/search?q=${encodeURIComponent(q)}`,
    ),
  getUserProfile: (username: string) =>
    apiRequest<{
      profile: {
        id: string;
        username: string | null;
        displayName: string;
        isFriend: boolean;
        friendshipStatus: string;
        isPrivate: boolean;
      };
    }>(`/users/${encodeURIComponent(username)}`),
  getFriends: () =>
    apiRequest<{
      friends: Array<{ id: string; username: string | null; displayName: string }>;
      incoming: Array<{
        requestId: string;
        userId: string;
        username: string | null;
        displayName: string;
      }>;
      outgoing: Array<{
        requestId: string;
        userId: string;
        username: string | null;
        displayName: string;
      }>;
    }>('/friends'),
  sendFriendRequest: (targetUserId: string) =>
    apiRequest<{ requestId: string; status: string }>('/friends/requests', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),
  respondFriendRequest: (requestId: string, action: 'accept' | 'decline') =>
    apiRequest<{ ok: boolean; status: string }>(`/friends/requests/${requestId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),
  removeFriend: (userId: string) =>
    apiRequest<{ ok: boolean }>(`/friends/${userId}`, { method: 'DELETE' }),
  getGroups: () => apiRequest<{ groups: GroupSummary[] }>('/groups'),
  createGroup: (input: CreateGroupInput) =>
    apiRequest<{ id: string; name: string; description: string }>('/groups', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateGroup: (id: string, input: CreateGroupInput) =>
    apiRequest<{ ok: boolean; name: string; description: string }>(`/groups/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  removeGroupMember: (groupId: string, userId: string) =>
    apiRequest<{ ok: boolean }>(`/groups/${groupId}/members/${userId}`, {
      method: 'DELETE',
    }),
  getGroupDetail: (id: string) => apiRequest<GroupDetailResponse>(`/groups/${id}`),
  leaveGroup: (id: string) =>
    apiRequest<{ ok: boolean }>(`/groups/${id}/leave`, { method: 'POST', body: '{}' }),
  transferGroup: (id: string, targetUserId: string) =>
    apiRequest<{ ok: boolean }>(`/groups/${id}/transfer`, {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    }),
  sendReaction: (groupId: string, input: ReactionInput) =>
    apiRequest<{ ok: boolean }>(`/groups/${groupId}/reactions`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  createInvite: (input: CreateInviteInput) =>
    apiRequest<{ token: string; expiresAt: string }>('/invites', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  previewInvite: (token: string) =>
    apiRequest<{
      invite: {
        token: string;
        type: 'group' | 'friend';
        inviterUsername: string | null;
        inviterDisplayName: string;
        group: { id: string; name: string; memberCount: number } | null;
        alreadyMember?: boolean;
        expiresAt: string;
      };
    }>(`/invites/${encodeURIComponent(token)}`),
  respondInvite: (token: string, action: 'accept' | 'decline') =>
    apiRequest<{ ok: boolean; status: string; groupId?: string }>(
      `/invites/${encodeURIComponent(token)}/respond`,
      { method: 'POST', body: JSON.stringify({ action }) },
    ),
};

export interface NotificationItem {
  id: string;
  type: 'reminder' | 'friend_request' | 'group_invite' | 'reaction' | 'system';
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPrefs {
  timezone: string;
  reminderTime: string;
  quietStart: string;
  quietEnd: string;
  dailyEnabled: boolean;
  socialEnabled: boolean;
}

export const notificationsApi = {
  list: () =>
    apiRequest<{ unreadCount: number; notifications: NotificationItem[] }>('/notifications'),
  readAll: () =>
    apiRequest<{ ok: boolean }>('/notifications/read-all', { method: 'POST', body: '{}' }),
  getPreferences: () =>
    apiRequest<{ preferences: NotificationPrefs }>('/notifications/preferences'),
  updatePreferences: (input: Partial<NotificationPrefs>) =>
    apiRequest<{ ok: boolean }>('/notifications/preferences', {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  getPushPublicKey: () =>
    apiRequest<{ publicKey: string | null }>('/notifications/push/public-key'),
  subscribePush: (sub: { endpoint: string; keys: { p256dh: string; auth: string } }) =>
    apiRequest<{ ok: boolean }>('/notifications/push/subscribe', {
      method: 'POST',
      body: JSON.stringify(sub),
    }),
  unsubscribePush: (endpoint: string) =>
    apiRequest<{ ok: boolean }>('/notifications/push/subscribe', {
      method: 'DELETE',
      body: JSON.stringify({ endpoint }),
    }),
};
