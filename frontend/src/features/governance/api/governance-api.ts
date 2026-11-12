import { apiClient } from '@/lib/api-client';

export interface AdminUserItem {
  id: string;
  username: string;
  email: string;
  display_name: string;
  is_active: boolean;
  is_admin: boolean;
  global_roles: string[];
  department_memberships: Array<{
    department_id: string;
    department_name: string;
    department_slug: string;
    roles: string[];
  }>;
}

export interface AuditLogItem {
  id: string;
  created_at: string;
  user_name: string;
  action: string;
  details: string;
  ip_address?: string;
}

export async function fetchAdminUsersApi(): Promise<AdminUserItem[]> {
  return apiClient.get<AdminUserItem[]>('/api/admin/users');
}

export async function updateAdminUserStatusApi(userId: string, isActive: boolean): Promise<void> {
  await apiClient.put(`/api/admin/users/${userId}/status`, { is_active: isActive });
}

export async function updateAdminUserRolesApi(
  userId: string,
  payload: { is_admin?: boolean; global_roles?: string[] }
): Promise<void> {
  await apiClient.put(`/api/admin/users/${userId}`, payload);
}

export async function fetchAuditLogsApi(limit = 100, actionFilter?: string): Promise<AuditLogItem[]> {
  const params = new URLSearchParams();
  params.set('limit', limit.toString());
  if (actionFilter) params.set('action', actionFilter);

  return apiClient.get<AuditLogItem[]>(`/api/admin/audit-logs?${params.toString()}`);
}
