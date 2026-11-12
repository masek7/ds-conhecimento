import { Routes, Route } from 'react-router';
import { AppShell } from '@/components/layout/app-shell';
import {
  ProtectedRoute,
  RequireAdminRoute,
} from '@/features/auth/components/protected-route';
import { LoginPage } from '@/features/auth/pages/login-page';
import { CatalogPage } from '@/features/catalog/pages/catalog-page';
import { DocumentReaderPage } from '@/features/documents/pages/document-reader-page';
import { DocumentEditorPage } from '@/features/editor/pages/document-editor-page';
import { GovernancePage } from '@/features/governance/pages/governance-page';
import { NotFoundShellPage } from '@/features/shell/pages/shell-pages';

/**
 * Árvore de Rotas Oficial do DS Conhecimento.
 * - `/login`: Rota pública de autenticação corporativa.
 * - Rotas protegidas via cookie HttpOnly e RBAC:
 *   - `/`: Acervo de manuais com filtros e busca.
 *   - `/departments/:deptSlug`: Filtro por departamento.
 *   - `/departments/:deptSlug/categories/:catSlug`: Filtro por categoria.
 *   - `/documents/:deptSlug/:docSlug`: Leitor de procedimento normativo com versões e comentários.
 *   - `/documents/:deptSlug/:docSlug/edit`: Editor Tiptap GFM com round-trip idempotente.
 *   - `/documents/:docId`: Rota de conveniência por identificador.
 *   - `/documents/:docId/edit`: Editor por identificador.
 *   - `/governance`: Gestão administrativa restrita (RequireAdminRoute).
 */
export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<CatalogPage />} />
          <Route path="departments/:deptSlug" element={<CatalogPage />} />
          <Route
            path="departments/:deptSlug/categories/:catSlug"
            element={<CatalogPage />}
          />
          <Route path="documents/:deptSlug/:docSlug" element={<DocumentReaderPage />} />
          <Route path="documents/:deptSlug/:docSlug/edit" element={<DocumentEditorPage />} />
          <Route path="documents/:docId" element={<DocumentReaderPage />} />
          <Route path="documents/:docId/edit" element={<DocumentEditorPage />} />
          <Route
            path="governance"
            element={
              <RequireAdminRoute>
                <GovernancePage />
              </RequireAdminRoute>
            }
          />
          <Route path="*" element={<NotFoundShellPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
