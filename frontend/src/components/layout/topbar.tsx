import { Link, useLocation, useParams } from 'react-router';
import {
  PanelLeft,
  Menu,
  FileUp,
  Plus,
  History,
  MessageSquare,
  Download,
  Pencil,
} from 'lucide-react';
import { Breadcrumbs } from './breadcrumbs';
import { useShell } from '@/features/shell/context/shell-context';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { cn } from '@/lib/utils';

export function TopBar() {
  const location = useLocation();
  const params = useParams();
  const {
    isSidebarCollapsed,
    toggleSidebarCollapsed,
    toggleMobileDrawer,
    catalogLayout,
    setCatalogLayout,
  } = useShell();
  const { canCreateDocument } = usePermissions();

  const isDocumentRoute = location.pathname.startsWith('/documents/');
  const isEditingRoute = isDocumentRoute && location.pathname.endsWith('/edit');
  const isReaderRoute = isDocumentRoute && !isEditingRoute;
  const docId = params.docId ?? 'POP-ERP-001';

  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-border-default bg-white px-4 lg:px-6">
      {/* Lado Esquerdo: Alternadores de Sidebar (Mobile + Notebook/Desktop) e Breadcrumbs */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden">
        {/* Botão Hamburger para Mobile / Tablet (< 1024px) */}
        <button
          type="button"
          aria-label="Abrir menu lateral"
          onClick={toggleMobileDrawer}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border-default bg-white text-ink-secondary transition-colors hover:bg-surface-secondary hover:text-ink lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>

        {/* Botão Recolher/Expandir Sidebar para Desktop/Notebook (>= 1024px) */}
        <button
          type="button"
          aria-label={
            isSidebarCollapsed
              ? 'Expandir barra lateral'
              : 'Recolher barra lateral'
          }
          title={
            isSidebarCollapsed
              ? 'Expandir barra lateral'
              : 'Recolher barra lateral para ampliar área útil'
          }
          onClick={toggleSidebarCollapsed}
          className="hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-surface-secondary hover:text-ink lg:inline-flex"
        >
          <PanelLeft className="h-4 w-4" />
        </button>

        <Breadcrumbs className="min-w-0 flex-1" />
      </div>

      {/* Lado Direito: Ações Contextuais conforme a Rota Ativa e Permissões RBAC */}
      <div className="flex shrink-0 items-center gap-2">
        {isEditingRoute ? (
          <>
            <Link
              to={`/documents/${docId}`}
              className="inline-flex h-7 items-center justify-center rounded-[5px] px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-secondary hover:text-ink"
            >
              Cancelar
            </Link>
            <button
              type="button"
              className="inline-flex h-7 items-center justify-center rounded-[5px] border border-border-strong bg-white px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-secondary"
            >
              Salvar Rascunho
            </button>
            <button
              type="button"
              className="inline-flex h-7 items-center justify-center rounded-[5px] bg-brand px-3 text-xs font-semibold text-white transition-colors hover:bg-brand-hover"
            >
              Publicar Versão
            </button>
          </>
        ) : isReaderRoute ? (
          <>
            <button
              type="button"
              className="inline-flex h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-secondary hover:text-ink"
            >
              <History className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Histórico</span>
              <strong className="font-semibold text-ink">(v2)</strong>
            </button>
            <button
              type="button"
              className="inline-flex h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-secondary hover:text-ink"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Comentários</span>
              <strong className="font-semibold text-ink">(0)</strong>
            </button>
            <button
              type="button"
              className="inline-flex h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-secondary hover:text-ink"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Exportar PDF</span>
            </button>
            {canCreateDocument ? (
              <Link
                to={`/documents/${docId}/edit`}
                className="inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-border-strong bg-white px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-secondary"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Editar Documento</span>
              </Link>
            ) : null}
          </>
        ) : (
          <>
            {/* Alternador de Visão do Catálogo: Apenas Slite (padrão) e Linear (modo Outline removido conforme decisão aprovada) */}
            <div
              role="group"
              aria-label="Alternar visualização do catálogo"
              className="flex items-center gap-0.5 rounded-[5px] border border-border-default bg-surface-secondary p-0.5"
            >
              <button
                type="button"
                onClick={() => setCatalogLayout('slite')}
                aria-pressed={catalogLayout === 'slite'}
                className={cn(
                  'rounded-[4px] px-2.5 py-0.5 text-xs transition-all',
                  catalogLayout === 'slite'
                    ? 'bg-white font-semibold text-ink shadow-xs'
                    : 'font-medium text-ink-secondary hover:text-ink'
                )}
              >
                Slite
              </button>
              <button
                type="button"
                onClick={() => setCatalogLayout('linear')}
                aria-pressed={catalogLayout === 'linear'}
                className={cn(
                  'rounded-[4px] px-2.5 py-0.5 text-xs transition-all',
                  catalogLayout === 'linear'
                    ? 'bg-white font-semibold text-ink shadow-xs'
                    : 'font-medium text-ink-secondary hover:text-ink'
                )}
              >
                Linear
              </button>
            </div>

            {canCreateDocument ? (
              <>
                <button
                  type="button"
                  className="hidden h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-secondary hover:text-ink sm:inline-flex"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  <span>Importar DOCX</span>
                </button>

                <Link
                  to="/documents/POP-ERP-001/edit"
                  className="inline-flex h-7 items-center gap-1.5 rounded-[5px] bg-brand px-2.5 text-xs font-semibold text-white transition-colors hover:bg-brand-hover"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Novo Manual</span>
                </Link>
              </>
            ) : null}
          </>
        )}
      </div>
    </header>
  );
}
