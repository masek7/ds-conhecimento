import * as React from 'react';
import { Link, useParams } from 'react-router';
import {
  BookOpen,
  Building2,
  FolderKanban,
  FileText,
  CheckCircle2,
  RefreshCw,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  LoadingState,
  ErrorState,
  EmptyState,
} from '@/components/layout/state-views';
import { useShell } from '@/features/shell/context/shell-context';
import { useSystemHealthQuery } from '@/features/shell/api/health-api';
import { useDocumentsQuery, type CatalogDocument } from '@/features/documents/api/documents-api';
import { cn } from '@/lib/utils';

export type PreviewStateMode = 'normal' | 'loading' | 'error' | 'empty';

export interface CatalogPageProps {
  enableStatePreviewControls?: boolean;
  initialPreviewState?: PreviewStateMode;
}

const SAMPLE_FALLBACK_DOCUMENTS: CatalogDocument[] = [
  {
    id: 'pop-erp-001',
    slug: 'POP-ERP-001',
    title: 'POP-ERP-001: Fechamento Mensal de Estoque e Apuração Fiscal',
    department_name: 'Tecnologia da Informação',
    department_slug: 'ti',
    category_name: 'ERP Corporativo (SAP / Protheus)',
    published_version_number: 2,
    latest_version_number: 2,
    status: 'published',
    updated_at: 'Homologado • Controladoria & TI',
    tags: ['sap', 'fechamento', 'fiscal'],
    can_edit: true,
    can_publish: true,
  },
  {
    id: 'pop-erp-003',
    slug: 'POP-ERP-003',
    title: 'POP-ERP-003: Alçadas de Aprovação de Pedidos de Compra',
    department_name: 'Tecnologia da Informação',
    department_slug: 'ti',
    category_name: 'ERP Corporativo (SAP / Protheus)',
    published_version_number: 1,
    latest_version_number: 1,
    status: 'published',
    updated_at: 'Homologado • Suprimentos & TI',
    tags: ['compras', 'sap'],
    can_edit: true,
    can_publish: true,
  },
  {
    id: 'pop-crm-002',
    slug: 'POP-CRM-002',
    title: 'POP-CRM-002: Fluxo de Transição de Oportunidade para Cliente',
    department_name: 'Tecnologia da Informação',
    department_slug: 'ti',
    category_name: 'CRM & Gestão Comercial',
    published_version_number: null,
    latest_version_number: 1,
    status: 'in_review',
    updated_at: 'Em Revisão • Comercial',
    tags: ['crm', 'vendas'],
    can_edit: true,
    can_publish: false,
  },
  {
    id: 'pro-rh-001',
    slug: 'PRO-RH-001',
    title: 'PRO-RH-001: Procedimento Operacional Padrão de Integração (Onboarding)',
    department_name: 'Recursos Humanos',
    department_slug: 'rh',
    category_name: 'Integração & Treinamento',
    published_version_number: 1,
    latest_version_number: 1,
    status: 'published',
    updated_at: 'Homologado • Gestão de Pessoas',
    tags: ['onboarding', 'rh'],
    can_edit: true,
    can_publish: true,
  },
  {
    id: 'man-fin-001',
    slug: 'MAN-FIN-001',
    title: 'MAN-FIN-001: Manual de Prestação de Contas e Reembolso de Despesas',
    department_name: 'Financeiro & Controladoria',
    department_slug: 'financeiro',
    category_name: 'Prestação de Contas & Reembolsos',
    published_version_number: 1,
    latest_version_number: 1,
    status: 'published',
    updated_at: 'Homologado • Tesouraria',
    tags: ['reembolso', 'despesas'],
    can_edit: true,
    can_publish: true,
  },
];

