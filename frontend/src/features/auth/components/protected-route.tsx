import * as React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '@/features/auth/context/auth-context';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { ErrorState, LoadingState } from '@/components/layout/state-views';

/**
 * Guardião de rotas autenticadas.
 * - Enquanto a sessão está sendo verificada via `GET /api/auth/current-user`,
 *   exibe feedback institucional de carregamento sem flash de tela de login.
 * - Quando não autenticado, redireciona para `/login` preservando a rota de destino (`state.from`).
 */
export function ProtectedRoute({ children }: { children?: React.ReactNode }) {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-secondary p-6">
        <div className="w-full max-w-md">
          <LoadingState
            title="Restaurando sessão corporativa..."
            description="Validando credenciais de segurança junto ao servidor DS Conhecimento."
            skeletonRows={2}
          />
        </div>
      </div>
    );
  }

  if (status === 'unauthenticated' || !user) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location.pathname + location.search }}
      />
    );
  }

  return children ? <>{children}</> : <Outlet />;
}

/**
 * Guardião de rota para o Painel de Governança & Auditoria (`/governance`).
 * Nota de Segurança: o bloqueio na interface é estritamente ergonômico; a autoridade
 * final reside no backend FastAPI (`/api/admin/users` e `/api/audit/logs`), que valida
 * `current_user["is_admin"]` em todas as requisições.
 */
export function RequireAdminRoute({ children }: { children?: React.ReactNode }) {
  const { isAdmin } = usePermissions();

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <ErrorState
          title="Acesso Restrito à Governança Corporativa"
          message="Seu perfil atual não possui permissão de Administrador Global para acessar a gestão de colaboradores e a trilha de auditoria."
          statusCode={403}
          showBackToCatalog={true}
        />
      </div>
    );
  }

  return children ? <>{children}</> : <Outlet />;
}
