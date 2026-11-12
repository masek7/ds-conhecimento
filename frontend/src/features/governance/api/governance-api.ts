import { apiClient } from '@/lib/api-client';

export interface AdminUserItem {
  id: number | string;
  username: string;
  display_name: string;
  email: string | null;
  is_active: boolean;
  is_admin: boolean;
  global_roles: string[];
  departments: string[];
  department_slugs?: string[];
  department_ids?: number[];
  department_objects?: Array<{ id: number; name: string; slug: string }>;
  department_roles?: Record<string, string[]>;
  created_at?: string | null;
}

export interface AuditLogItem {
  id: number | string;
  created_at: string | null;
  action: string;
  actor: string;
  target_type?: string | null;
  target_id?: string | number | null;
  details?: Record<string, any> | string | null;
  ip_address?: string | null;
}

export interface AuditLogsResponse {
  total: number;
  logs: AuditLogItem[];
}

export async function fetchAdminUsersApi(): Promise<AdminUserItem[]> {
  const response = await apiClient.get<AdminUserItem[]>('/api/admin/users');
  return Array.isArray(response) ? response : [];
}

export async function updateAdminUserStatusApi(userId: number | string, isActive: boolean): Promise<void> {
  await apiClient.patch(`/api/admin/users/${userId}/status`, { is_active: isActive });
}

export interface AdminCreateUserPayload {
  username: string;
  display_name: string;
  email?: string;
  password: string;
  is_active?: boolean;
  is_admin?: boolean;
  global_role?: string;
  departments?: string[];
  department_roles?: Record<string, string>;
}

export interface AdminUpdateUserPayload {
  display_name?: string;
  email?: string;
  password?: string;
  is_active?: boolean;
  is_admin?: boolean;
  global_role?: string;
  departments?: string[];
  department_roles?: Record<string, string>;
}

export async function createAdminUserApi(payload: AdminCreateUserPayload): Promise<AdminUserItem> {
  return apiClient.post<AdminUserItem>('/api/admin/users', payload);
}

export async function updateAdminUserApi(
  userId: number | string,
  payload: AdminUpdateUserPayload
): Promise<AdminUserItem> {
  return apiClient.put<AdminUserItem>(`/api/admin/users/${userId}`, payload);
}

export async function updateAdminUserRolesApi(
  userId: number | string,
  payload: { display_name?: string; email?: string; is_admin?: boolean; global_roles?: string[] }
): Promise<void> {
  await apiClient.put(`/api/admin/users/${userId}`, payload);
}

export async function fetchAuditLogsApi(limit = 100, actionFilter?: string): Promise<AuditLogsResponse> {
  const params = new URLSearchParams();
  params.set('limit', limit.toString());
  if (actionFilter) params.set('action', actionFilter);

  const res = await apiClient.get<AuditLogsResponse>(`/api/admin/audit/logs?${params.toString()}`);
  if (res && Array.isArray((res as any).logs)) {
    return res;
  }
  // Fallback se vier como array direto
  if (Array.isArray(res)) {
    return { total: (res as any).length, logs: res as unknown as AuditLogItem[] };
  }
  return { total: 0, logs: [] };
}
