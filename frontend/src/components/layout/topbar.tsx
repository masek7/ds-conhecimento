import * as React from 'react';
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
  Loader2,
  Sun,
  Moon,
} from 'lucide-react';
import { Breadcrumbs } from './breadcrumbs';
import { useShell } from '@/features/shell/context/shell-context';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { exportDocumentPdfApi } from '@/features/documents/api/documents-api';
import { useTheme } from '@/features/theme/context/theme-context';
import { useToast } from '@/components/ui/toast';
import { getApiErrorMessage } from '@/lib/api-client';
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
    openNewDoc,
    openImportDocx,
    openVersionsDrawer,
    openCommentsDrawer,
    activeDocument,
    historicalSnapshotVersion,
    triggerEditorSaveDraft,
    triggerEditorPublish,
  } = useShell();

  const { canCreateDocument } = usePermissions();
  const { isDark, toggleTheme } = useTheme();
  const toast = useToast();
  const [isExportingPdf, setIsExportingPdf] = React.useState(false);

  const isDocumentRoute = location.pathname.startsWith('/documents/');
  const isEditingRoute = isDocumentRoute && location.pathname.endsWith('/edit');
  const isReaderRoute = isDocumentRoute && !isEditingRoute;
  const isCatalogRoute =
    location.pathname === '/' || location.pathname.startsWith('/departments/');

  const currentDeptSlug = activeDocument?.department.slug ?? params.deptSlug;
  const currentDocSlug = activeDocument?.slug ?? params.docSlug ?? params.docId ?? 'POP-ERP-001';
  const readerPath = currentDeptSlug
    ? `/documents/${currentDeptSlug}/${currentDocSlug}`
    : `/documents/${currentDocSlug}`;
  const searchParams = new URLSearchParams(location.search);
  const activeDraftId = searchParams.get('draftId');
  const editQuery = activeDraftId
    ? `?draftId=${encodeURIComponent(activeDraftId)}`
    : historicalSnapshotVersion !== null
      ? `?version=${historicalSnapshotVersion}`
      : '';
  const editorPath = `${readerPath}/edit${editQuery}`;

  const versionNumber = activeDocument?.current_version?.version_number ?? 1;
  const commentsCount = activeDocument?.comments?.length ?? 0;

  const handleExportPdf = async () => {
    if (!activeDocument) return;
    setIsExportingPdf(true);
    try {
      const blob = await exportDocumentPdfApi(
        activeDocument.department.slug,
        activeDocument.slug
      );
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = window.document.createElement('a');
      a.href = downloadUrl;
      const ver = activeDocument.current_version?.version_number ?? 1;
      a.download = `${activeDocument.slug}-v${ver}.pdf`;
      window.document.body.appendChild(a);
      a.click();
      window.document.body.removeChild(a);
      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      console.error(err);
      toast.error(
        'Falha ao exportar PDF oficial',
        getApiErrorMessage(err, 'Não foi possível gerar o PDF deste documento.')
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  const canPublishActiveDoc = !activeDocument || activeDocument.can_publish;

  return (
    <header className="flex h-[52px] shrink-0 items-center justify-between gap-3 border-b border-border-default bg-surface px-4 lg:px-6">
      {/* Lado Esquerdo: Alternadores de Sidebar (Mobile + Notebook/Desktop) e Breadcrumbs */}
      <div className="flex min-w-0 flex-1 items-center gap-2.5 overflow-hidden">
        {/* Botão Hamburger para Mobile / Tablet (< 1024px) */}
        <button
          type="button"
          aria-label="Abrir menu lateral"
          onClick={toggleMobileDrawer}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border-default bg-surface text-ink-secondary transition-colors hover:bg-surface-secondary hover:text-ink lg:hidden"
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

      {/* Lado Direito: Ações Contextuais Conforme a Rota Ativa e Permissões RBAC */}
      <div className="flex shrink-0 items-center gap-2">
        {isEditingRoute ? (
          <>
            <Link
              to={readerPath}
              className="inline-flex h-7 items-center justify-center rounded-[5px] px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-secondary hover:text-ink"
            >
              Cancelar
            </Link>
            <button
              type="button"
              onClick={triggerEditorSaveDraft}
              className="inline-flex h-7 items-center justify-center rounded-[5px] border border-border-strong bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-secondary"
            >
              Salvar Rascunho
            </button>
            {canPublishActiveDoc ? (
              <button
                type="button"
                onClick={triggerEditorPublish}
                className="inline-flex h-7 items-center justify-center rounded-[5px] bg-brand px-3 text-xs font-semibold text-brand-fg transition-colors hover:bg-brand-hover"
              >
                Publicar Versão
              </button>
            ) : null}
          </>
        ) : isReaderRoute ? (
          <>
            <button
              type="button"
              onClick={openVersionsDrawer}
              title="Abrir histórico de versões"
              className="inline-flex h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-secondary hover:text-ink"
            >
              <History className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Histórico</span>
              <strong className="font-semibold text-ink">(v{versionNumber})</strong>
            </button>
            <button
              type="button"
              onClick={openCommentsDrawer}
              title="Abrir comentários do documento"
              className="inline-flex h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-secondary hover:text-ink"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Comentários</span>
              <strong className="font-semibold text-ink">({commentsCount})</strong>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              title="Baixar documento oficial em PDF"
              className="inline-flex h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-secondary hover:text-ink"
            >
              {isExportingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">
                {isExportingPdf ? 'Gerando...' : 'Exportar PDF'}
              </span>
            </button>
            {(activeDocument ? activeDocument.can_edit : canCreateDocument) ? (
              <Link
                to={editorPath}
                title="Editar este procedimento no editor normativo"
                className="inline-flex h-7 items-center gap-1.5 rounded-[5px] border border-border-strong bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-secondary"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Editar Documento</span>
              </Link>
            ) : null}
          </>
        ) : (
          <>
            {/* Alternador de Visão do Catálogo: estritamente nas rotas de catálogo */}
            {isCatalogRoute ? (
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
                      ? 'bg-surface font-semibold text-ink shadow-xs'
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
                      ? 'bg-surface font-semibold text-ink shadow-xs'
                      : 'font-medium text-ink-secondary hover:text-ink'
                  )}
                >
                  Linear
                </button>
              </div>
            ) : null}

            {canCreateDocument ? (
              <>
                <button
                  type="button"
                  onClick={openImportDocx}
                  title="Importar manual existente em Word (.docx)"
                  className="hidden h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-surface-secondary hover:text-ink sm:inline-flex"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  <span>Importar DOCX</span>
                </button>

                <button
                  type="button"
                  onClick={openNewDoc}
                  title="Criar novo procedimento normativo"
                  className="inline-flex h-7 items-center gap-1.5 rounded-[5px] bg-brand px-2.5 text-xs font-semibold text-brand-fg transition-colors hover:bg-brand-hover"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Novo Manual</span>
                </button>
              </>
            ) : null}
          </>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={isDark ? 'Ativar modo claro' : 'Ativar modo escuro'}
          title={isDark ? 'Alternar para modo claro' : 'Alternar para modo escuro'}
          data-testid="theme-toggle-button"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] border border-border-default bg-surface text-ink-secondary transition-colors hover:bg-surface-secondary hover:text-ink"
        >
          {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>
      </div>
    </header>
  );
}
