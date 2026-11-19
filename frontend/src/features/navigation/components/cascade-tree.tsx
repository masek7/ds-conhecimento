import * as React from 'react';
import { Link, useLocation } from 'react-router';
import {
  Building2,
  FolderKanban,
  FileText,
  ChevronDown,
  ChevronsUpDown,
  ChevronsDownUp,
  AlertCircle,
  RefreshCw,
  FolderOpen,
} from 'lucide-react';
import { useAuth } from '@/features/auth/context/auth-context';
import {
  useNavigationTreeQuery,
  type NavTreeDepartmentItem,
} from '@/features/navigation/api/navigation-api';
import { cn } from '@/lib/utils';

export const NAV_TREE_STORAGE_PREFIX = 'ds-knowledge:navigation-tree:v1:';

export interface PersistedNavigationExpansion {
  expandedDepts: string[];
  expandedCats: string[];
}

export function getNavigationStorageKey(
  user: { id?: number | string | null; username?: string | null } | null
): string | null {
  if (!user) return null;
  const identifier = user.id != null ? String(user.id) : user.username?.trim();
  if (!identifier) return null;
  return `${NAV_TREE_STORAGE_PREFIX}${identifier}`;
}

export function loadPersistedNavigationExpansion(
  storageKey: string | null
): PersistedNavigationExpansion | null {
  if (!storageKey) return null;
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (raw === null) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    const candidate = parsed as Record<string, unknown>;
    if (!Array.isArray(candidate.expandedDepts) || !Array.isArray(candidate.expandedCats)) {
      return null;
    }

    return {
      expandedDepts: candidate.expandedDepts.filter((item): item is string => typeof item === 'string'),
      expandedCats: candidate.expandedCats.filter((item): item is string => typeof item === 'string'),
    };
  } catch {
    return null;
  }
}

export function savePersistedNavigationExpansion(
  storageKey: string | null,
  expandedDepts: Set<string>,
  expandedCats: Set<string>
): void {
  if (!storageKey) return;
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return;
  }
  try {
    const payload: PersistedNavigationExpansion = {
      expandedDepts: Array.from(expandedDepts),
      expandedCats: Array.from(expandedCats),
    };
    window.localStorage.setItem(storageKey, JSON.stringify(payload));
  } catch {
    // Falha silenciosa caso localStorage esteja bloqueado ou com cota excedida
  }
}

function getEditorialStatusMeta(status?: string): {
  label: string;
  dotClass: string;
  title: string;
} | null {
  if (status === 'draft') {
    return {
      label: 'Rascunho',
      dotClass: 'bg-ink-muted',
      title: 'Status: Rascunho',
    };
  }
  return null;
}

function resolveRouteBranch(
  pathname: string,
  tree: NavTreeDepartmentItem[]
): { deptSlug?: string; catKey?: string } {
  const docMatch = pathname.match(/^\/documents\/([^/]+)\/([^/]+)/);
  if (docMatch) {
    const deptSlug = docMatch[1];
    const docSlug = docMatch[2];
    const dept = tree.find((d) => d.slug === deptSlug);
    if (!dept) return {};
    for (const cat of dept.categories ?? []) {
      if (cat.documents?.some((doc) => doc.slug.toLowerCase() === docSlug.toLowerCase())) {
        return { deptSlug, catKey: `${deptSlug}:${cat.slug}` };
      }
    }
    return { deptSlug };
  }

  const catMatch = pathname.match(/^\/departments\/([^/]+)\/categories\/([^/]+)/);
  if (catMatch) {
    const deptSlug = catMatch[1];
    const catSlug = catMatch[2];
    const dept = tree.find((d) => d.slug === deptSlug);
    if (!dept) return {};
    const hasCat = dept.categories?.some((c) => c.slug === catSlug);
    return hasCat ? { deptSlug, catKey: `${deptSlug}:${catSlug}` } : { deptSlug };
  }

  const deptMatch = pathname.match(/^\/departments\/([^/]+)/);
  if (deptMatch) {
    const deptSlug = deptMatch[1];
    const dept = tree.find((d) => d.slug === deptSlug);
    return dept ? { deptSlug } : {};
  }

  return {};
}