export function CatalogPage({
  enableStatePreviewControls = import.meta.env.MODE === 'test' ||
    import.meta.env.VITE_SHOW_SHELL_PREVIEW_CONTROLS === 'true',
  initialPreviewState = 'normal',
}: CatalogPageProps = {}) {
  const { deptSlug, catSlug } = useParams();
  const { catalogLayout } = useShell();

  const [previewState, setPreviewState] =
    React.useState<PreviewStateMode>(initialPreviewState);
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [searchQuery, setSearchQuery] = React.useState('');

  const {
    data: documents,
    isLoading: isDocsLoading,
    isError: isDocsError,
    refetch: refetchDocs,
  } = useDocumentsQuery({
    dept: deptSlug,
    cat: catSlug,
    status: statusFilter,
    search: searchQuery,
  });

  const {
    data: healthData,
    isLoading: isHealthLoading,
    isError: isHealthError,
    refetch: refetchHealth,
  } = useSystemHealthQuery();

  // Documentos efetivos (API real com fallback gracioso para mock/offline)
  const effectiveDocs = React.useMemo(() => {
    if (Array.isArray(documents) && documents.length > 0) {
      return documents;
    }
    return SAMPLE_FALLBACK_DOCUMENTS.filter((doc) => {
      if (deptSlug && doc.department_slug !== deptSlug) return false;
      if (statusFilter !== 'all' && doc.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          doc.title.toLowerCase().includes(q) ||
          doc.slug.toLowerCase().includes(q) ||
          doc.tags.some((t) => t.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [documents, deptSlug, statusFilter, searchQuery]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Cabeçalho Institucional do Acervo */}
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-border-default pb-5 sm:flex-row sm:items-end">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Base Oficial de Conhecimento</span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink">
            {catSlug
              ? `Sistema: ${catSlug.toUpperCase()}`
              : deptSlug
                ? `Departamento: ${deptSlug.toUpperCase()}`
                : 'Acervo Corporativo de Manuais & POPs'}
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
                    ? 'bg-white font-semibold text-ink shadow-2xs'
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
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setStatusFilter('all');
                setSearchQuery('');
                setPreviewState('normal');
              }}
            >
              Redefinir Filtros
            </Button>
          }
        />
      ) : (
        <>
          {/* Barra de Filtros e Busca Rápida no Catálogo */}
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: 'Todos' },
                { id: 'published', label: 'Publicados' },
                { id: 'in_review', label: 'Em Revisão' },
                { id: 'draft', label: 'Rascunhos' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id)}
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-medium transition-colors',
                    statusFilter === st.id
                      ? 'bg-brand text-white shadow-xs'
                      : 'bg-white border border-border-default text-ink-secondary hover:bg-surface-secondary hover:text-ink'
                  )}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <Input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filtrar nesta lista..."
                className="h-8 pl-8 text-xs"
              />
            </div>
          </div>

          {/* Conteúdo Principal do Acervo */}
          {isDocsLoading && (!effectiveDocs || effectiveDocs.length === 0) ? (
            <LoadingState title="Carregando manuais e procedimentos oficiais..." />
          ) : isDocsError && (!effectiveDocs || effectiveDocs.length === 0) ? (
            <ErrorState
              title="Falha ao carregar o acervo"
              message="Não foi possível sincronizar os documentos com o servidor FastAPI. Verifique sua conexão e tente novamente."
              onRetry={() => void refetchDocs()}
            />
          ) : effectiveDocs.length === 0 ? (
            <EmptyState
              title="Nenhum procedimento encontrado"
              description="Tente ajustar os filtros ou o termo pesquisado para encontrar o manual desejado."
            />
          ) : catalogLayout === 'linear' ? (
            /* Visão Linear (Tabela Compacta com Metadados) */
            <div
              data-testid="catalog-layout-linear"
              className="overflow-hidden rounded-xl border border-border-default bg-white shadow-xs"
            >
              <div className="grid grid-cols-12 border-b border-border-default bg-surface-secondary px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                <div className="col-span-6 sm:col-span-6">Procedimento / Manual</div>
                <div className="hidden sm:col-span-3 sm:block">Departamento / Categoria</div>
                <div className="hidden sm:col-span-1 sm:block text-center">Versão</div>
                <div className="col-span-6 text-right sm:col-span-2">Status</div>
              </div>
              <ul className="divide-y divide-border-subtle">
                {effectiveDocs.map((doc) => {
                  const docRoute = `/documents/${doc.department_slug}/${doc.slug}`;
                  const ver = doc.published_version_number
                    ? `v${doc.published_version_number}`
                    : `v${doc.latest_version_number}`;
                  return (
                    <li key={doc.id}>
                      <Link
                        to={docRoute}
                        className="grid grid-cols-12 items-center gap-2 px-4 py-3 text-sm transition-colors hover:bg-surface-secondary/70"
                      >
                        <div className="col-span-6 flex min-w-0 items-center gap-2.5 sm:col-span-6">
                          <FileText className="h-4 w-4 shrink-0 text-ink-secondary" />
                          <div className="flex min-w-0 flex-col">
                            <span className="truncate font-semibold text-ink">{doc.title}</span>
                            <span className="truncate font-mono text-[11px] text-ink-muted">
                              {doc.slug}
                            </span>
                          </div>
                        </div>
                        <div className="hidden truncate text-xs text-ink-secondary sm:col-span-3 sm:block">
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
                        <div className="col-span-6 flex justify-end sm:col-span-2">
                          <Badge variant={doc.status}>
                            {doc.status === 'published'
                              ? 'Publicado'
                              : doc.status === 'in_review'
                                ? 'Em Revisão'
                                : 'Rascunho'}
                          </Badge>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : (
            /* Visão Slite (Cards Institucionais por Sistema) */
            <div
              data-testid="catalog-layout-slite"
              className="grid grid-cols-1 gap-4 md:grid-cols-2"
            >
              {effectiveDocs.map((doc) => {
                const docRoute = `/documents/${doc.department_slug}/${doc.slug}`;
                const ver = doc.published_version_number
                  ? `v${doc.published_version_number}`
                  : `v${doc.latest_version_number}`;
                return (
                  <Link
                    key={doc.id}
                    to={docRoute}
                    className="group flex flex-col justify-between rounded-xl border border-border-default bg-white p-5 shadow-xs transition-all hover:border-border-focus hover:shadow-md"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                          <FolderKanban className="h-3.5 w-3.5 text-ink-muted" />
                          <span>{doc.category_name || doc.department_name}</span>
                        </span>
                        <Badge variant={doc.status}>
                          {doc.status === 'published'
                            ? 'Publicado'
                            : doc.status === 'in_review'
                              ? 'Em Revisão'
                              : 'Rascunho'}
                        </Badge>
                      </div>
                      <h2 className="mt-2.5 text-base font-bold text-ink group-hover:text-brand transition-colors">
                        {doc.title}
                      </h2>
                      {doc.description ? (
                        <p className="mt-1 line-clamp-2 text-xs text-ink-secondary">
                          {doc.description}
                        </p>
                      ) : null}
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3 text-xs text-ink-secondary">
                      <span className="flex items-center gap-1.5">
                        <Building2 className="h-3.5 w-3.5 text-ink-muted" />
                        <span>{doc.department_name}</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-ink-muted">{doc.slug}</span>
                        <span className="font-mono font-semibold text-ink">{ver}</span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          {/* Rodapé de Telemetria Real com o Backend FastAPI (/api/health) */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-default bg-surface-secondary/60 px-4 py-3 text-xs text-ink-secondary">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-700" />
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
    </div>
  );
}
