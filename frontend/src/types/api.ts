// ============================================================================
// DS Conhecimento — Contratos Tipados da API FastAPI (backend/app/api.py)
// ============================================================================

export type DocumentStatus = 'draft' | 'in_review' | 'published';

export type RoleName = 'reader' | 'editor' | 'reviewer' | 'approver' | 'admin';

export interface Department {
  id: number;
  name: string;
  slug: string;
  description?: string | null;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  department_id?: number | null;
}

export interface Tag {
  id: number;
  name: string;
  slug: string;
}

export interface DepartmentRoleAssignment {
  department_id: number | null;
  department_slug?: string | null;
  department_name?: string | null;
  role_name: RoleName;
}

export interface UserProfile {
  id: number;
  username: string;
  full_name: string;
  email: string;
  is_active: boolean;
  is_global_admin: boolean;
  global_role?: RoleName;
  departments: Department[];
  roles: DepartmentRoleAssignment[];
}

export interface DocumentSummary {
  id: number;
  title: string;
  slug: string;
  description?: string | null;
  status: DocumentStatus;
  department_id: number;
  department_slug: string;
  department_name: string;
  category_id?: number | null;
  category_name?: string | null;
  category_slug?: string | null;
  version_number: number;
  updated_at: string;
  tags: string[];
}

export interface DocumentVersionInfo {
  id: number;
  version_number: number;
  title_snapshot: string;
  content_markdown: string;
  change_summary?: string | null;
  created_by: number;
  author_name?: string;
  created_at: string;
}

export interface DocumentDetail extends DocumentSummary {
  content_markdown: string;
  versions: DocumentVersionInfo[];
  rejection_reason?: string | null;
}

export interface AuditLogEntry {
  id: number;
  actor_user_id: number | null;
  actor_name?: string | null;
  actor_username?: string | null;
  action: string;
  target_type: string;
  target_id?: number | null;
  details?: Record<string, unknown> | null;
  created_at: string;
}

export interface AuditFilterParams {
  q?: string;
  action?: string;
  actor_id?: number;
  limit?: number;
  offset?: number;
}

export interface HealthCheckResponse {
  status: string;
  project?: string;
  version?: string;
}
