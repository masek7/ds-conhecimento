import * as React from 'react';
import { Link, useParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import {
  BookOpen,
  Building2,
  FolderKanban,
  FileText,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Search,
  X,
  Trash2,
  CheckSquare,
  Square,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  LoadingState,
  ErrorState,
  EmptyState,
} from '@/components/layout/state-views';
import { useToast } from '@/components/ui/toast';
import { getApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/features/auth/context/auth-context';
import { useShell } from '@/features/shell/context/shell-context';
import { useSystemHealthQuery } from '@/features/shell/api/health-api';
import { useNavigationTreeQuery } from '@/features/navigation/api/navigation-api';
import {
  useDocumentsQuery,
  batchDeleteDocumentsApi,
} from '@/features/documents/api/documents-api';
import { DeleteDocumentsDialog } from '@/features/documents/components/delete-documents-dialog';
import { getDocumentStatusMeta } from '@/features/documents/utils/document-status';
import { cn } from '@/lib/utils';

export type PreviewStateMode = 'normal' | 'loading' | 'error' | 'empty';

export interface CatalogPageProps {
  enableStatePreviewControls?: boolean;
  initialPreviewState?: PreviewStateMode;
}

const CATALOG_STATUS_FILTERS = [
  { id: 'all', label: 'Todos' },
  { id: 'published', label: 'Publicados' },
  { id: 'draft', label: 'Rascunhos' },
  { id: 'archived', label: 'Arquivados' },
] as const;

export function CatalogPage({
  enableStatePreviewControls = import.meta.env.MODE === 'test' ||
    import.meta.env.VITE_SHOW_SHELL_PREVIEW_CONTROLS === 'true',
  initialPreviewState = 'normal',
}: CatalogPageProps = {}) {
  const { deptSlug, catSlug } = useParams();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();
  const { catalogLayout } = useShell();

  const [previewState, setPreviewState] =
    React.useState<PreviewStateMode>(initialPreviewState);
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [debouncedSearch, setDebouncedSearch] = React.useState('');
  const [isSelectionMode, setIsSelectionMode] = React.useState(false);
  const [selectedDocIds, setSelectedDocIds] = React.useState<Set<string>>(() => new Set());
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false);
  const [isDeletingDocs, setIsDeletingDocs] = React.useState(false);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const { data: navTree, isLoading: isNavLoading } = useNavigationTreeQuery();

  const {
    data: documents,
    isLoading: isDocsLoading,
    isError: isDocsError,
    refetch: refetchDocs,
  } = useDocumentsQuery({
    dept: deptSlug,
    cat: catSlug,
    status: statusFilter,
    search: debouncedSearch,
    userId: user?.id,
  });

  const {
    data: healthData,
    isLoading: isHealthLoading,
    isError: isHealthError,
    refetch: refetchHealth,
  } = useSystemHealthQuery();

  const effectiveDocs = React.useMemo(
    () => (Array.isArray(documents) ? documents : []),
    [documents]
  );

  const deletableDocs = React.useMemo(
    () => effectiveDocs.filter((d) => d.can_delete ?? d.can_publish),
    [effectiveDocs]
  );
  const canDeleteAny = deletableDocs.length > 0;
  const selectedDocs = React.useMemo(
    () => deletableDocs.filter((d) => selectedDocIds.has(d.id)),
    [deletableDocs, selectedDocIds]
  );

  React.useEffect(() => {
    setIsSelectionMode(false);
    setSelectedDocIds(new Set());
  }, [deptSlug, catSlug]);

  const toggleDocSelection = (docId: string) => {
    setSelectedDocIds((prev) => {
      const next = new Set(prev);
      if (next.has(docId)) {
        next.delete(docId);
      } else {
        next.add(docId);
      }
      return next;
    });
  };

  const handleToggleSelectAll = () => {
    if (selectedDocs.length === deletableDocs.length) {
      setSelectedDocIds(new Set());
    } else {
      setSelectedDocIds(new Set(deletableDocs.map((d) => d.id)));
    }
  };

  const handleExitSelectionMode = () => {
    setIsSelectionMode(false);
    setSelectedDocIds(new Set());
  };

  const handleConfirmDelete = async () => {
    if (selectedDocs.length === 0) return;
    setIsDeletingDocs(true);
    try {
      const res = await batchDeleteDocumentsApi(selectedDocs.map((d) => d.id));
      toast.success('Manuais excluídos', res.message);
      setIsDeleteDialogOpen(false);
      handleExitSelectionMode();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['documents'] }),
        queryClient.invalidateQueries({ queryKey: ['navigation'] }),
        queryClient.invalidateQueries({ queryKey: ['document'] }),
      ]);
    } catch (err) {
      toast.error(
        'Não foi possível excluir',
        getApiErrorMessage(err, 'Verifique se algum manual está aberto por outro usuário.')
      );
    } finally {
      setIsDeletingDocs(false);
    }
  };

  const pageTitle = React.useMemo(() => {
    if (!deptSlug && !catSlug) {
      return 'Acervo Corporativo de Manuais & POPs';
    }

    const tree = Array.isArray(navTree) ? navTree : [];
    const matchedDept = deptSlug ? tree.find((d) => d.slug === deptSlug) : undefined;

    if (catSlug) {
      const matchedCat = matchedDept?.categories?.find((c) => c.slug === catSlug);
      if (matchedCat) return `Sistema: ${matchedCat.name}`;
      if (isNavLoading) return 'Carregando sistema...';
      return 'Sistema não encontrado';
    }

    if (matchedDept) return `Departamento: ${matchedDept.name}`;
    if (isNavLoading) return 'Carregando departamento...';
    return 'Departamento não encontrado';
  }, [deptSlug, catSlug, navTree, isNavLoading]);

  const hasActiveFilters = statusFilter !== 'all' || searchQuery.trim().length > 0;

  const handleClearFilters = () => {
    setStatusFilter('all');
    setSearchQuery('');
    setDebouncedSearch('');
    setPreviewState('normal');
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8 xl:px-10">
      {/* Cabeçalho Institucional do Acervo */}
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-border-default pb-5 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Base Oficial de Conhecimento</span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink">
            {pageTitle}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Documentação normativa, procedimentos operacionais padrão e políticas auditáveis Di-Santinni.
          </p>
        </div>

        {/* Seletor de Inspeção de Estados (Isolado em testes) */}
        {enableStatePreviewControls ? (
          <div
            data-testid="shell-state-preview-controls"
            className="flex flex-wrap items-center gap-1 rounded-lg border border-border-default bg-surface-secondary p-1 text-xs"
          >
            <span className="px-2 font-semibold text-ink-secondary">Estados:</span>
            {(['normal', 'loading', 'error', 'empty'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPreviewState(mode)}
                className={cn(
                  'rounded px-2 py-0.5 font-medium transition-colors',
                  previewState === mode
                    ? 'bg-surface font-semibold text-ink shadow-2xs'
                    : 'text-ink-secondary hover:text-ink'
                )}
              >
                {mode === 'normal'
                  ? 'Normal'
                  : mode === 'loading'
                    ? 'Carregando'
                    : mode === 'error'
                      ? 'Erro'
                      : 'Vazio'}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Renderização Condicional de Estados de Demonstração */}
      {previewState === 'loading' ? (
        <LoadingState
          title="Carregando catálogo corporativo..."
          description="Sincronizando índice de procedimentos e permissões com o servidor FastAPI."
        />
      ) : previewState === 'error' ? (
        <ErrorState
          statusCode={503}
          title="Falha ao carregar catálogo corporativo"
          message="O serviço de catálogo está temporariamente inacessível. Tentando restabelecer conexão."
          onRetry={() => setPreviewState('normal')}
        />
      ) : previewState === 'empty' ? (
        <EmptyState
          title="Nenhum procedimento encontrado"
          description="Não existem procedimentos registrados correspondentes aos critérios de filtro selecionados."
          action={
            <Button variant="outline" size="sm" onClick={handleClearFilters}>
              Limpar filtros
            </Button>
          }
        />
      ) : (
        <>
          {/* Barra de Filtros e Busca Rápida no Catálogo */}
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por status editorial">
              {CATALOG_STATUS_FILTERS.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  aria-pressed={statusFilter === st.id}
                  onClick={() => setStatusFilter(st.id)}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                    statusFilter === st.id
                      ? 'bg-brand text-brand-fg shadow-xs'
                      : 'border border-border-default bg-surface text-ink-secondary hover:bg-surface-secondary hover:text-ink'
                  )}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex w-full items-center gap-2 sm:w-auto">
              <div className="relative flex-1 sm:w-72 lg:w-80">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
                <Input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrar nesta lista..."
                  aria-label="Filtrar documentos nesta lista"
                  className="h-8 pr-7 pl-8 text-xs"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    aria-label="Limpar busca do catálogo"
                    onClick={() => {
                      setSearchQuery('');
                      setDebouncedSearch('');
                    }}
                    className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-ink-muted hover:text-ink"
                  >
                    <X className="h-3 w-3" />
                  </button>
                ) : null}
              </div>

              {canDeleteAny ? (
                <button
                  type="button"
                  aria-label="Selecionar manuais para excluir"
                  title={isSelectionMode ? 'Cancelar seleção de exclusão' : 'Excluir manuais'}
                  aria-pressed={isSelectionMode}
                  onClick={() =>
                    isSelectionMode ? handleExitSelectionMode() : setIsSelectionMode(true)
                  }
                  className={cn(
                    'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors',
                    isSelectionMode
                      ? 'border-rose-400 bg-rose-100 text-rose-600 dark:border-rose-500/60 dark:bg-rose-500/20 dark:text-rose-300'
                      : 'border-rose-200 bg-rose-50/70 text-rose-500 hover:bg-rose-100 hover:text-rose-600 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-400 dark:hover:bg-rose-500/20'
                  )}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              ) : null}
            </div>
          </div>

          {isSelectionMode ? (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/60 px-4 py-2.5 text-xs dark:border-rose-500/30 dark:bg-rose-500/10">
              <div className="flex items-center gap-3">
                <span className="font-semibold text-ink">
                  {selectedDocs.length} manual(is) selecionado(s)
                </span>
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="font-semibold text-rose-600 hover:underline dark:text-rose-400"
                >
                  {selectedDocs.length === deletableDocs.length
                    ? 'Desmarcar todos'
                    : 'Selecionar todos'}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExitSelectionMode}
                  className="h-7 text-xs"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  disabled={selectedDocs.length === 0}
                  onClick={() => setIsDeleteDialogOpen(true)}
                  className="h-7 gap-1.5 text-xs"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Excluir selecionados ({selectedDocs.length})</span>
                </Button>
              </div>
            </div>
          ) : null}

          {/* Conteúdo Principal do Acervo */}
          {isDocsLoading ? (
            <LoadingState title="Carregando manuais e procedimentos oficiais..." />
          ) : isDocsError ? (
            <ErrorState
              title="Falha ao carregar o acervo"
              message="Não foi possível sincronizar os documentos com o servidor FastAPI. Verifique sua conexão e tente novamente."
              onRetry={() => void refetchDocs()}
            />
          ) : effectiveDocs.length === 0 ? (
            <EmptyState
              title="Nenhum procedimento encontrado"
              description={
                hasActiveFilters
                  ? 'Nenhum procedimento corresponde aos filtros aplicados.'
                  : 'Não existem procedimentos disponíveis para o seu perfil neste escopo.'
              }
              action={
                hasActiveFilters ? (
                  <Button variant="outline" size="sm" onClick={handleClearFilters}>
                    Limpar filtros
                  </Button>
                ) : undefined
              }
            />
          ) : catalogLayout === 'linear' ? (
            /* Visão Linear (Tabela Compacta com Metadados) */
            <div
              data-testid="catalog-layout-linear"
              className="overflow-hidden rounded-xl border border-border-default bg-surface shadow-xs"
            >
              <div className="grid grid-cols-12 border-b border-border-default bg-surface-secondary px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                <div className="col-span-6 sm:col-span-6">Procedimento / Manual</div>
                <div className="hidden sm:col-span-3 sm:block">Departamento / Categoria</div>
                <div className="hidden text-center sm:col-span-1 sm:block">Versão</div>
                <div className="col-span-6 text-right sm:col-span-2">Status</div>
              </div>
              <ul className="divide-y divide-border-subtle">
                {effectiveDocs.map((doc) => {
                  const baseRoute = `/documents/${doc.department_slug}/${doc.slug}`;
                  const docRoute =
                    statusFilter === 'draft' && doc.latest_draft_id
                      ? `${baseRoute}?draftId=${encodeURIComponent(doc.latest_draft_id)}`
                      : baseRoute;
                  const ver = doc.published_version_number
                    ? `v${doc.published_version_number}`
                    : `v${doc.latest_version_number}`;
                  const statusMeta = getDocumentStatusMeta(doc.status);
                  const canDeleteDoc = Boolean(doc.can_delete ?? doc.can_publish);
                  const isSelected = selectedDocIds.has(doc.id);

                  const rowContent = (
                    <>
                      <div className="col-span-6 flex min-w-0 items-center gap-2.5 sm:col-span-6">
                        {isSelectionMode ? (
                          isSelected ? (
                            <CheckSquare className="h-4 w-4 shrink-0 text-rose-500" />
                          ) : (
                            <Square className="h-4 w-4 shrink-0 text-ink-muted" />
                          )
                        ) : (
                          <FileText className="h-4 w-4 shrink-0 text-ink-secondary" />
                        )}
                        <div className="flex min-w-0 flex-col text-left">
                          <span className="truncate font-semibold text-ink">{doc.title}</span>
                          <span className="truncate font-mono text-[11px] text-ink-muted">
                            {doc.slug}
                          </span>
                        </div>
                      </div>
                      <div className="hidden truncate text-left text-xs text-ink-secondary sm:col-span-3 sm:block">
                        <span>{doc.department_name}</span>
                        {doc.category_name ? (
                          <span className="text-ink-muted"> • {doc.category_name}</span>
                        ) : null}
                      </div>
                      <div className="hidden text-center sm:col-span-1 sm:block">
                        <span className="rounded bg-surface-tertiary px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary">
                          {ver}
                        </span>
                      </div>
                      <div className="col-span-6 flex items-center justify-end gap-1.5 sm:col-span-2">
                        {doc.has_draft && doc.status !== 'draft' ? (
                          <Badge
                            variant={doc.latest_draft_is_stale ? 'review' : 'draft'}
                            className="shrink-0"
                          >
                            {doc.latest_draft_is_stale ? 'Rascunho antigo' : 'Rascunho'}
                          </Badge>
                        ) : null}
                        <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
                      </div>
                    </>
                  );

                  return (
                    <li key={doc.id}>
                      {isSelectionMode ? (
                        <button
                          type="button"
                          disabled={!canDeleteDoc}
                          onClick={() => toggleDocSelection(doc.id)}
                          aria-pressed={isSelected}
                          aria-label={`Selecionar manual ${doc.title}`}
                          className={`grid w-full grid-cols-12 items-center gap-2 px-4 py-3 text-sm transition-colors ${
                            !canDeleteDoc
                              ? 'cursor-not-allowed opacity-50'
                              : isSelected
                                ? 'bg-rose-500/10 hover:bg-rose-500/15'
                                : 'hover:bg-surface-secondary/70'
                          }`}
                        >
                          {rowContent}
                        </button>
                      ) : (
                        <Link
                          to={docRoute}
                          className="grid grid-cols-12 items-center gap-2 px-4 py-3 text-sm transition-colors hover:bg-surface-secondary/70"
                        >
                          {rowContent}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            /* Visão Slite (Cards Institucionais por Sistema) */
            <div
              data-testid="catalog-layout-slite"
              className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
            >
              {effectiveDocs.map((doc) => {
                const baseRoute = `/documents/${doc.department_slug}/${doc.slug}`;
                const docRoute =
                  statusFilter === 'draft' && doc.latest_draft_id
                    ? `${baseRoute}?draftId=${encodeURIComponent(doc.latest_draft_id)}`
                    : baseRoute;
                const ver = doc.published_version_number
                  ? `v${doc.published_version_number}`
                  : `v${doc.latest_version_number}`;
                const statusMeta = getDocumentStatusMeta(doc.status);
                const canDeleteDoc = Boolean(doc.can_delete ?? doc.can_publish);
                const isSelected = selectedDocIds.has(doc.id);

                const cardContent = (
                  <>
                    <div className="min-w-0 text-left">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-medium text-ink-secondary">
                          {isSelectionMode ? (
                            isSelected ? (
                              <CheckSquare className="h-4 w-4 shrink-0 text-rose-500" />
                            ) : (
                              <Square className="h-4 w-4 shrink-0 text-ink-muted" />
                            )
                          ) : (
                            <FolderKanban className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                          )}
                          <span className="truncate">{doc.category_name || doc.department_name}</span>
                        </span>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {doc.has_draft && doc.status !== 'draft' ? (
                            <Badge
                              variant={doc.latest_draft_is_stale ? 'review' : 'draft'}
                              className="shrink-0"
                            >
                              {doc.latest_draft_is_stale ? 'Rascunho antigo' : 'Rascunho'}
                            </Badge>
                          ) : null}
                          <Badge variant={statusMeta.badgeVariant} className="shrink-0">
                            {statusMeta.label}
                          </Badge>
                        </div>
                      </div>
                      <h2 className="mt-2.5 text-base font-bold text-ink transition-colors group-hover:text-brand">
                        {doc.title}
                      </h2>
                      {doc.description ? (
                        <p className="mt-1 line-clamp-2 text-xs text-ink-secondary">
                          {doc.description}
                        </p>
                      ) : null}
                    </div>

                    <div className="mt-4 flex min-w-0 items-center justify-between gap-2 border-t border-border-subtle pt-3 text-xs text-ink-secondary">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                        <span className="truncate">{doc.department_name}</span>
                      </span>
                      <div className="flex min-w-0 shrink items-center gap-2">
                        <span className="max-w-[160px] truncate font-mono text-[11px] text-ink-muted">
                          {doc.slug}
                        </span>
                        <span className="shrink-0 font-mono font-semibold text-ink">{ver}</span>
                      </div>
                    </div>
                  </>
                );

                if (isSelectionMode) {
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      disabled={!canDeleteDoc}
                      onClick={() => toggleDocSelection(doc.id)}
                      aria-pressed={isSelected}
                      aria-label={`Selecionar manual ${doc.title}`}
                      className={`group flex min-w-0 flex-col justify-between rounded-xl border p-5 shadow-xs transition-all ${
                        !canDeleteDoc
                          ? 'cursor-not-allowed border-border-default bg-surface opacity-50'
                          : isSelected
                            ? 'border-rose-500/60 bg-rose-500/10 ring-1 ring-rose-500/30'
                            : 'border-border-default bg-surface hover:border-rose-400/50 hover:shadow-md'
                      }`}
                    >
                      {cardContent}
                    </button>
                  );
                }

                return (
                  <Link
                    key={doc.id}
                    to={docRoute}
                    className="group flex min-w-0 flex-col justify-between rounded-xl border border-border-default bg-surface p-5 shadow-xs transition-all hover:border-border-focus hover:shadow-md"
                  >
                    {cardContent}
                  </Link>
                );
              })}
            </div>
          )}

          {/* Rodapé de Telemetria Real com o Backend FastAPI (/api/health) */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-default bg-surface-secondary/60 px-4 py-3 text-xs text-ink-secondary">
            <div className="flex items-center gap-2">
              {isHealthError ? (
                <AlertTriangle className="h-4 w-4 text-danger" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-success" />
              )}
              <span>
                <strong>Integração FastAPI (/api/health):</strong>{' '}
                {isHealthLoading
                  ? 'Verificando conectividade...'
                  : isHealthError
                    ? 'Indisponível no momento'
                    : `Serviço "${healthData?.service}" ativo • Banco de dados: ${healthData?.database}`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void refetchHealth()}
              className="inline-flex items-center gap-1.5 font-semibold text-ink hover:underline"
            >
              <RefreshCw className="h-3 w-3" />
              <span>Atualizar Status</span>
            </button>
          </div>
        </>
      )}

      <DeleteDocumentsDialog
        open={isDeleteDialogOpen}
        documents={selectedDocs}
        isDeleting={isDeletingDocs}
        onConfirm={handleConfirmDelete}
        onClose={() => setIsDeleteDialogOpen(false)}
      />
    </div>
  );
}
