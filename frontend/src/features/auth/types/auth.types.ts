// ============================================================================
// DS Conhecimento — Contratos Reais de Autenticação e RBAC (Backend FastAPI)
// ============================================================================

/**
 * Representa o usuário autenticado retornado por:
 * - POST /api/auth/login
 * - GET /api/auth/current-user
 * - POST /api/auth/switch-user
 *
 * Alinhado exatamente à estrutura retornada em `backend/app/api.py`.
 */
export interface AuthUser {
  id: number;
  username: string;
  display_name: string;
  email: string;
  departments: string[];
  is_admin: boolean;
  global_roles: string[];
  department_roles: Record<string, string[]>;
}

export interface LoginCredentials {
  username: string;
  password: string;
}

/**
 * Resposta sanitizada na fronteira do cliente HTTP (`auth-api.ts`).
 * O campo legado `access_token` retornado pelo backend para retrocompatibilidade
 * com o frontend Vanilla JS é descartado imediatamente na camada de transporte,
 * nunca sendo exposto a estados React, hooks, logs ou DevTools.
 */
export interface LoginResponse {
  user: AuthUser;
}

export interface LogoutResponse {
  message: string;
}

/**
 * Representa cada item retornado por `GET /api/auth/users` para o simulador
 * de papéis administrativo (`Simular Papel (Admin)`).
 */
export interface SwitchableUserBrief {
  username: string;
  display_name: string;
  email: string;
  is_current: boolean;
  global_roles: string[];
  departments: string[];
}

export interface SwitchUserResponse {
  message: string;
  user: AuthUser;
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';
