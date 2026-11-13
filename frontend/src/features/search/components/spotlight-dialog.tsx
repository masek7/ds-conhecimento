import * as React from 'react';
import { useNavigate } from 'react-router';
import {
  Search,
  X,
  FileText,
  ArrowRight,
  CornerDownLeft,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '@/features/auth/context/auth-context';
import { useShell } from '@/features/shell/context/shell-context';
import { useDepartmentsQuery } from '@/features/departments/api/departments-api';
import {
  hasActiveSearchCriteria,
  useGlobalSearchQuery,
  type SearchResultItem,
} from '@/features/search/api/search-api';
import { SafeSnippet } from '@/features/search/utils/safe-snippet';
import { getDocumentStatusMeta } from '@/features/documents/utils/document-status';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const SPOTLIGHT_STATUS_OPTIONS = [
  { id: 'all', label: 'Todos os status' },
  { id: 'published', label: 'Publicado' },
  { id: 'in_review', label: 'Em revisão' },
  { id: 'draft', label: 'Rascunho' },
  { id: 'archived', label: 'Arquivado' },
] as const;

const LISTBOX_ID = 'spotlight-results-listbox';

export function SpotlightDialog() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isSpotlightOpen, closeSpotlight } = useShell();
  const { data: departments } = useDepartmentsQuery();

  const [query, setQuery] = React.useState('');
  const [debouncedQuery, setDebouncedQuery] = React.useState('');
  const [selectedDept, setSelectedDept] = React.useState<string>('');
  const [selectedStatus, setSelectedStatus] = React.useState<string>('all');
  const [selectedIndex, setSelectedIndex] = React.useState(0);

  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const optionRefs = React.useRef<Array<HTMLDivElement | null>>([]);

  // Reset e foco no input ao abrir
  React.useEffect(() => {
    if (isSpotlightOpen) {
      setQuery('');
      setDebouncedQuery('');
      setSelectedDept('');
      setSelectedStatus('all');
      setSelectedIndex(0);
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isSpotlightOpen]);

  // Debounce de 250ms para evitar requisições excessivas a cada tecla
  React.useEffect(() => {
    if (!isSpotlightOpen) return;
    const handler = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 250);
    return () => clearTimeout(handler);
  }, [query, isSpotlightOpen]);

  const hasCriteria = hasActiveSearchCriteria({
    q: debouncedQuery,
    dept: selectedDept,
    status: selectedStatus,
  });

  const {
    data: searchData,
    isLoading,
    isError,
    refetch,
  } = useGlobalSearchQuery({
    q: debouncedQuery,
    dept: selectedDept || undefined,
    status: selectedStatus !== 'all' ? selectedStatus : undefined,
    enabled: isSpotlightOpen && hasCriteria,
    userId: user?.id,
  });

  const results = React.useMemo(
    () => (hasCriteria && Array.isArray(searchData?.results) ? searchData.results : []),
    [hasCriteria, searchData]
  );
  const totalResults = hasCriteria ? (searchData?.total ?? results.length) : 0;

  const safeSelectedIndex =
    results.length > 0 ? Math.min(selectedIndex, results.length - 1) : 0;

  // Garante que selectedIndex permaneça dentro dos limites quando resultados mudarem
  React.useEffect(() => {
    setSelectedIndex(0);
  }, [results]);

  // Scroll automático para manter o item selecionado visível
  React.useEffect(() => {
    if (results.length === 0) return;
    optionRefs.current[safeSelectedIndex]?.scrollIntoView?.({ block: 'nearest' });
  }, [safeSelectedIndex, results.length]);

  const handleSelectItem = (item: SearchResultItem) => {
    closeSpotlight();
    navigate(`/documents/${item.department_slug}/${item.slug}`);
  };

  // Teclado: Escape, ArrowUp, ArrowDown, Home, End, Enter
  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeSpotlight();
      return;
    }

    if (results.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + results.length) % results.length);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setSelectedIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setSelectedIndex(results.length - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const selected = results[safeSelectedIndex];
      if (selected) {
        handleSelectItem(selected);
      }
    }
  };

  if (!isSpotlightOpen) return null;

  const activeOptionId =
    results.length > 0 ? `spotlight-option-${safeSelectedIndex}` : undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Busca Global de Manuais"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-16 backdrop-blur-xs sm:pt-24"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeSpotlight();
      }}
    >
      <div
        onKeyDown={handleKeyDown}
        className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border-default bg-surface-elevated shadow-2xl animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Barra de Pesquisa */}
        <div className="relative flex items-center border-b border-border-default px-4">
          <Search className="h-5 w-5 shrink-0 text-ink-muted" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={results.length > 0}
            aria-controls={LISTBOX_ID}
            aria-activedescendant={activeOptionId}
            aria-label="Buscar manuais, procedimentos e POPs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar manuais, procedimentos, POPs ou palavras-chave... (Ctrl+K)"
            className="h-14 w-full bg-transparent px-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              aria-label="Limpar termo de busca"
              onClick={() => {
                setQuery('');
                setDebouncedQuery('');
                inputRef.current?.focus();
              }}
              className="rounded-md p-1 text-ink-muted hover:bg-surface-secondary hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {/* Filtros por Departamento e Status */}
        <div className="space-y-1.5 border-b border-border-subtle bg-surface-secondary/40 px-4 py-2">
          {departments && departments.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por departamento">
              <span className="text-[11px] font-semibold text-ink-muted">Departamento:</span>
              <button
                type="button"
                aria-pressed={selectedDept === ''}
                onClick={() => setSelectedDept('')}
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors',
                  selectedDept === ''
                    ? 'bg-brand text-brand-fg'
                    : 'bg-surface text-ink-secondary hover:bg-surface-tertiary hover:text-ink'
                )}
              >
                Todos os Departamentos
              </button>
              {departments.map((dept) => (
                <button
                  key={dept.slug}
                  type="button"
                  aria-pressed={selectedDept === dept.slug}
                  onClick={() => setSelectedDept(dept.slug)}
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors',
                    selectedDept === dept.slug
                      ? 'bg-brand text-brand-fg'
                      : 'bg-surface text-ink-secondary hover:bg-surface-tertiary hover:text-ink'
                  )}
                >
                  {dept.name}
                </button>
              ))}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por status">
            <span className="text-[11px] font-semibold text-ink-muted">Status:</span>
            {SPOTLIGHT_STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={selectedStatus === opt.id}
                onClick={() => setSelectedStatus(opt.id)}
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors',
                  selectedStatus === opt.id
                    ? 'bg-brand text-brand-fg'
                    : 'bg-surface text-ink-secondary hover:bg-surface-tertiary hover:text-ink'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Lista de Resultados */}
        <div className="max-h-96 overflow-y-auto p-2">
          {hasCriteria && isLoading ? (
            <div
              data-testid="spotlight-loading"
              className="flex items-center justify-center py-10 text-xs text-ink-secondary"
            >
              Buscando documentos na base oficial...
            </div>
          ) : hasCriteria && isError ? (
            <div
              data-testid="spotlight-error"
              className="flex flex-col items-center justify-center gap-2.5 py-10 text-center"
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>Não foi possível consultar a busca global.</span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void refetch()}
                className="h-7 gap-1.5 text-xs"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Tentar novamente</span>
              </Button>
            </div>
          ) : results.length > 0 ? (
            <div
              id={LISTBOX_ID}
              role="listbox"
              aria-label="Resultados da busca"
              className="space-y-1"
            >
              {results.map((item, idx) => {
                const isSelected = idx === safeSelectedIndex;
                const statusMeta = getDocumentStatusMeta(item.status);
                return (
                  <div
                    key={item.id}
                    id={`spotlight-option-${idx}`}
                    ref={(el) => {
                      optionRefs.current[idx] = el;
                    }}
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelectItem(item)}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    className={cn(
                      'flex cursor-pointer items-start justify-between gap-3 rounded-xl p-3 transition-colors',
                      isSelected
                        ? 'bg-brand-subtle/40 ring-1 ring-brand/30'
                        : 'hover:bg-surface-secondary'
                    )}
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-surface-tertiary text-ink">
                        <FileText className="h-4 w-4 text-ink-secondary" />
                      </div>
                      <div className="flex min-w-0 flex-col">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-bold text-ink">
                            {item.title}
                          </span>
                          <span className="shrink-0 rounded bg-surface-tertiary px-1.5 py-0.2 font-mono text-[10px] text-ink-secondary">
                            v{item.version_number}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] text-ink-secondary">
                          <span>{item.department_name}</span>
                          {item.category_name ? (
                            <>
                              <span>•</span>
                              <span>{item.category_name}</span>
                            </>
                          ) : null}
                        </div>
                        {item.snippet ? (
                          <SafeSnippet
                            snippet={item.snippet}
                            className="mt-1 line-clamp-2 text-xs text-ink-secondary"
                          />
                        ) : item.description ? (
                          <p className="mt-1 line-clamp-1 text-xs text-ink-secondary">
                            {item.description}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant={statusMeta.badgeVariant}>{statusMeta.label}</Badge>
                      <ArrowRight className="h-3.5 w-3.5 text-ink-muted" />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : hasCriteria ? (
            <div
              data-testid="spotlight-empty"
              className="py-12 text-center text-xs text-ink-secondary"
            >
              Nenhum documento encontrado para este filtro.
            </div>
          ) : (
            <div className="py-10 text-center">
              <p className="text-xs font-medium text-ink">
                Digite para buscar em todos os manuais, POPs e procedimentos corporativos.
              </p>
              <p className="mt-1 text-[11px] text-ink-muted">
                Use as teclas <kbd className="rounded border px-1">↑</kbd>{' '}
                <kbd className="rounded border px-1">↓</kbd> para navegar,{' '}
                <kbd className="rounded border px-1">Home</kbd> /{' '}
                <kbd className="rounded border px-1">End</kbd> para extremos e{' '}
                <kbd className="rounded border px-1">Enter</kbd> para abrir.
              </p>
            </div>
          )}
        </div>

        {/* Rodapé de Dicas e Total */}
        <div className="flex items-center justify-between border-t border-border-default bg-surface-secondary/70 px-4 py-2 text-[11px] text-ink-muted">
          <span data-testid="spotlight-total-summary">
            {!hasCriteria
              ? 'Digite um termo ou selecione um filtro'
              : isLoading
                ? 'Consultando acervo...'
                : isError
                  ? 'Falha na consulta'
                  : totalResults > results.length
                    ? `${totalResults} resultados encontrados · exibindo ${results.length}`
                    : `${totalResults} ${totalResults === 1 ? 'resultado encontrado' : 'resultados encontrados'}`}
          </span>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <CornerDownLeft className="h-3 w-3" /> Abrir Documento
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border border-border-default bg-surface px-1">ESC</kbd> Fechar
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
