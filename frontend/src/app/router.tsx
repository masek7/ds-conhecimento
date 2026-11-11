import { Routes, Route } from 'react-router';
import { AppShell } from '@/components/layout/app-shell';
import {
  ProtectedRoute,
  RequireAdminRoute,
} from '@/features/auth/components/protected-route';
import { LoginPage } from '@/features/auth/pages/login-page';
import {
  CatalogShellPage,
  DocumentShellPage,
  GovernanceShellPage,
  NotFoundShellPage,
} from '@/features/shell/pages/shell-pages';

/**
 * Árvore de Rotas Oficial da Etapa 2A + 2B (Layout Shell + Autenticação e RBAC).
 * - `/login`: Rota pública de autenticação institucional.
 * - Demais rotas: Protegidas por `<ProtectedRoute />` (restauração de sessão via cookie HttpOnly).
 * - `/governance`: Protegida adicionalmente por `<RequireAdminRoute />`.
 */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<CatalogShellPage />} />
          <Route path="departments/:deptSlug" element={<CatalogShellPage />} />
          <Route
            path="departments/:deptSlug/categories/:catSlug"
            element={<CatalogShellPage />}
          />
          <Route path="documents/:docId" element={<DocumentShellPage />} />
          <Route path="documents/:docId/edit" element={<DocumentShellPage />} />
          <Route
            path="governance"
            element={
              <RequireAdminRoute>
                <GovernanceShellPage />
              </RequireAdminRoute>
            }
          />
          <Route path="*" element={<NotFoundShellPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
