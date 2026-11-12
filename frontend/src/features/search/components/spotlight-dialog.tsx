import * as React from 'react';
import { useNavigate } from 'react-router';
import { Search, X, FileText, ArrowRight, CornerDownLeft } from 'lucide-react';
import { useShell } from '@/features/shell/context/shell-context';
import { useDepartmentsQuery } from '@/features/departments/api/departments-api';
import { searchGlobalApi, type SearchResultItem } from '@/features/search/api/search-api';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export function SpotlightDialog() {
  const navigate = useNavigate();
  const { isSpotlightOpen, closeSpotlight } = useShell();
  const { data: departments } = useDepartmentsQuery();

  const [query, setQuery] = React.useState('');
  const [selectedDept, setSelectedDept] = React.useState<string>('');
  const [results, setResults] = React.useState<SearchResultItem[]>([]);
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const [isLoading, setIsLoading] = React.useState(false);

  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const listRef = React.useRef<HTMLDivElement | null>(null);

  // Foco no input ao abrir
  React.useEffect(() => {
    if (isSpotlightOpen) {
      setQuery('');
      setResults([]);
      setSelectedIndex(0);
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isSpotlightOpen]);

  // Busca com debounce
  React.useEffect(() => {
    if (!isSpotlightOpen) return;
    if (!query.trim() && !selectedDept) {
      setResults([]);
      setSelectedIndex(0);
      return;
    }

    setIsLoading(true);
    const handler = setTimeout(() => {
      searchGlobalApi(query, selectedDept)
        .then((items) => {
          setResults(items);
          setSelectedIndex(0);
        })
        .catch(() => {
          setResults([]);
        })
        .finally(() => {
          setIsLoading(false);
        });
    }, 200);

    return () => clearTimeout(handler);
  }, [query, selectedDept, isSpotlightOpen]);

  // Teclado: Escape, ArrowUp, ArrowDown, Enter
  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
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
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const selected = results[selectedIndex];
      if (selected) {
        closeSpotlight();
        navigate(`/documents/${selected.department_slug}/${selected.slug}`);
      }
    }
  };

  const handleSelectItem = (item: SearchResultItem) => {
    closeSpotlight();
    navigate(`/documents/${item.department_slug}/${item.slug}`);
  };

  if (!isSpotlightOpen) return null;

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
        className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border-default bg-white shadow-2xl animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Barra de Pesquisa */}
        <div className="relative flex items-center border-b border-border-default px-4">
          <Search className="h-5 w-5 shrink-0 text-ink-muted" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar manuais, procedimentos, POPs ou palavras-chave... (Ctrl+K)"
            className="h-14 w-full bg-transparent px-3 text-sm text-ink placeholder:text-ink-muted focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              aria-label="Limpar termo de busca"
              onClick={() => setQuery('')}
              className="rounded-md p-1 text-ink-muted hover:bg-surface-secondary hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>

        {/* Filtros por Departamento */}
        {departments && departments.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-border-subtle bg-surface-secondary/40 px-4 py-2">
            <span className="text-[11px] font-semibold text-ink-muted">Filtrar:</span>
            <button
              type="button"
              onClick={() => setSelectedDept('')}
              className={cn(
                'rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors',
                selectedDept === ''
                  ? 'bg-brand text-white'
                  : 'bg-white text-ink-secondary hover:bg-surface-tertiary hover:text-ink'
              )}
            >
              Todos os Departamentos
            </button>
            {departments.map((dept) => (
              <button
                key={dept.slug}
                type="button"
                onClick={() => setSelectedDept(dept.slug)}
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors',
                  selectedDept === dept.slug
                    ? 'bg-brand text-white'
                    : 'bg-white text-ink-secondary hover:bg-surface-tertiary hover:text-ink'
                )}
              >
                {dept.name}
              </button>
            ))}
          </div>
        ) : null}

        {/* Lista de Resultados */}
        <div ref={listRef} className="max-h-96 overflow-y-auto p-2">
          {isLoading ? (
            <div className="flex items-center justify-center py-10 text-xs text-ink-secondary">
              Buscando documentos na base oficial...
            </div>
          ) : results.length > 0 ? (
            <div className="space-y-1">
              {results.map((item, idx) => {
                const isSelected = idx === selectedIndex;
                return (
                  <div
                    key={item.id}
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
                          <p
                            className="mt-1 line-clamp-2 text-xs text-ink-secondary"
                            dangerouslySetInnerHTML={{ __html: item.snippet }}
                          />
                        ) : item.description ? (
                          <p className="mt-1 line-clamp-1 text-xs text-ink-secondary">
                            {item.description}
                          </p>
                        ) : null}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant={item.status}>
                        {item.status === 'published'
                          ? 'Publicado'
                          : item.status === 'in_review'
                            ? 'Em Revisão'
                            : 'Rascunho'}
                      </Badge>
                      <ArrowRight className="h-3.5 w-3.5 text-ink-muted" />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : query || selectedDept ? (
            <div className="py-12 text-center text-xs text-ink-secondary">
              Nenhum documento encontrado para este filtro.
            </div>
          ) : (
            <div className="py-10 text-center">
              <p className="text-xs font-medium text-ink">
                Digite para buscar em todos os manuais, POPs e procedimentos corporativos.
              </p>
              <p className="mt-1 text-[11px] text-ink-muted">
                Use as teclas <kbd className="rounded border px-1">↑</kbd>{' '}
                <kbd className="rounded border px-1">↓</kbd> para navegar e{' '}
                <kbd className="rounded border px-1">Enter</kbd> para abrir.
              </p>
            </div>
          )}
        </div>

        {/* Rodapé de Dicas */}
        <div className="flex items-center justify-between border-t border-border-default bg-surface-secondary/70 px-4 py-2 text-[11px] text-ink-muted">
          <span>{results.length} resultado(s) disponível(is)</span>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <CornerDownLeft className="h-3 w-3" /> Abrir Documento
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border bg-white px-1">ESC</kbd> Fechar
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
