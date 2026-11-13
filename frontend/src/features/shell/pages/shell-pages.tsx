import * as React from 'react';
import { Link, useLocation, useParams } from 'react-router';
import {
  BookOpen,
  Building2,
  FolderKanban,
  FileText,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  LoadingState,
  ErrorState,
  EmptyState,
} from '@/components/layout/state-views';
import { useShell } from '@/features/shell/context/shell-context';
import { useSystemHealthQuery } from '@/features/shell/api/health-api';

export type PreviewStateMode = 'normal' | 'loading' | 'error' | 'empty';

export interface CatalogShellPageProps {
  /**
   * Controles de inspeção de estados visuais (Etapa 2A) permanecem isolados
   * do ambiente de produção e só são exibidos quando solicitados explicitamente
   * em suítes de teste ou variável de homologação.
   */
  enableStatePreviewControls?: boolean;
  initialPreviewState?: PreviewStateMode;
}

const SAMPLE_DOCUMENTS = [
  {
    code: 'POP-ERP-001',
    title: 'POP-ERP-001: Fechamento Mensal de Estoque e Apuração Fiscal',
    department: 'Tecnologia da Informação',
    deptSlug: 'ti',
    category: 'ERP Corporativo (SAP / Protheus)',
    catSlug: 'erp-corporativo',
    version: 'v2',
    status: 'published' as const,
    updatedAt: 'Homologado • Controladoria & TI',
  },
  {
    code: 'POP-ERP-003',
    title: 'POP-ERP-003: Alçadas de Aprovação de Pedidos de Compra',
    department: 'Tecnologia da Informação',
    deptSlug: 'ti',
    category: 'ERP Corporativo (SAP / Protheus)',
    catSlug: 'erp-corporativo',
    version: 'v1',
    status: 'published' as const,
    updatedAt: 'Homologado • Suprimentos & TI',
  },
  {
    code: 'POP-CRM-002',
    title: 'POP-CRM-002: Fluxo de Transição de Oportunidade para Cliente',
    department: 'Tecnologia da Informação',
    deptSlug: 'ti',
    category: 'CRM & Gestão Comercial',
    catSlug: 'crm-vendas',
    version: 'v1',
    status: 'review' as const,
    updatedAt: 'Em Revisão • Comercial',
  },
  {
    code: 'PRO-RH-001',
    title: 'PRO-RH-001: Procedimento Operacional Padrão de Integração (Onboarding)',
    department: 'Recursos Humanos',
    deptSlug: 'rh',
    category: 'Integração & Treinamento',
    catSlug: 'onboarding',
    version: 'v1',
    status: 'published' as const,
    updatedAt: 'Homologado • Gestão de Pessoas',
  },
  {
    code: 'MAN-FIN-001',
    title: 'MAN-FIN-001: Manual de Prestação de Contas e Reembolso de Despesas',
    department: 'Financeiro & Controladoria',
    deptSlug: 'financeiro',
    category: 'Prestação de Contas & Reembolsos',
    catSlug: 'prestacao-contas',
    version: 'v1',
    status: 'published' as const,
    updatedAt: 'Homologado • Tesouraria',
  },
];

