import * as React from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Tag as TagIcon,
  AlertTriangle,
  ArrowLeft,
  ListOrdered,
  ChevronDown,
  MessageSquarePlus,
  FileEdit,
  Send,
  Pencil,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  LoadingState,
  ErrorState,
} from '@/components/layout/state-views';
import { useToast } from '@/components/ui/toast';
import { ApiError, getApiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/features/auth/context/auth-context';
import { useShell } from '@/features/shell/context/shell-context';
import {
  fetchDocumentDetailsApi,
  fetchDocumentLookupApi,
  fetchHistoricalVersionApi,
  fetchDocumentDraftApi,
  publishDocumentDraftApi,
  rebaseDocumentDraftApi,
  deleteDocumentDraftApi,
  registerDocumentPresenceApi,
  removeDocumentPresenceKeepalive,
  type DocumentDetails,
} from '@/features/documents/api/documents-api';
import { StaleDraftDialog } from '@/features/documents/components/stale-draft-dialog';
import { ChangeClassificationDialog } from '@/features/documents/components/change-classification-dialog';
import { renderMarkdownToHtml } from '@/features/editor/config/markdown-engine';
import {
  stripDuplicateDocumentHeader,
  extractCleanTitle,
} from '@/features/documents/utils/document-content-cleanup';
import { sanitizeDocumentHtml } from '@/features/documents/utils/sanitize-html';
import { getDocumentStatusMeta } from '@/features/documents/utils/document-status';

export function DocumentReaderPage() {
  const params = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();
  const draftId = searchParams.get('draftId');
  const [isStaleDialogOpen, setIsStaleDialogOpen] = React.useState(false);
  const [isDraftActionPending, setIsDraftActionPending] = React.useState(false);
  const [isClassificationDialogOpen, setIsClassificationDialogOpen] = React.useState(false);
  const {
    setActiveDocument,
    historicalSnapshotVersion,
    setHistoricalSnapshotVersion,
    setCustomBreadcrumbs,
    setPendingCommentAnchor,
    openCommentsDrawer,
  } = useShell();
  const [selectionPopover, setSelectionPopover] = React.useState<{
    quote: string;
    top: number;
    left: number;
  } | null>(null);
  const selectionPopoverRef = React.useRef<HTMLButtonElement | null>(null);

  // Suporte a rota composta (/documents/:deptSlug/:docSlug) ou simples (/documents/:docId)
  const deptSlug = params.deptSlug;
  const docSlug = params.docSlug ?? params.docId;

  // Consulta detalhes do documento (isolada por usuário autenticado e com AbortSignal)
  const {
    data: document,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['document', user?.id ?? 'anonymous', deptSlug ?? 'lookup', docSlug],
    queryFn: async ({ signal }): Promise<DocumentDetails> => {
      if (!docSlug) throw new Error('Identificador de documento ausente.');
      if (deptSlug) {
        return fetchDocumentDetailsApi(deptSlug, docSlug, signal);
      }
      return fetchDocumentLookupApi(docSlug, signal);
    },
    enabled: Boolean(docSlug),
    staleTime: 1000 * 30,
  });

  // Consulta snapshot histórico se solicitado
  const {
    data: historicalSnapshot,
    isLoading: isHistoricalLoading,
    isError: isHistoricalError,
    refetch: refetchHistorical,
  } = useQuery({
    queryKey: ['document', user?.id ?? 'anonymous', document?.id, 'version', historicalSnapshotVersion],
    queryFn: ({ signal }) => {
      if (!document?.id || historicalSnapshotVersion === null) {
        throw new Error('Versão histórica não selecionada.');
      }
      return fetchHistoricalVersionApi(document.id, historicalSnapshotVersion, signal);
    },
    enabled: Boolean(document?.id && historicalSnapshotVersion !== null),
  });

  // Consulta rascunho específico se ?draftId=... estiver presente na URL
  const {
    data: draftDetails,
    isLoading: isDraftLoading,
    isError: isDraftError,
    refetch: refetchDraft,
  } = useQuery({
    queryKey: ['document', user?.id ?? 'anonymous', document?.id, 'draft', draftId],
    queryFn: ({ signal }) => {
      if (!document?.id || !draftId) {
        throw new Error('Rascunho não especificado.');
      }
      return fetchDocumentDraftApi(document.id, draftId, signal);
    },
    enabled: Boolean(document?.id && draftId),
  });

  // Sincroniza documento ativo no ShellContext e atualiza Breadcrumbs com nomes legíveis
  React.useEffect(() => {
    if (document) {
      setActiveDocument(document);

      // Prioriza nome legível do documento, removendo códigos operacionais e prefixos técnicos
      const readableLabel = extractCleanTitle(document.title, document.slug);

      setCustomBreadcrumbs([
        { label: 'Acervo Corporativo', href: '/' },
        { label: document.department.name, href: `/departments/${document.department.slug}` },
        ...(document.category?.id && document.category.slug
          ? [
              {
                label: document.category.name,
                href: `/departments/${document.department.slug}/categories/${document.category.slug}`,
              },
            ]
          : []),
        { label: readableLabel },
      ]);
    }
    return () => {
      setActiveDocument(null);
      setCustomBreadcrumbs(null);
      setHistoricalSnapshotVersion(null);
      setPendingCommentAnchor(null);
      setSelectionPopover(null);
    };
  }, [
    document,
    setActiveDocument,
    setCustomBreadcrumbs,
    setHistoricalSnapshotVersion,
    setPendingCommentAnchor,
  ]);

  // Limpa modo de visualização histórica quando um rascunho específico é aberto
  React.useEffect(() => {
    if (draftId) {
      setHistoricalSnapshotVersion(null);
    }
  }, [draftId, setHistoricalSnapshotVersion]);

  // Dispensa o popover flutuante de comentário ao rolar ou clicar fora
  React.useEffect(() => {
    if (!selectionPopover) return;
    const scrollContainer = window.document.getElementById('main-content-scroll');
    const handleDismiss = () => setSelectionPopover(null);
    const handleMouseDown = (event: MouseEvent) => {
      if (
        selectionPopoverRef.current &&
        selectionPopoverRef.current.contains(event.target as Node)
      ) {
        return;
      }
      setSelectionPopover(null);
    };

    scrollContainer?.addEventListener('scroll', handleDismiss, { passive: true });
    window.addEventListener('scroll', handleDismiss, { passive: true });
    window.document.addEventListener('mousedown', handleMouseDown);
    return () => {
      scrollContainer?.removeEventListener('scroll', handleDismiss);
      window.removeEventListener('scroll', handleDismiss);
      window.document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [selectionPopover]);

  // Presença ativa de leitura: impede exclusão enquanto o manual estiver aberto
  React.useEffect(() => {
    if (!document?.id) return;
    const docId = document.id;
    void registerDocumentPresenceApi(docId).catch(() => {});

    const interval = window.setInterval(() => {
      void registerDocumentPresenceApi(docId).catch(() => {});
    }, 25_000);

    const handlePageHide = () => {
      removeDocumentPresenceKeepalive(docId);
    };
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', handlePageHide);
      removeDocumentPresenceKeepalive(docId);
    };
  }, [document?.id]);

  // Conteúdo Markdown atual, histórico ou de rascunho
  const rawMarkdown = React.useMemo(() => {
    if (draftId && draftDetails) {
      return draftDetails.content_markdown;
    }
    if (historicalSnapshotVersion !== null && historicalSnapshot) {
      return historicalSnapshot.content_markdown;
    }
    return document?.current_version?.content_markdown ?? '';
  }, [draftId, draftDetails, historicalSnapshotVersion, historicalSnapshot, document]);

  // Filtra duplicações entre o cabeçalho e o início do conteúdo, preservando títulos editoriais legítimos
  const displayMarkdown = React.useMemo(() => {
    if (!document) return rawMarkdown;
    return stripDuplicateDocumentHeader(rawMarkdown, {
      title: document.title,
      slug: document.slug,
      description: document.description,
    });
  }, [rawMarkdown, document]);

  // Renderização HTML sanitizada a partir do Markdown higienizado
  const contentHtml = React.useMemo(() => {
    return sanitizeDocumentHtml(renderMarkdownToHtml(displayMarkdown));
  }, [displayMarkdown]);

  // Extração de Títulos para o Sumário Lateral (ToC) com deduplicação de IDs
  const [headings, setHeadings] = React.useState<Array<{ id: string; text: string; level: number }>>([]);
  const articleRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    if (!articleRef.current) return;
    const hElements = articleRef.current.querySelectorAll('h2, h3');
    const items: Array<{ id: string; text: string; level: number }> = [];
    const seenIds = new Map<string, number>();

    hElements.forEach((h, idx) => {
      const rawText = h.textContent || '';
      const slugText = rawText
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      const baseId = slugText ? `secao-${slugText}` : `section-${idx}`;
      const count = (seenIds.get(baseId) ?? 0) + 1;
      seenIds.set(baseId, count);
      const id = count > 1 ? `${baseId}-${count}` : baseId;
      h.id = id;
      items.push({
        id,
        text: rawText || `Seção ${idx + 1}`,
        level: Number(h.tagName.replace('H', '')),
      });
    });

    setHeadings(items);
  }, [contentHtml]);

  // Navegação suave por âncoras dentro do documento
  const handleScrollToHeading = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    const targetElement = window.document.getElementById(id);
    if (targetElement) {
      targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.history.pushState(null, '', `#${id}`);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <LoadingState title="Carregando procedimento operacional e versão oficial..." />
      </div>
    );
  }

  if (isError || !document) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <ErrorState
          title="Documento não encontrado"
          message={`Não foi possível carregar o procedimento "${docSlug}". Verifique se o código está correto ou se você possui permissão de acesso.`}
          onRetry={() => void refetch()}
          showBackToCatalog
        />
      </div>
    );
  }

  const currentVersionNum = document.current_version?.version_number ?? 1;
  const hasHeadings = headings.length > 0;
  const statusMeta = getDocumentStatusMeta(document.status);
  const readerStatusLabel =
    document.status === 'published' ? 'Publicado Oficial' : statusMeta.label;
  const docEditBasePath = `/documents/${document.department.slug}/${document.slug}/edit`;

  const clearDraftQueryParam = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('draftId');
    setSearchParams(next, { replace: true });
  };

  const handlePublishDraftFromReader = async () => {
    if (!draftId || !draftDetails) return;
    if (draftDetails.is_stale) {
      setIsStaleDialogOpen(true);
      return;
    }
    setIsDraftActionPending(true);
    try {
      const res = await publishDocumentDraftApi(document.id, draftId);
      toast.success(res.message);
      await queryClient.invalidateQueries({ queryKey: ['document'] });
      await queryClient.invalidateQueries({ queryKey: ['documents'] });
      await queryClient.invalidateQueries({ queryKey: ['navigation'] });
      clearDraftQueryParam();
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setIsStaleDialogOpen(true);
        return;
      }
      toast.error(getApiErrorMessage(error, 'Falha ao publicar rascunho.'));
    } finally {
      setIsDraftActionPending(false);
    }
  };

  const handleRebaseDraftFromReader = async () => {
    if (!draftId) return;
    setIsDraftActionPending(true);
    try {
      await rebaseDocumentDraftApi(document.id, draftId, true);
      toast.success('Rascunho atualizado para a versão publicada mais recente.');
      setIsStaleDialogOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['document'] });
      navigate(`${docEditBasePath}?draftId=${encodeURIComponent(draftId)}`);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Falha ao atualizar o rascunho.'));
    } finally {
      setIsDraftActionPending(false);
    }
  };

  const handleDeleteDraftFromReader = async () => {
    if (!draftId) return;
    setIsDraftActionPending(true);
    try {
      await deleteDocumentDraftApi(document.id, draftId);
      toast.success('Rascunho excluído com sucesso.');
      setIsStaleDialogOpen(false);
      await queryClient.invalidateQueries({ queryKey: ['document'] });
      await queryClient.invalidateQueries({ queryKey: ['documents'] });
      clearDraftQueryParam();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Falha ao excluir o rascunho.'));
    } finally {
      setIsDraftActionPending(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 xl:px-10">
      {/* Banner de Visualização de Rascunho */}
      {draftId ? (
        <div
          role={isDraftError || draftDetails?.is_stale ? 'alert' : 'status'}
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-warning-bg p-4 text-xs text-warning shadow-xs dark:border-amber-500/40"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
            {isDraftLoading ? (
              <span>Carregando rascunho...</span>
            ) : isDraftError || !draftDetails ? (
              <span>Não foi possível carregar este rascunho.</span>
            ) : draftDetails.is_stale ? (
              <span>
                <strong>Rascunho Desatualizado (base v{draftDetails.base_version_number ?? '?'}):</strong>{' '}
                Há uma versão publicada mais recente (
                <strong>v{draftDetails.latest_published_version_number ?? currentVersionNum}</strong>
                ). Atualize o rascunho ou exclua-o antes de publicar.
              </span>
            ) : (
              <span>
                <strong>Visualizando Rascunho</strong> (baseado na{' '}
                <strong>v{draftDetails.base_version_number ?? 1}</strong> • por{' '}
                {draftDetails.author_name}).
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isDraftError ? (
              <Button type="button" variant="outline" size="sm" onClick={() => void refetchDraft()}>
                Tentar novamente
              </Button>
            ) : null}
            {draftDetails && document.can_edit ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => navigate(`${docEditBasePath}?draftId=${encodeURIComponent(draftId)}`)}
                className="gap-1.5"
              >
                <FileEdit className="h-3.5 w-3.5" />
                <span>Editar rascunho</span>
              </Button>
            ) : null}
            {draftDetails && document.can_publish ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isDraftActionPending}
                onClick={() => void handlePublishDraftFromReader()}
                className="gap-1.5"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Publicar rascunho</span>
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={clearDraftQueryParam}
              className="gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Versão oficial (v{currentVersionNum})</span>
            </Button>
          </div>
        </div>
      ) : null}
      {/* Banner de Snapshot Histórico */}
      {historicalSnapshotVersion !== null ? (
        <div
          role={isHistoricalError ? 'alert' : 'status'}
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-warning-bg p-4 text-xs text-warning shadow-xs dark:border-amber-500/40"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
            {isHistoricalLoading ? (
              <span>
                Carregando snapshot histórico da <strong>Versão v{historicalSnapshotVersion}</strong>...
              </span>
            ) : isHistoricalError ? (
              <span>
                Não foi possível carregar o snapshot da <strong>Versão v{historicalSnapshotVersion}</strong>.
              </span>
            ) : (
              <span>
                <strong>Modo de Visualização Histórica:</strong> Exibindo o snapshot da{' '}
                <strong>Versão v{historicalSnapshotVersion}</strong>
                {historicalSnapshot?.created_at ? ` gravada em ${historicalSnapshot.created_at}` : ''}
                {historicalSnapshot?.created_by ? ` por ${historicalSnapshot.created_by}` : ''}.
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isHistoricalError ? (
              <button
                type="button"
                onClick={() => void refetchHistorical()}
                className="inline-flex items-center gap-1.5 rounded-md border border-amber-400 bg-surface px-2.5 py-1 font-semibold text-warning shadow-2xs hover:bg-surface-secondary dark:border-amber-500/50"
              >
                Tentar novamente
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setHistoricalSnapshotVersion(null)}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-surface px-2.5 py-1 font-semibold text-warning shadow-2xs hover:bg-surface-secondary dark:border-amber-500/50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Retornar à Versão Atual (v{currentVersionNum})</span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Grid Condicional: se houver subseções, exibe coluna fluida + Sumário lateral; se não, centraliza perfeitamente */}
      <div
        className={
          hasHeadings
            ? 'grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_240px] xl:grid-cols-[minmax(0,1fr)_260px]'
            : 'mx-auto w-full max-w-4xl'
        }
      >
        {/* Coluna Principal: Artigo Documental Normativo */}
        <div className="min-w-0 w-full">
          <div className="rounded-2xl border border-border-default bg-surface p-6 shadow-xs sm:p-8">
            {/* 3.2 Cabeçalho do Documento — Hierarquia Rigorosa com Espaçamentos Refinados */}
            <header data-testid="document-header" className="border-b border-border-subtle pb-5">
              {/* 1 e 2: Status de Publicação + Versão e Data da Última Atualização */}
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                {/* 1. Status de publicação */}
                <Badge variant={statusMeta.badgeVariant}>{readerStatusLabel}</Badge>

                {/* 2. Versão e data da última atualização */}
                <div className="flex items-center gap-1.5 text-ink-muted">
                  <span className="font-mono font-medium text-ink-secondary">
                    v{currentVersionNum}
                  </span>
                  <span>•</span>
                  <span>
                    {document.current_version?.created_at
                      ? `Atualizado em ${document.current_version.created_at}`
                      : 'Atualização recente'}
                  </span>
                </div>
              </div>

              {/* 3. Título do documento */}
              <h1 className="mt-2.5 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                {document.title}
              </h1>

              {/* 4. Descrição ou resumo, quando disponível */}
              {document.description ? (
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  {document.description}
                </p>
              ) : null}

              {/* 5. Metadados: Apresentação compacta, responsiva e sem dados inventados */}
              <div className="mt-4 flex flex-wrap items-center gap-y-1.5 gap-x-5 border-t border-border-subtle pt-3.5 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="text-ink-muted">Departamento:</span>
                  <span className="font-medium text-ink">{document.department.name}</span>
                </div>

                {document.category?.name ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-ink-muted">Categoria:</span>
                    <span className="font-medium text-ink">{document.category.name}</span>
                  </div>
                ) : null}

                {document.owner ? (
                  <div className="flex items-center gap-1.5">
                    <span className="text-ink-muted">Responsável:</span>
                    <span className="font-medium text-ink">{document.owner}</span>
                  </div>
                ) : null}

                {document.can_edit ? (
                  <button
                    type="button"
                    onClick={() => setIsClassificationDialogOpen(true)}
                    aria-label="Alterar departamento e categoria"
                    title="Alterar departamento e categoria deste procedimento"
                    className="inline-flex items-center gap-1 rounded-md border border-border-default bg-surface-secondary/70 px-2 py-0.5 text-[11px] font-medium text-ink-secondary transition-colors hover:bg-surface-tertiary hover:text-ink"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Alterar setor/depto</span>
                  </button>
                ) : null}
              </div>

              {/* 6. Tags */}
              {document.tags && document.tags.length > 0 ? (
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <TagIcon className="h-3 w-3 text-ink-muted" />
                  {document.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center rounded-md bg-surface-secondary px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              ) : null}
            </header>

            {/* Sumário retrátil para telas compactas (< 1024px) quando houver subseções */}
            {hasHeadings ? (
              <details className="group mt-5 rounded-xl border border-border-default bg-surface-secondary/50 p-3 text-xs lg:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between font-semibold text-ink">
                  <span className="flex items-center gap-2">
                    <ListOrdered className="h-4 w-4 text-ink-secondary" />
                    <span>Neste Procedimento ({headings.length} seções)</span>
                  </span>
                  <ChevronDown className="h-4 w-4 text-ink-muted transition-transform group-open:rotate-180" />
                </summary>
                <nav className="mt-2.5 space-y-1.5 border-t border-border-subtle pt-2">
                  {headings.map((h) => (
                    <a
                      key={h.id}
                      href={`#${h.id}`}
                      onClick={(e) => handleScrollToHeading(e, h.id)}
                      className={`block rounded py-1 px-2 text-ink-secondary hover:bg-surface hover:text-ink ${
                        h.level === 3 ? 'pl-4 text-[11px]' : 'font-medium'
                      }`}
                    >
                      {h.text}
                    </a>
                  ))}
                </nav>
              </details>
            ) : null}

            {/* 3.3 Corpo do Documento — Sem altura artificial excessiva */}
            <article
              ref={articleRef}
              onMouseUp={() => {
                const selection = window.getSelection();
                const text = selection?.toString().trim() ?? '';
                if (!selection || text.length < 3 || !articleRef.current) {
                  setSelectionPopover(null);
                  return;
                }
                if (selection.rangeCount === 0) return;
                const range = selection.getRangeAt(0);
                if (!articleRef.current.contains(range.commonAncestorContainer)) {
                  setSelectionPopover(null);
                  return;
                }
                const rect = range.getBoundingClientRect();
                const maxLeft = Math.max(16, window.innerWidth - 170);
                setSelectionPopover({
                  quote: text.slice(0, 280),
                  top: Math.max(12, rect.top - 42),
                  left: Math.min(Math.max(16, rect.left + rect.width / 2 - 75), maxLeft),
                });
              }}
              className="ds-prose markdown-body mt-6"
              dangerouslySetInnerHTML={{ __html: contentHtml }}
            />

            {selectionPopover ? (
              <button
                ref={selectionPopoverRef}
                type="button"
                onClick={() => {
                  setPendingCommentAnchor({
                    quote: selectionPopover.quote,
                    version_number:
                      historicalSnapshotVersion ?? document.current_version?.version_number,
                  });
                  setSelectionPopover(null);
                  window.getSelection()?.removeAllRanges();
                  openCommentsDrawer();
                }}
                style={{ top: selectionPopover.top, left: selectionPopover.left }}
                className="fixed z-40 inline-flex items-center gap-1.5 rounded-lg border border-border-default bg-surface-elevated px-3 py-1.5 text-xs font-semibold text-ink shadow-lg transition-transform hover:scale-[1.02] hover:bg-surface-secondary"
              >
                <MessageSquarePlus className="h-3.5 w-3.5 text-brand" />
                <span>Comentar trecho</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* 3.4 Coluna Direita: Sumário Lateral Exclusivo (Apenas quando houver subseções) */}
        {hasHeadings ? (
          <aside aria-label="Sumário do documento" className="hidden min-w-0 lg:block">
            <div className="sticky top-20 rounded-2xl border border-border-default bg-surface p-4 shadow-xs">
              <div className="flex items-center gap-2 border-b border-border-subtle pb-3 text-xs font-bold uppercase tracking-wider text-ink">
                <ListOrdered className="h-4 w-4 text-ink-secondary" />
                <span>Neste Procedimento</span>
              </div>

              <nav className="mt-3 max-h-[calc(100vh-220px)] overflow-y-auto space-y-1 text-xs">
                {headings.map((h) => (
                  <a
                    key={h.id}
                    href={`#${h.id}`}
                    onClick={(e) => handleScrollToHeading(e, h.id)}
                    className={`block rounded-md py-1 px-2 text-ink-secondary transition-colors hover:bg-surface-secondary hover:text-ink ${
                      h.level === 3 ? 'pl-5 text-[11px]' : 'font-medium'
                    }`}
                  >
                    {h.text}
                  </a>
                ))}
              </nav>
            </div>
          </aside>
        ) : null}
      </div>

      <StaleDraftDialog
        open={isStaleDialogOpen}
        baseVersionNumber={draftDetails?.base_version_number}
        latestPublishedVersionNumber={
          draftDetails?.latest_published_version_number ?? currentVersionNum
        }
        isSubmitting={isDraftActionPending}
        onUpdateToLatest={handleRebaseDraftFromReader}
        onDeleteDraft={handleDeleteDraftFromReader}
        onClose={() => setIsStaleDialogOpen(false)}
      />

      {isClassificationDialogOpen ? (
        <ChangeClassificationDialog
          open={isClassificationDialogOpen}
          documentId={document.id}
          documentTitle={document.title}
          currentDepartmentId={document.department.id}
          currentDepartmentSlug={document.department.slug}
          currentCategoryId={document.category?.id ?? null}
          onSuccess={async (res) => {
            toast.success(
              'Classificação atualizada',
              `${res.department.name} • ${res.category.name}`
            );
            await queryClient.invalidateQueries({ queryKey: ['navigation'] });
            await queryClient.invalidateQueries({ queryKey: ['documents'] });
            await queryClient.invalidateQueries({ queryKey: ['document'] });
            if (res.department.slug !== document.department.slug) {
              const query = searchParams.toString();
              navigate(
                `/documents/${res.department.slug}/${res.slug}${query ? `?${query}` : ''}`,
                { replace: true }
              );
            }
          }}
          onClose={() => setIsClassificationDialogOpen(false)}
        />
      ) : null}
    </div>
  );
}