export function CascadeTree({ idPrefix = '' }: { idPrefix?: string } = {}) {
  const location = useLocation();
  const { user } = useAuth();
  const { data: navTree, isLoading, isError, isFetching, refetch } = useNavigationTreeQuery();
  const tree = React.useMemo(() => (Array.isArray(navTree) ? navTree : []), [navTree]);

  const storageKey = React.useMemo(() => getNavigationStorageKey(user), [user]);

  const [expandedDepts, setExpandedDepts] = React.useState<Set<string>>(new Set());
  const [expandedCats, setExpandedCats] = React.useState<Set<string>>(new Set());
  const expandedDeptsRef = React.useRef(expandedDepts);
  const expandedCatsRef = React.useRef(expandedCats);
  expandedDeptsRef.current = expandedDepts;
  expandedCatsRef.current = expandedCats;

  const lastStorageKeyRef = React.useRef<string | null>(null);
  const initializedStorageKeyRef = React.useRef<string | null>(null);

  // Isolamento rigoroso entre contas: limpa o estado em memória ao trocar de usuário ou fazer logout
  React.useEffect(() => {
    if (lastStorageKeyRef.current !== storageKey) {
      lastStorageKeyRef.current = storageKey;
      initializedStorageKeyRef.current = null;
      const emptyDepts = new Set<string>();
      const emptyCats = new Set<string>();
      expandedDeptsRef.current = emptyDepts;
      expandedCatsRef.current = emptyCats;
      setExpandedDepts(emptyDepts);
      setExpandedCats(emptyCats);
    }
  }, [storageKey]);

  // Inicializa / restaura e valida preferências contra a árvore real retornada pela API
  React.useEffect(() => {
    if (!Array.isArray(navTree) || navTree.length === 0) return;
    if (initializedStorageKeyRef.current === storageKey && storageKey !== null) return;

    initializedStorageKeyRef.current = storageKey;

    const validDepts = new Set(navTree.map((d) => d.slug));
    const validCats = new Set(
      navTree.flatMap((d) => (d.categories ?? []).map((c) => `${d.slug}:${c.slug}`))
    );

    const saved = loadPersistedNavigationExpansion(storageKey);
    let nextDepts: Set<string>;
    let nextCats: Set<string>;
    let needsSave = false;

    if (saved !== null) {
      nextDepts = new Set(saved.expandedDepts.filter((slug) => validDepts.has(slug)));
      nextCats = new Set(saved.expandedCats.filter((key) => validCats.has(key)));
      if (
        nextDepts.size !== saved.expandedDepts.length ||
        nextCats.size !== saved.expandedCats.length
      ) {
        needsSave = true;
      }
    } else {
      nextDepts = new Set<string>();
      nextCats = new Set<string>();
      navTree.forEach((d) => {
        if (d.document_count > 0) {
          nextDepts.add(d.slug);
          d.categories?.forEach((c) => {
            if (c.document_count > 0) {
              nextCats.add(`${d.slug}:${c.slug}`);
            }
          });
        }
      });
      needsSave = true;
    }

    // Garante que o caminho da rota ativa também esteja expandido
    const routeBranch = resolveRouteBranch(location.pathname, navTree);
    if (routeBranch.deptSlug && !nextDepts.has(routeBranch.deptSlug)) {
      nextDepts.add(routeBranch.deptSlug);
      needsSave = true;
    }
    if (routeBranch.catKey && !nextCats.has(routeBranch.catKey)) {
      nextCats.add(routeBranch.catKey);
      needsSave = true;
    }

    expandedDeptsRef.current = nextDepts;
    expandedCatsRef.current = nextCats;
    setExpandedDepts(nextDepts);
    setExpandedCats(nextCats);
    if (needsSave) {
      savePersistedNavigationExpansion(storageKey, nextDepts, nextCats);
    }
  }, [navTree, storageKey, location.pathname]);

  // Atualização reativa quando o usuário navega para outro departamento, categoria ou documento
  const lastAutoExpandedPathRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!Array.isArray(navTree) || navTree.length === 0) return;
    if (initializedStorageKeyRef.current !== storageKey) return;
    if (lastAutoExpandedPathRef.current === location.pathname) return;

    lastAutoExpandedPathRef.current = location.pathname;
    const { deptSlug, catKey } = resolveRouteBranch(location.pathname, navTree);
    if (!deptSlug && !catKey) return;

    const nextDepts = new Set(expandedDeptsRef.current);
    const nextCats = new Set(expandedCatsRef.current);
    let changed = false;

    if (deptSlug && !nextDepts.has(deptSlug)) {
      nextDepts.add(deptSlug);
      changed = true;
    }
    if (catKey && !nextCats.has(catKey)) {
      nextCats.add(catKey);
      changed = true;
    }

    if (changed) {
      expandedDeptsRef.current = nextDepts;
      expandedCatsRef.current = nextCats;
      setExpandedDepts(nextDepts);
      setExpandedCats(nextCats);
      savePersistedNavigationExpansion(storageKey, nextDepts, nextCats);
    }
  }, [location.pathname, navTree, storageKey]);

  const toggleDept = (slug: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const nextDepts = new Set(expandedDepts);
    if (nextDepts.has(slug)) nextDepts.delete(slug);
    else nextDepts.add(slug);
    setExpandedDepts(nextDepts);
    savePersistedNavigationExpansion(storageKey, nextDepts, expandedCats);
  };

  const toggleCat = (key: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const nextCats = new Set(expandedCats);
    if (nextCats.has(key)) nextCats.delete(key);
    else nextCats.add(key);
    setExpandedCats(nextCats);
    savePersistedNavigationExpansion(storageKey, expandedDepts, nextCats);
  };

  const expandableDeptSlugs = React.useMemo(() => {
    if (!Array.isArray(navTree)) return [];
    return navTree.filter((d) => d.categories && d.categories.length > 0).map((d) => d.slug);
  }, [navTree]);

  const expandableCatKeys = React.useMemo(() => {
    if (!Array.isArray(navTree)) return [];
    return navTree.flatMap((d) =>
      (d.categories ?? [])
        .filter((c) => c.documents && c.documents.length > 0)
        .map((c) => `${d.slug}:${c.slug}`)
    );
  }, [navTree]);

  const hasExpandableNodes = expandableDeptSlugs.length > 0 || expandableCatKeys.length > 0;
  const isAllExpanded =
    hasExpandableNodes &&
    expandableDeptSlugs.every((slug) => expandedDepts.has(slug)) &&
    expandableCatKeys.every((key) => expandedCats.has(key));

  const handleToggleAll = () => {
    if (isAllExpanded) {
      const emptyDepts = new Set<string>();
      const emptyCats = new Set<string>();
      setExpandedDepts(emptyDepts);
      setExpandedCats(emptyCats);
      savePersistedNavigationExpansion(storageKey, emptyDepts, emptyCats);
    } else {
      const allDepts = new Set(expandableDeptSlugs);
      const allCats = new Set(expandableCatKeys);
      setExpandedDepts(allDepts);
      setExpandedCats(allCats);
      savePersistedNavigationExpansion(storageKey, allDepts, allCats);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between px-2 py-1">
        <span className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-ink-muted">
          Departamentos &amp; Sistemas
        </span>
        {!isLoading && !isError && hasExpandableNodes ? (
          <button
            type="button"
            onClick={handleToggleAll}
            aria-label={isAllExpanded ? 'Recolher tudo' : 'Expandir tudo'}
            title={
              isAllExpanded
                ? 'Recolher todos os departamentos e categorias'
                : 'Expandir todos os departamentos e categorias'
            }
            className="flex h-5 w-5 items-center justify-center rounded text-ink-muted transition-colors hover:bg-surface-tertiary hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            {isAllExpanded ? (
              <ChevronsDownUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronsUpDown className="h-3.5 w-3.5" />
            )}
          </button>
        ) : null}
      </div>

      {/* Estado de Carregamento (Skeleton compatível com a árvore) */}
      {isLoading ? (
        <div
          data-testid="navigation-tree-loading"
          aria-busy="true"
          aria-label="Carregando departamentos e procedimentos"
          className="space-y-2 px-2 py-1.5"
        >
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 py-1">
                <div className="flex flex-1 items-center gap-2">
                  <div className="h-3.5 w-3.5 shrink-0 animate-pulse rounded bg-surface-tertiary" />
                  <div className="h-3 w-3/4 animate-pulse rounded bg-surface-tertiary" />
                </div>
                <div className="h-4 w-5 shrink-0 animate-pulse rounded-full bg-surface-tertiary" />
              </div>
              {idx === 0 ? (
                <div className="ml-3.5 space-y-1.5 border-l border-border-default pl-2">
                  <div className="flex items-center gap-2 py-0.5">
                    <div className="h-3 w-3 shrink-0 animate-pulse rounded bg-surface-tertiary" />
                    <div className="h-2.5 w-2/3 animate-pulse rounded bg-surface-tertiary" />
                  </div>
                  <div className="flex items-center gap-2 py-0.5">
                    <div className="h-3 w-3 shrink-0 animate-pulse rounded bg-surface-tertiary" />
                    <div className="h-2.5 w-1/2 animate-pulse rounded bg-surface-tertiary" />
                  </div>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : isError ? (
        /* Estado de Erro com opção de Retry */
        <div
          role="alert"
          data-testid="navigation-tree-error"
          className="mx-1 my-1.5 rounded-md border border-border-default bg-surface px-3 py-2.5 text-xs"
        >
          <div className="flex items-start gap-2 text-ink-secondary">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-danger" />
            <span>Não foi possível carregar os departamentos.</span>
          </div>
          <button
            type="button"
            disabled={isFetching}
            onClick={() => void refetch()}
            className="mt-2 inline-flex items-center gap-1.5 rounded border border-border-default bg-surface-secondary px-2 py-1 text-[11px] font-semibold text-ink transition-colors hover:bg-surface-tertiary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-60"
          >
            <RefreshCw className={cn('h-3 w-3', isFetching && 'animate-spin')} />
            <span>Tentar novamente</span>
          </button>
        </div>
      ) : tree.length === 0 ? (
        /* Estado Vazio Real (sem dados fictícios) */
        <div
          data-testid="navigation-tree-empty"
          className="mx-1 my-1.5 flex items-start gap-2 rounded-md border border-dashed border-border-default px-3 py-3 text-xs text-ink-secondary"
        >
          <FolderOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-muted" />
          <span>Nenhum departamento disponível para o seu usuário.</span>
        </div>
      ) : (
        /* Árvore Hierárquica Real (Departamento -> Categoria -> Documento) */
        <ul className="space-y-0.5" aria-label="Departamentos Corporativos">
          {tree.map((dept) => {
            const deptPath = `/departments/${dept.slug}`;
            const isDeptActive =
              location.pathname === deptPath ||
              location.pathname.startsWith(`/departments/${dept.slug}/`) ||
              location.pathname.startsWith(`/documents/${dept.slug}/`);
            const isExpanded = expandedDepts.has(dept.slug);
            const hasCategories = Boolean(dept.categories && dept.categories.length > 0);
            const deptListId = `${idPrefix}nav-dept-${dept.slug}`;

            return (
              <li key={dept.id || dept.slug} className="space-y-0.5">
                <div
                  className={cn(
                    'group flex items-center justify-between rounded-[5px] px-2 py-1.5 text-[13px] transition-colors',
                    isDeptActive
                      ? 'bg-surface-tertiary font-semibold text-ink'
                      : 'font-medium text-ink hover:bg-surface-tertiary/60'
                  )}
                >
                  <Link
                    to={deptPath}
                    title={dept.name}
                    onClick={() => {
                      if (!isExpanded && hasCategories) {
                        const nextDepts = new Set(expandedDepts);
                        nextDepts.add(dept.slug);
                        setExpandedDepts(nextDepts);
                        savePersistedNavigationExpansion(storageKey, nextDepts, expandedCats);
                      }
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2 truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 rounded"
                  >
                    <Building2 className="h-3.5 w-3.5 shrink-0 text-ink-secondary" />
                    <span className="truncate">{dept.name}</span>
                  </Link>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      title={`${dept.document_count} ${dept.document_count === 1 ? 'procedimento' : 'procedimentos'}`}
                      className="rounded-full bg-surface-tertiary px-1.5 py-0.5 text-[11px] font-medium text-ink-muted"
                    >
                      {dept.document_count}
                    </span>
                    {hasCategories ? (
                      <button
                        type="button"
                        onClick={(e) => toggleDept(dept.slug, e)}
                        aria-expanded={isExpanded}
                        aria-controls={isExpanded ? deptListId : undefined}
                        aria-label={isExpanded ? `Recolher ${dept.name}` : `Expandir ${dept.name}`}
                        title={isExpanded ? 'Recolher departamento' : 'Expandir departamento'}
                        className="flex h-6 w-6 items-center justify-center rounded p-1 text-ink-muted transition-colors hover:bg-surface-tertiary hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                      >
                        <ChevronDown
                          className={cn(
                            'h-3.5 w-3.5 transition-transform duration-150',
                            !isExpanded && '-rotate-90'
                          )}
                        />
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Subcategorias e Documentos */}
                {isExpanded && hasCategories ? (
                  <ul
                    id={deptListId}
                    className="ml-3.5 space-y-0.5 border-l border-border-default pl-2"
                  >
                    {dept.categories.map((cat) => {
                      const catKey = `${dept.slug}:${cat.slug}`;
                      const catPath = `/departments/${dept.slug}/categories/${cat.slug}`;
                      const isCatActive =
                        location.pathname === catPath ||
                        Boolean(
                          cat.documents?.some(
                            (doc) =>
                              location.pathname === `/documents/${dept.slug}/${doc.slug}` ||
                              location.pathname.startsWith(`/documents/${dept.slug}/${doc.slug}/`)
                          )
                        );
                      const isCatExpanded = expandedCats.has(catKey);
                      const hasDocuments = Boolean(cat.documents && cat.documents.length > 0);
                      const catListId = `${idPrefix}nav-cat-${dept.slug}-${cat.slug}`;

                      return (
                        <li key={cat.id || cat.slug} className="space-y-0.5">
                          <div
                            className={cn(
                              'flex items-center justify-between rounded-[4px] px-2 py-1 text-xs transition-colors',
                              isCatActive
                                ? 'bg-surface-tertiary font-semibold text-ink'
                                : 'text-ink-secondary hover:bg-surface-tertiary/50 hover:text-ink'
                            )}
                          >
                            <Link
                              to={catPath}
                              title={cat.name}
                              onClick={() => {
                                if (!isCatExpanded && hasDocuments) {
                                  const nextCats = new Set(expandedCats);
                                  nextCats.add(catKey);
                                  setExpandedCats(nextCats);
                                  savePersistedNavigationExpansion(
                                    storageKey,
                                    expandedDepts,
                                    nextCats
                                  );
                                }
                              }}
                              className="flex min-w-0 flex-1 items-center gap-1.5 truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 rounded"
                            >
                              <FolderKanban className="h-3 w-3 shrink-0 text-ink-muted" />
                              <span className="truncate">{cat.name}</span>
                            </Link>

                            <div className="flex shrink-0 items-center gap-1.5">
                              <span
                                title={`${cat.document_count} ${cat.document_count === 1 ? 'procedimento' : 'procedimentos'}`}
                                className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-surface-tertiary px-1.5 py-0.5 text-[10.5px] font-medium text-ink-muted"
                              >
                                {cat.document_count}
                              </span>
                              {hasDocuments ? (
                                <button
                                  type="button"
                                  onClick={(e) => toggleCat(catKey, e)}
                                  aria-expanded={isCatExpanded}
                                  aria-controls={isCatExpanded ? catListId : undefined}
                                  aria-label={
                                    isCatExpanded
                                      ? `Recolher categoria ${cat.name}`
                                      : `Expandir categoria ${cat.name}`
                                  }
                                  title={
                                    isCatExpanded ? 'Recolher categoria' : 'Expandir categoria'
                                  }
                                  className="flex h-5 w-5 items-center justify-center rounded p-0.5 text-ink-muted transition-colors hover:bg-surface-tertiary hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                                >
                                  <ChevronDown
                                    className={cn(
                                      'h-3 w-3 transition-transform duration-150',
                                      !isCatExpanded && '-rotate-90'
                                    )}
                                  />
                                </button>
                              ) : null}
                            </div>
                          </div>

                          {/* Documentos específicos sob a Categoria */}
                          {isCatExpanded && hasDocuments ? (
                            <ul
                              id={catListId}
                              className="ml-3 space-y-0.5 border-l border-border-subtle pl-2"
                            >
                              {cat.documents.map((doc) => {
                                const docPath = `/documents/${dept.slug}/${doc.slug}`;
                                const isDocActive =
                                  location.pathname === docPath ||
                                  location.pathname.startsWith(`${docPath}/`);
                                const statusMeta = getEditorialStatusMeta(doc.status);

                                return (
                                  <li key={doc.id}>
                                    <Link
                                      to={docPath}
                                      title={
                                        statusMeta
                                          ? `${doc.title} (${statusMeta.label})`
                                          : doc.title
                                      }
                                      className={cn(
                                        'flex items-center justify-between rounded-[4px] px-2 py-1 text-[11.5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40',
                                        isDocActive
                                          ? 'bg-brand text-brand-fg font-semibold shadow-2xs'
                                          : 'text-ink-secondary hover:bg-surface-tertiary/60 hover:text-ink'
                                      )}
                                    >
                                      <span className="flex min-w-0 items-center gap-1.5 truncate">
                                        <FileText className="h-3 w-3 shrink-0 opacity-70" />
                                        {statusMeta ? (
                                          <span
                                            title={statusMeta.title}
                                            data-testid={`doc-status-indicator-${doc.status}`}
                                            className="inline-flex shrink-0 items-center"
                                          >
                                            <span
                                              aria-hidden="true"
                                              className={cn(
                                                'h-1.5 w-1.5 rounded-full',
                                                statusMeta.dotClass
                                              )}
                                            />
                                            <span className="sr-only"> ({statusMeta.label})</span>
                                          </span>
                                        ) : null}
                                        <span className="truncate">{doc.title}</span>
                                      </span>
                                      <span
                                        className={cn(
                                          'ml-1 shrink-0 rounded px-1 font-mono text-[9.5px]',
                                          isDocActive
                                            ? 'bg-white/20 text-brand-fg dark:bg-black/15'
                                            : 'bg-surface-tertiary text-ink-muted'
                                        )}
                                      >
                                        {doc.version}
                                      </span>
                                    </Link>
                                  </li>
                                );
                              })}
                            </ul>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
