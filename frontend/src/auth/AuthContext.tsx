import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authStore } from '../api/client';
import { authApi } from '../api/endpoints';
import type { User } from '../api/types';

const TOKEN_KEY = 'ticket.token';
const USER_KEY = 'ticket.user';

interface AuthContextValue {
  user: User | null;
  login(input: { email: string; password: string }): Promise<User>;
  register(input: { name: string; email: string; password: string }): Promise<User>;
  logout(): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const readStoredUser = (): User | null => {
  const raw = sessionStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as User;
  } catch {
    return null;
  }
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(readStoredUser);

  const storeSession = useCallback(
    (token: string, nextUser: User) => {
      sessionStorage.setItem(TOKEN_KEY, token);
      sessionStorage.setItem(USER_KEY, JSON.stringify(nextUser));
      // A direct sign-in can switch accounts without a sign-out, so drop any cached data here too.
      queryClient.clear();
      setUser(nextUser);
    },
    [queryClient],
  );

  const logout = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    // User A's cached bookings must never reach user B on the same tab.
    queryClient.clear();
    setUser(null);
  }, [queryClient]);

  // A 401 from any request clears the session, so the UI never trusts a dead token.
  useEffect(() => {
    authStore.onUnauthorized = logout;
  }, [logout]);

  const login = useCallback(
    async (input: { email: string; password: string }) => {
      const { token, user: nextUser } = await authApi.login(input);
      storeSession(token, nextUser);
      return nextUser;
    },
    [storeSession],
  );

  const register = useCallback(
    async (input: { name: string; email: string; password: string }) => {
      const created = await authApi.register(input);
      const { token, user: nextUser } = await authApi.login({
        email: input.email,
        password: input.password,
      });
      storeSession(token, { ...nextUser, ...created });
      return created;
    },
    [storeSession],
  );

  const value = useMemo(
    () => ({ user, login, register, logout }),
    [user, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