export function CatalogShellPage({
  enableStatePreviewControls = import.meta.env.MODE === 'test' ||
    import.meta.env.VITE_SHOW_SHELL_PREVIEW_CONTROLS === 'true',
  initialPreviewState = 'normal',
}: CatalogShellPageProps = {}) {
  const { deptSlug, catSlug } = useParams();
  const { catalogLayout } = useShell();
  const [previewState, setPreviewState] =
    React.useState<PreviewStateMode>(initialPreviewState);
  const [statusFilter, setStatusFilter] = React.useState('all');
  const [searchQuery, setSearchQuery] = React.useState('');

  const {
    data: healthData,
    isLoading: isHealthLoading,
    isError: isHealthError,
    refetch: refetchHealth,
  } = useSystemHealthQuery();

  const filteredDocs = React.useMemo(() => {
    return SAMPLE_DOCUMENTS.filter((doc) => {
      if (deptSlug && doc.deptSlug !== deptSlug) return false;
      if (catSlug && doc.catSlug !== catSlug) return false;
      if (statusFilter !== 'all' && doc.status !== statusFilter) return false;
      if (
        searchQuery.trim() &&
        !doc.title.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [deptSlug, catSlug, statusFilter, searchQuery]);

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

        {/* Seletor de Inspeção de Estados (Isolado de Produção) */}
        {enableStatePreviewControls ? (
          <div
            role="group"
            aria-label="Simulador de estados da interface"
            className="flex flex-wrap items-center gap-1 rounded-lg border border-border-default bg-surface-secondary p-1"
          >
            {(
              [
                { id: 'normal', label: 'Padrão' },
                { id: 'loading', label: 'Carregando' },
                { id: 'error', label: 'Erro' },
                { id: 'empty', label: 'Vazio' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setPreviewState(mode.id)}
                aria-pressed={previewState === mode.id}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  previewState === mode.id
                    ? 'bg-brand text-brand-fg shadow-xs'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Barra de Filtros Unificados (Input + Select Customizado) */}
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <Input
            aria-label="Filtrar manuais por título ou código"
            placeholder="Filtrar por código (ex: POP-ERP-001) ou título..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div>
          <Select
            ariaLabel="Filtrar por status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: 'all', label: 'Todos os Status' },
              { value: 'published', label: 'Homologados', badge: 'Publicado' },
              { value: 'review', label: 'Em Revisão', badge: 'Pendente' },
            ]}
          />
        </div>
      </div>

      {/* Renderização Condicional dos Estados de Carregamento, Erro, Vazio ou Conteúdo */}
      {previewState === 'loading' ? (
        <LoadingState
          title="Carregando catálogo corporativo..."
          description="Buscando manuais e procedimentos operacionais no servidor FastAPI."
          skeletonRows={3}
        />
      ) : previewState === 'error' ? (
        <ErrorState
          title="Falha ao sincronizar o catálogo de documentos"
          message="Não foi possível estabelecer comunicação com o serviço de documentos (/api/documents). Verifique sua conexão ou tente novamente."
          statusCode={503}
          onRetry={() => setPreviewState('normal')}
          showBackToCatalog={false}
        />
      ) : previewState === 'empty' || filteredDocs.length === 0 ? (
        <EmptyState
          title="Nenhum procedimento encontrado para este filtro"
          description="Não há documentos correspondentes aos critérios selecionados neste departamento ou sistema."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setPreviewState('normal');
                setStatusFilter('all');
                setSearchQuery('');
              }}
            >
              Limpar Filtros
            </Button>
          }
        />
      ) : catalogLayout === 'linear' ? (
        /* Visão Compacta Linear */
        <div
          data-testid="catalog-layout-linear"
          className="overflow-hidden rounded-xl border border-border-default bg-surface shadow-xs"
        >
          <div className="grid grid-cols-12 border-b border-border-default bg-surface-secondary px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
            <div className="col-span-6 sm:col-span-7">Procedimento / Manual</div>
            <div className="hidden sm:col-span-3 sm:block">Departamento</div>
            <div className="col-span-6 text-right sm:col-span-2">Status</div>
          </div>
          <ul className="divide-y divide-border-subtle">
            {filteredDocs.map((doc) => (
              <li key={doc.code}>
                <Link
                  to={`/documents/${doc.code}`}
                  className="grid grid-cols-12 items-center gap-2 px-4 py-3 text-sm transition-colors hover:bg-surface-secondary/70"
                >
                  <div className="col-span-6 flex min-w-0 items-center gap-2.5 sm:col-span-7">
                    <FileText className="h-4 w-4 shrink-0 text-ink-secondary" />
                    <span className="truncate font-medium text-ink">{doc.title}</span>
                    <span className="shrink-0 rounded bg-surface-tertiary px-1.5 py-0.5 font-mono text-[11px] text-ink-secondary">
                      {doc.version}
                    </span>
                  </div>
                  <div className="hidden truncate text-xs text-ink-secondary sm:col-span-3 sm:block">
                    {doc.department}
                  </div>
                  <div className="col-span-6 flex justify-end sm:col-span-2">
                    <Badge variant={doc.status}>
                      {doc.status === 'published' ? 'Publicado' : 'Em Revisão'}
                    </Badge>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        /* Visão Padrão Slite (Cards Institucionais por Sistema) */
        <div
          data-testid="catalog-layout-slite"
          className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4"
        >
          {filteredDocs.map((doc) => (
            <Link
              key={doc.code}
              to={`/documents/${doc.code}`}
              className="group flex flex-col justify-between rounded-xl border border-border-default bg-surface p-5 shadow-xs transition-all hover:border-border-focus hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                    <FolderKanban className="h-3.5 w-3.5 text-ink-muted" />
                    <span>{doc.category}</span>
                  </span>
                  <Badge variant={doc.status}>
                    {doc.status === 'published' ? 'Publicado' : 'Em Revisão'}
                  </Badge>
                </div>
                <h2 className="mt-2.5 text-base font-bold text-ink group-hover:text-brand">
                  {doc.title}
                </h2>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3 text-xs text-ink-secondary">
                <span className="flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-ink-muted" />
                  <span>{doc.department}</span>
                </span>
                <span className="font-mono font-semibold text-ink">{doc.version}</span>
              </div>
            </Link>
          ))}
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
    </div>
  );
}

export function DocumentShellPage() {
  const { docId } = useParams();
  const location = useLocation();
  const isEditing = location.pathname.endsWith('/edit');

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="rounded-xl border border-border-default bg-surface p-6 shadow-xs sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-4">
          <div className="flex items-center gap-2">
            <Badge variant={isEditing ? 'draft' : 'published'}>
              {isEditing ? 'Modo de Edição (Shell)' : 'Documento Homologado'}
            </Badge>
            <span className="font-mono text-xs text-ink-secondary">
              Código: {docId}
            </span>
          </div>
          <span className="text-xs text-ink-secondary">
            Tecnologia da Informação • ERP Corporativo
          </span>
        </div>

        <article className="ds-prose markdown-body mt-6">
          <h1>{docId}: Fechamento Mensal de Estoque e Apuração Fiscal</h1>
          <blockquote>
            <p>
              <strong>Sistema:</strong> ERP Corporativo (Módulo Fiscal / Estoque)
              <br />
              <strong>Responsável:</strong> Controladoria &amp; TI
            </p>
          </blockquote>
          <h2>1. Objetivo</h2>
          <p>
            Padronizar a rotina de virada de mês no ERP, assegurando conciliação
            entre movimentações físicas de inventário e os registros contábeis.
          </p>
        </article>
      </div>
    </div>
  );
}

export function GovernanceShellPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="rounded-xl border border-border-default bg-surface p-6 shadow-xs">
        <h1 className="font-display text-xl font-bold text-ink">
          Painel de Governança Corporativa &amp; Trilha de Auditoria
        </h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Estrutura de navegação do módulo administrativo validada no Layout Shell.
        </p>
      </div>
    </div>
  );
}

export function NotFoundShellPage() {
  const location = useLocation();
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <ErrorState
        title="Página ou documento não encontrado"
        message={`O caminho "${location.pathname}" não corresponde a uma rota válida no DS Conhecimento.`}
        statusCode={404}
        showBackToCatalog={true}
      />
    </div>
  );
}
