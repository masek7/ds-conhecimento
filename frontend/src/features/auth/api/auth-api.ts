import { apiClient } from '@/lib/api-client';
import type {
  AuthUser,
  LoginCredentials,
  LoginResponse,
  LogoutResponse,
  SwitchableUserBrief,
  SwitchUserResponse,
} from '@/features/auth/types/auth.types';

interface RawBackendLoginPayload {
  user: AuthUser;
  access_token?: string;
  token_type?: string;
}

interface RawBackendSwitchUserPayload {
  message: string;
  user: AuthUser;
  access_token?: string;
  token_type?: string;
}

/**
 * Autentica o colaborador via `POST /api/auth/login`.
 * O backend valida a senha Argon2id, grava o cookie HttpOnly `ds_auth_token`
 * (`SameSite=Lax`, `max_age=7 dias`), registra `AuditLog(action="auth.login")`
 * e retorna o perfil estruturado de permissões.
 *
 * Segurança (Defesa em Profundidade):
 * Qualquer `access_token` presente no JSON por retrocompatibilidade com o legado
 * é descartado imediatamente nesta fronteira, garantindo exposição zero ao restante do frontend.
 */
export async function loginApi(credentials: LoginCredentials): Promise<LoginResponse> {
  const raw = await apiClient.post<RawBackendLoginPayload>('/api/auth/login', credentials);
  return { user: raw.user };
}

/**
 * Restaura a sessão ativa via `GET /api/auth/current-user` lendo o cookie HttpOnly
 * `ds_auth_token` no servidor FastAPI.
 * Nota arquitetural: o endpoint real no backend é `/api/auth/current-user` (não `/api/auth/me`).
 */
export async function fetchCurrentUserApi(): Promise<AuthUser> {
  return apiClient.get<AuthUser>('/api/auth/current-user');
}

/**
 * Encerra a sessão ativa via `POST /api/auth/logout`, removendo o cookie HttpOnly
 * `ds_auth_token` e registrando `AuditLog(action="auth.logout")`.
 */
export async function logoutApi(): Promise<LogoutResponse> {
  return apiClient.post<LogoutResponse>('/api/auth/logout');
}

/**
 * Lista os perfis cadastrados no sistema (`GET /api/auth/users`) para permitir
 * a alternância de papel em homologação por administradores.
 */
export async function fetchSwitchableUsersApi(): Promise<SwitchableUserBrief[]> {
  return apiClient.get<SwitchableUserBrief[]>('/api/auth/users');
}

/**
 * Alterna a sessão para outro usuário (`POST /api/auth/switch-user`).
 * Exclusivo para `Administrador` (`is_admin: true`), validado pelo backend FastAPI (`403` caso contrário).
 * Descarta imediatamente `access_token` na fronteira de rede, operando apenas via cookie HttpOnly.
 */
export async function switchUserApi(username: string): Promise<SwitchUserResponse> {
  const raw = await apiClient.post<RawBackendSwitchUserPayload>('/api/auth/switch-user', {
    username,
  });
  return {
    message: raw.message,
    user: raw.user,
  };
}
