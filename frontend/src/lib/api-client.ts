// ============================================================================
// DS Conhecimento — Cliente HTTP Seguro (HttpOnly Cookie + Anti-CSRF + Zero Token em URL/localStorage)
// ============================================================================

export class ApiError extends Error {
  public readonly status: number;
  public readonly detail: string;
  public readonly payload?: unknown;

  constructor(status: number, detail: string, payload?: unknown) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.payload = payload;
  }
}

export function getApiErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.detail) return err.detail;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined | null>;
}

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

type UnauthorizedHandler = (endpoint: string, detail: string) => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

/**
 * Registra o listener global para respostas 401 (sessão expirada ou revogada).
 * Endpoints de login (`/api/auth/login`) e probe inicial (`/api/auth/current-user`)
 * são tratados diretamente pelo fluxo de autenticação.
 */
export function registerUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

function buildUrl(
  endpoint: string,
  params?: Record<string, string | number | boolean | undefined | null>
): string {
  if (!params) return endpoint;
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    // Proibição estrita de segurança (CWE-598): nunca serializar tokens de autenticação na query string
    if (key.toLowerCase() === 'token' || key.toLowerCase() === 'access_token') {
      throw new Error('Violação de segurança: tokens não podem ser transmitidos via query parameters.');
    }
    if (value !== undefined && value !== null && value !== '') {
      searchParams.set(key, String(value));
    }
  }
  const queryString = searchParams.toString();
  return queryString ? `${endpoint}?${queryString}` : endpoint;
}

async function parseApiErrorResponse(
  response: Response,
  fallbackDetail: string
): Promise<{ detail: string; payload?: unknown }> {
  let detail = fallbackDetail;
  let payload: unknown;
  try {
    const errorJson = await response.json();
    if (typeof errorJson?.detail === 'string') {
      detail = errorJson.detail;
    } else if (
      typeof errorJson?.detail === 'object' &&
      errorJson?.detail !== null &&
      !Array.isArray(errorJson.detail)
    ) {
      payload = errorJson.detail;
      const maybeMsg = (errorJson.detail as { message?: unknown }).message;
      if (typeof maybeMsg === 'string' && maybeMsg) {
        detail = maybeMsg;
      }
    } else if (Array.isArray(errorJson?.detail) && errorJson.detail.length > 0) {
      const messages = errorJson.detail
        .map((item: { loc?: unknown[]; msg?: unknown }) => {
          const field = Array.isArray(item?.loc)
            ? String(item.loc[item.loc.length - 1] ?? '')
            : '';
          const msg = typeof item?.msg === 'string' ? item.msg : '';
          return field && msg ? `${field}: ${msg}` : msg;
        })
        .filter(Boolean);
      if (messages.length > 0) {
        detail = messages.join('; ');
      }
    }
  } catch {
    // ignora erro de parse JSON em respostas vazias ou binárias
  }
  return { detail, payload };
}

function notifyUnauthorizedIfApplicable(
  status: number,
  endpoint: string,
  detail: string
): void {
  if (
    status === 401 &&
    unauthorizedHandler &&
    !endpoint.startsWith('/api/auth/login') &&
    !endpoint.startsWith('/api/auth/current-user')
  ) {
    unauthorizedHandler(endpoint, detail);
  }
}

export async function apiRequest<T>(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { body, params, headers: customHeaders, method = 'GET', ...rest } = options;
  const upperMethod = method.toUpperCase();
  const url = buildUrl(endpoint, params);

  const headers = new Headers(customHeaders);

  // Barreira Anti-CSRF obrigatória em todas as mutações (inclusive multipart/form-data)
  if (MUTATION_METHODS.has(upperMethod)) {
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }

  let serializedBody: BodyInit | undefined;
  if (body instanceof FormData) {
    // Para multipart/form-data, não definir Content-Type manualmente (o navegador injeta o boundary)
    serializedBody = body;
  } else if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
    serializedBody = JSON.stringify(body);
  }

  const response = await fetch(url, {
    ...rest,
    method: upperMethod,
    headers,
    body: serializedBody,
    // Autenticação primária via cookie HttpOnly (ds_auth_token) sem uso de localStorage
    credentials: 'same-origin',
  });

  if (!response.ok) {
    const { detail, payload } = await parseApiErrorResponse(
      response,
      `Erro HTTP ${response.status}`
    );
    notifyUnauthorizedIfApplicable(response.status, endpoint, detail);
    throw new ApiError(response.status, detail, payload);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

/**
 * Download seguro de binários (PDF e CSV de Auditoria) via fetch + Blob autenticado por cookie HttpOnly,
 * eliminando definitivamente o uso de ?token= na URL (CWE-598).
 */
export async function downloadAuthenticatedBlob(
  endpoint: string,
  params?: Record<string, string | number | boolean | undefined | null>
): Promise<Blob> {
  const url = buildUrl(endpoint, params);
  const response = await fetch(url, {
    method: 'GET',
    credentials: 'same-origin',
    headers: new Headers({
      'X-Requested-With': 'XMLHttpRequest',
    }),
  });

  if (!response.ok) {
    const { detail, payload } = await parseApiErrorResponse(
      response,
      `Falha ao exportar arquivo (${response.status})`
    );
    notifyUnauthorizedIfApplicable(response.status, endpoint, detail);
    throw new ApiError(response.status, detail, payload);
  }

  return await response.blob();
}

export const apiClient = {
  get: <T>(endpoint: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'GET' }),
  post: <T>(endpoint: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'POST', body }),
  put: <T>(endpoint: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'PUT', body }),
  patch: <T>(endpoint: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'PATCH', body }),
  delete: <T>(endpoint: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(endpoint, { ...options, method: 'DELETE' }),
  downloadBlob: downloadAuthenticatedBlob,
};
