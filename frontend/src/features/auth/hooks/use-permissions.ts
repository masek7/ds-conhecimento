import * as React from 'react';
import { useAuth } from '@/features/auth/context/auth-context';
import type { AuthUser } from '@/features/auth/types/auth.types';

export interface UserPermissionsView {
  /** Verdadeiro quando o backend informa `user.is_admin === true` ou papel global `Administrador`. */
  isAdmin: boolean;
  /**
   * Verdadeiro quando o usuário possui papéis de autoria/gestão em ao menos um departamento
   * ou é Administrador Global (utilizado apenas para exibir/ocultar atalhos ergonômicos como
   * "+ Novo Manual" e "Importar DOCX"; a autorização final por documento permanece no backend via ADR-005).
   */
  canCreateDocument: boolean;
  /** Rótulo institucional resumido do papel principal para exibição na Sidebar. */
  primaryRoleLabel: string;
  /** Iniciais do colaborador para o avatar institucional (ex: "CS"). */
  initials: string;
  /** Lista de papéis de departamento formatada para exibição no menu de sessão. */
  departmentRolesSummary: Array<{ department: string; roles: string[] }>;
}

const AUTHORING_ROLES = new Set([
  'Administrador',
  'Gestor de Departamento',
  'Editor',
  'Revisor',
]);

export function computeUserPermissionsView(user: AuthUser | null): UserPermissionsView {
  if (!user) {
    return {
      isAdmin: false,
      canCreateDocument: false,
      primaryRoleLabel: 'Visitante',
      initials: '--',
      departmentRolesSummary: [],
    };
  }

  const isAdmin =
    Boolean(user.is_admin) || (user.global_roles ?? []).includes('Administrador');

  const deptEntries = Object.entries(user.department_roles ?? {});
  const hasDeptAuthoringRole = deptEntries.some(([, roles]) =>
    roles.some((r) => AUTHORING_ROLES.has(r))
  );
  const hasGlobalAuthoringRole = (user.global_roles ?? []).some((r) =>
    AUTHORING_ROLES.has(r)
  );

  const canCreateDocument = isAdmin || hasGlobalAuthoringRole || hasDeptAuthoringRole;

  let primaryRoleLabel = 'Leitor Corporativo';
  if (isAdmin) {
    primaryRoleLabel = 'Administrador Geral';
  } else if (deptEntries.length > 0) {
    const [firstDept, firstRoles] = deptEntries[0];
    const mainRole = firstRoles[0] ?? 'Colaborador';
    primaryRoleLabel =
      deptEntries.length === 1
        ? `${mainRole} • ${firstDept}`
        : `${mainRole} (${deptEntries.length} depts)`;
  } else if ((user.global_roles ?? []).length > 0) {
    primaryRoleLabel = user.global_roles[0];
  }

  const cleanName = (user.display_name || user.username || 'US')
    .replace(/\(.*?\)/g, '')
    .trim();
  const parts = cleanName.split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
      : cleanName.slice(0, 2).toUpperCase();

  const departmentRolesSummary = deptEntries.map(([department, roles]) => ({
    department,
    roles,
  }));

  return {
    isAdmin,
    canCreateDocument,
    primaryRoleLabel,
    initials,
    departmentRolesSummary,
  };
}

/**
 * Hook de reflexão de permissões na interface (UI Ergonomics).
 *
 * IMPORTANTE (Preservação Arquitetural ADR-005):
 * Este hook NÃO duplica a árvore de decisão de controle de acesso do backend
 * (`check_document_access` em `backend/app/modules/permissions/service.py`).
 * - Para ações sobre um documento específico (Editar, Publicar, Excluir), a UI
 *   consome os atributos `doc.can_edit` e `doc.can_publish` pré-calculados pelo FastAPI.
 * - Para elementos globais de navegação (link de Governança, botão "+ Novo Manual"),
 *   este hook reflete o perfil retornado por `/api/auth/current-user`.
 */
export function usePermissions(): UserPermissionsView {
  const { user } = useAuth();
  return React.useMemo(() => computeUserPermissionsView(user), [user]);
}
