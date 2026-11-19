import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { registerUnauthorizedHandler } from '@/lib/api-client';
import {
  fetchCurrentUserApi,
  loginApi,
  logoutApi,
  switchUserApi,
} from '@/features/auth/api/auth-api';
import type {
  AuthStatus,
  AuthUser,
  LoginCredentials,
} from '@/features/auth/types/auth.types';

export interface AuthContextValue {
  user: AuthUser | null;
  status: AuthStatus;
  sessionExpiredMessage: string | null;
  login: (credentials: LoginCredentials) => Promise<AuthUser>;
  logout: () => Promise<void>;
  switchUser: (username: string) => Promise<AuthUser>;
  refreshSession: () => Promise<AuthUser | null>;
  clearSessionExpiredMessage: () => void;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

export interface AuthProviderProps {
  children: React.ReactNode;
  /**
   * Opcional para testes unitários isolados de componentes que já assumem sessão ativa.
   * Em produção, é omitido e a sessão é sempre restaurada via GET /api/auth/current-user.
   */
  initialUser?: AuthUser | null;
}

export function AuthProvider({ children, initialUser }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const [user, setUser] = React.useState<AuthUser | null>(initialUser ?? null);
  const [status, setStatus] = React.useState<AuthStatus>(
    initialUser === undefined ? 'loading' : initialUser ? 'authenticated' : 'unauthenticated'
  );
  const [sessionExpiredMessage, setSessionExpiredMessage] = React.useState<string | null>(
    null
  );

  const refreshSession = React.useCallback(async (): Promise<AuthUser | null> => {
    try {
      const currentUser = await fetchCurrentUserApi();
      setUser(currentUser);
      setStatus('authenticated');
      return currentUser;
    } catch {
      setUser(null);
      setStatus('unauthenticated');
      return null;
    }
  }, []);

  // Restauração inicial da sessão via cookie HttpOnly (GET /api/auth/current-user)
  React.useEffect(() => {
    if (initialUser !== undefined) {
      return;
    }
    let isMounted = true;
    fetchCurrentUserApi()
      .then((currentUser) => {
        if (!isMounted) return;
        setUser(currentUser);
        setStatus('authenticated');
      })
      .catch(() => {
        if (!isMounted) return;
        setUser(null);
        setStatus('unauthenticated');
      });

    return () => {
      isMounted = false;
    };
  }, [initialUser]);

  // Interceptador global de 401 (expiração de token JWT ou revogação de usuário inativo no backend)
  React.useEffect(() => {
    registerUnauthorizedHandler((_endpoint, detail) => {
      queryClient.clear();
      setUser(null);
      setStatus('unauthenticated');
      setSessionExpiredMessage(
        detail && detail !== 'Não autenticado. Faça login para continuar.'
          ? detail
          : 'Sua sessão expirou ou foi revogada. Faça login novamente para continuar.'
      );
    });

    return () => {
      registerUnauthorizedHandler(null);
    };
  }, [queryClient]);

  const login = React.useCallback(
    async (credentials: LoginCredentials): Promise<AuthUser> => {
      const response = await loginApi(credentials);
      // Limpa qualquer cache residual antes de hidratar a nova sessão autenticada
      queryClient.clear();
      setSessionExpiredMessage(null);
      setUser(response.user);
      setStatus('authenticated');
      return response.user;
    },
    [queryClient]
  );

  const logout = React.useCallback(async (): Promise<void> => {
    try {
      await logoutApi();
    } catch {
      // Mesmo se o cookie já tiver expirado no servidor, limpa o estado local com segurança
    } finally {
      queryClient.clear();
      setSessionExpiredMessage(null);
      setUser(null);
      setStatus('unauthenticated');
    }
  }, [queryClient]);

  const switchUser = React.useCallback(
    async (username: string): Promise<AuthUser> => {
      const response = await switchUserApi(username);
      // Expurga imediatamente o cache de documentos/auditoria para evitar vazamento entre papéis
      queryClient.clear();
      setSessionExpiredMessage(null);
      setUser(response.user);
      setStatus('authenticated');
      return response.user;
    },
    [queryClient]
  );

  const clearSessionExpiredMessage = React.useCallback(() => {
    setSessionExpiredMessage(null);
  }, []);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      sessionExpiredMessage,
      login,
      logout,
      switchUser,
      refreshSession,
      clearSessionExpiredMessage,
    }),
    [
      user,
      status,
      sessionExpiredMessage,
      login,
      logout,
      switchUser,
      refreshSession,
      clearSessionExpiredMessage,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = React.useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser utilizado dentro de um AuthProvider');
  }
  return context;
}

export function useOptionalAuth(): AuthContextValue | null {
  return React.useContext(AuthContext);
}
