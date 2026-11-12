import * as React from 'react';
import { useParams, useNavigate } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import {
  Tag as TagIcon,
  AlertTriangle,
  ArrowLeft,
  ListOrdered,
  Pencil,
  FileDown,
  History,
  MessageSquare,
  CheckCircle,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  LoadingState,
  ErrorState,
} from '@/components/layout/state-views';
import { useShell } from '@/features/shell/context/shell-context';
import {
  fetchDocumentDetailsApi,
  fetchDocumentLookupApi,
  fetchHistoricalVersionApi,
  exportDocumentPdfApi,
  type DocumentDetails,
} from '@/features/documents/api/documents-api';
import { renderMarkdownToHtml } from '@/features/editor/config/markdown-engine';

export function DocumentReaderPage() {
  const params = useParams();
  const navigate = useNavigate();
  const {
    setActiveDocument,
    historicalSnapshotVersion,
    setHistoricalSnapshotVersion,
    openVersionsDrawer,
    openCommentsDrawer,
    openPublishDialog,
    setCustomBreadcrumbs,
  } = useShell();

  // Suporte a rota composta (/documents/:deptSlug/:docSlug) ou simples (/documents/:docId)
  const deptSlug = params.deptSlug;
  const docSlug = params.docSlug ?? params.docId;

  // Consulta detalhes do documento
  const {
    data: document,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['document', deptSlug ?? 'lookup', docSlug],
    queryFn: async (): Promise<DocumentDetails> => {
      if (!docSlug) throw new Error('Identificador de documento ausente.');
      if (deptSlug) {
        return fetchDocumentDetailsApi(deptSlug, docSlug);
      }
      return fetchDocumentLookupApi(docSlug);
    },
    enabled: Boolean(docSlug),
    staleTime: 1000 * 30,
  });

  // Consulta snapshot histórico se solicitado
  const { data: historicalSnapshot } = useQuery({
    queryKey: ['document', document?.id, 'version', historicalSnapshotVersion],
    queryFn: () => {
      if (!document?.id || historicalSnapshotVersion === null) {
        throw new Error('Versão histórica não selecionada.');
      }
      return fetchHistoricalVersionApi(document.id, historicalSnapshotVersion);
    },
    enabled: Boolean(document?.id && historicalSnapshotVersion !== null),
  });

  // Sincroniza documento ativo no ShellContext
  React.useEffect(() => {
    if (document) {
      setActiveDocument(document);
      setCustomBreadcrumbs([
        { label: 'Acervo', href: '/' },
        { label: document.department.name, href: `/departments/${document.department.slug}` },
        ...(document.category
          ? [
              {
                label: document.category.name,
                href: `/departments/${document.department.slug}/categories/${document.category.slug}`,
              },
            ]
          : []),
        { label: document.slug },
      ]);
    }
    return () => {
      setActiveDocument(null);
      setCustomBreadcrumbs(null);
    };
  }, [document, setActiveDocument, setCustomBreadcrumbs]);

  // Conteúdo Markdown atual ou histórico
  const activeMarkdown = React.useMemo(() => {
    if (historicalSnapshotVersion !== null && historicalSnapshot) {
      return historicalSnapshot.content_markdown;
    }
    return document?.current_version?.content_markdown ?? '';
  }, [historicalSnapshotVersion, historicalSnapshot, document]);

  // Renderização HTML
  const contentHtml = React.useMemo(() => {
    return renderMarkdownToHtml(activeMarkdown);
  }, [activeMarkdown]);

  // Extração de Títulos para o Sumário Lateral (ToC)
  const [headings, setHeadings] = React.useState<Array<{ id: string; text: string; level: number }>>([]);
  const articleRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    if (!articleRef.current) return;
    const hElements = articleRef.current.querySelectorAll('h2, h3');
    const items: Array<{ id: string; text: string; level: number }> = [];

    hElements.forEach((h, idx) => {
      const id = `section-${idx}`;
      h.id = id;
      items.push({
        id,
        text: h.textContent || `Seção ${idx + 1}`,
        level: Number(h.tagName.replace('H', '')),
      });
    });

    setHeadings(items);
  }, [contentHtml]);

  // Exportar PDF
  const [isExportingPdf, setIsExportingPdf] = React.useState(false);
  const handleExportPdf = async () => {
    if (!document) return;
    setIsExportingPdf(true);
    try {
      const blob = await exportDocumentPdfApi(document.department.slug, document.slug);
      const downloadUrl = window.URL.createObjectURL(blob);
      const a = window.document.createElement('a');
      a.href = downloadUrl;
      const ver = document.current_version.version_number;
      a.download = `${document.slug}-v${ver}.pdf`;
      window.document.body.appendChild(a);
      a.click();
      window.document.body.removeChild(a);
      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      console.error(err);
      alert('Falha ao gerar PDF oficial corporativo.');
    } finally {
      setIsExportingPdf(false);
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

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Banner de Snapshot Histórico */}
      {historicalSnapshotVersion !== null ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 shadow-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              <strong>Modo de Visualização Histórica:</strong> Exibindo o snapshot da{' '}
              <strong>Versão v{historicalSnapshotVersion}</strong> gravada em{' '}
              {historicalSnapshot?.created_at} por {historicalSnapshot?.created_by}.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setHistoricalSnapshotVersion(null)}
            className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-900 shadow-2xs hover:bg-amber-100"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Retornar à Versão Atual (v{currentVersionNum})</span>
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Coluna Principal: Artigo Documental Normativo */}
        <div className="lg:col-span-9 space-y-6">
          <div className="rounded-2xl border border-border-default bg-white p-6 shadow-xs sm:p-8">
            {/* Metadados Superiores */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={document.status}>
                  {document.status === 'published'
                    ? 'Publicado Oficial'
                    : document.status === 'in_review'
                      ? 'Em Revisão'
                      : 'Rascunho'}
                </Badge>
                <span className="rounded bg-surface-secondary px-2 py-0.5 font-mono text-xs font-bold text-ink">
                  {document.slug}
                </span>
                <span className="rounded bg-surface-tertiary px-2 py-0.5 font-mono text-xs text-ink-secondary">
                  v{currentVersionNum}
                </span>
              </div>

              {/* Ações Rápidas do Cabeçalho */}
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExportPdf}
                  disabled={isExportingPdf}
                  className="h-7 gap-1 px-2.5 text-xs"
                >
                  <FileDown className="h-3.5 w-3.5" />
                  <span>{isExportingPdf ? 'Gerando...' : 'Exportar PDF'}</span>
                </Button>

                {document.can_edit ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() =>
                      navigate(`/documents/${document.department.slug}/${document.slug}/edit`)
                    }
                    className="h-7 gap-1 px-2.5 text-xs"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Editar Documento</span>
                  </Button>
                ) : null}

                {document.can_publish && document.status !== 'published' ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={openPublishDialog}
                    className="h-7 gap-1 bg-emerald-600 px-2.5 text-xs text-white hover:bg-emerald-700"
                  >
                    <CheckCircle className="h-3.5 w-3.5" />
                    <span>Publicar Versão</span>
                  </Button>
                ) : null}
              </div>
            </div>

            {/* Painel Institucional do Documento */}
            <div className="mt-5 grid grid-cols-2 gap-4 border-b border-border-subtle pb-5 text-xs text-ink-secondary sm:grid-cols-4">
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Departamento
                </span>
                <span className="mt-0.5 font-semibold text-ink">
                  {document.department.name}
                </span>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Sistema / Categoria
                </span>
                <span className="mt-0.5 font-semibold text-ink">
                  {document.category?.name || 'Geral'}
                </span>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Responsável
                </span>
                <span className="mt-0.5 font-semibold text-ink">{document.owner}</span>
              </div>
              <div>
                <span className="block text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Data da Versão
                </span>
                <span className="mt-0.5 font-semibold text-ink">
                  {document.current_version?.created_at || 'Recente'}
                </span>
              </div>
            </div>

            {/* Tags Normativas */}
            {document.tags && document.tags.length > 0 ? (
              <div className="mt-4 flex flex-wrap items-center gap-1.5">
                <TagIcon className="h-3 w-3 text-ink-muted" />
                {document.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full bg-surface-secondary px-2 py-0.5 text-[11px] font-medium text-ink-secondary"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            ) : null}

            {/* Corpo do Documento Renderizado em Prose Institucional */}
            <article
              ref={articleRef}
              className="ds-prose markdown-body mt-8 min-h-[300px]"
              dangerouslySetInnerHTML={{ __html: contentHtml }}
            />
          </div>
        </div>

        {/* Coluna Direita: Sumário Lateral Dinâmico & Ações Rápidas */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="sticky top-20 rounded-2xl border border-border-default bg-white p-4 shadow-xs">
            <div className="flex items-center gap-2 border-b border-border-subtle pb-3 text-xs font-bold uppercase tracking-wider text-ink">
              <ListOrdered className="h-4 w-4 text-ink-secondary" />
              <span>Neste Procedimento</span>
            </div>

            {headings.length > 0 ? (
              <nav className="mt-3 max-h-[calc(100vh-220px)] overflow-y-auto space-y-1 text-xs">
                {headings.map((h) => (
                  <a
                    key={h.id}
                    href={`#${h.id}`}
                    className={`block rounded-md py-1 px-2 text-ink-secondary transition-colors hover:bg-surface-secondary hover:text-ink ${
                      h.level === 3 ? 'pl-5 text-[11px]' : 'font-medium'
                    }`}
                  >
                    {h.text}
                  </a>
                ))}
              </nav>
            ) : (
              <p className="mt-3 text-xs text-ink-muted">Documento contínuo sem subseções.</p>
            )}

            <div className="mt-6 border-t border-border-subtle pt-4 space-y-2">
              <button
                type="button"
                onClick={openVersionsDrawer}
                className="flex w-full items-center justify-between rounded-lg border border-border-default bg-surface-secondary/40 px-3 py-2 text-left text-xs font-semibold text-ink transition-colors hover:bg-surface-secondary"
              >
                <span className="flex items-center gap-2">
                  <History className="h-3.5 w-3.5 text-ink-secondary" />
                  <span>Histórico</span>
                </span>
                <span className="rounded bg-white px-1.5 py-0.2 font-mono text-[10px] shadow-2xs">
                  v{currentVersionNum}
                </span>
              </button>

              <button
                type="button"
                onClick={openCommentsDrawer}
                className="flex w-full items-center justify-between rounded-lg border border-border-default bg-surface-secondary/40 px-3 py-2 text-left text-xs font-semibold text-ink transition-colors hover:bg-surface-secondary"
              >
                <span className="flex items-center gap-2">
                  <MessageSquare className="h-3.5 w-3.5 text-ink-secondary" />
                  <span>Comentários</span>
                </span>
                <span className="rounded bg-white px-1.5 py-0.2 font-mono text-[10px] shadow-2xs">
                  {document.comments?.length ?? 0}
                </span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
