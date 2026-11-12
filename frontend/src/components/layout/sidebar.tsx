import * as React from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  BookOpen,
  Search,
  Plus,
  ShieldCheck,
  Building2,
  FolderKanban,
  FileText,
  X,
  ChevronDown,
  LogOut,
  Users,
  Check,
} from 'lucide-react';
import { BrandSymbol } from './brand-symbol';
import { useShell } from '@/features/shell/context/shell-context';
import { useSystemHealthQuery } from '@/features/shell/api/health-api';
import { useAuth } from '@/features/auth/context/auth-context';
import { usePermissions } from '@/features/auth/hooks/use-permissions';
import { fetchSwitchableUsersApi } from '@/features/auth/api/auth-api';
import { useNavigationTreeQuery } from '@/features/navigation/api/navigation-api';
import type { SwitchableUserBrief } from '@/features/auth/types/auth.types';
import { cn } from '@/lib/utils';

const FALLBACK_DEPARTMENTS = [
  {
    id: 'ti',
    slug: 'ti',
    name: 'Tecnologia da Informação',
    document_count: 8,
    categories: [
      {
        id: 'erp',
        slug: 'erp-corporativo',
        name: 'ERP Corporativo (SAP / Protheus)',
        document_count: 3,
        documents: [
          {
            id: 'pop-erp-001',
            slug: 'POP-ERP-001',
            title: 'POP-ERP-001: Fechamento Mensal de Estoque',
            version: 'v2',
            department_slug: 'ti',
            status: 'published' as const,
          },
        ],
      },
      {
        id: 'crm',
        slug: 'crm-vendas',
        name: 'CRM & Gestão Comercial',
        document_count: 2,
        documents: [],
      },
    ],
  },
  {
    id: 'rh',
    slug: 'rh',
    name: 'Recursos Humanos',
    document_count: 1,
    categories: [
      {
        id: 'onboarding',
        slug: 'onboarding',
        name: 'Integração & Treinamento',
        document_count: 1,
        documents: [],
      },
    ],
  },
  {
    id: 'financeiro',
    slug: 'financeiro',
    name: 'Financeiro & Controladoria',
    document_count: 1,
    categories: [
      {
        id: 'prestacao-contas',
        slug: 'prestacao-contas',
        name: 'Prestação de Contas & Reembolsos',
        document_count: 1,
        documents: [],
      },
    ],
  },
  {
    id: 'operacoes',
    slug: 'operacoes',
    name: 'Operações & Logística',
    document_count: 0,
    categories: [],
  },
];

export function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    isSidebarCollapsed,
    isMobileDrawerOpen,
    setMobileDrawerOpen,
    openSpotlight,
    openNewDoc,
  } = useShell();

  const { user, logout, switchUser } = useAuth();
  const {
    isAdmin,
    canCreateDocument,
    primaryRoleLabel,
    initials,
    departmentRolesSummary,
  } = usePermissions();

  const [isUserMenuOpen, setIsUserMenuOpen] = React.useState(false);
  const [switchableUsers, setSwitchableUsers] = React.useState<SwitchableUserBrief[]>([]);
  const [isSwitchingRole, setIsSwitchingRole] = React.useState(false);
  const userMenuContainerRef = React.useRef<HTMLDivElement | null>(null);

  // Estados de expansão dos nós da árvore (departamentos e categorias)
  const [expandedDepts, setExpandedDepts] = React.useState<Set<string>>(new Set());
  const [expandedCats, setExpandedCats] = React.useState<Set<string>>(new Set());
  const userHasManuallyInteractedRef = React.useRef(false);

  // Consulta real da árvore de navegação filtrada por RBAC
  const { data: navTree } = useNavigationTreeQuery();

  const effectiveTree = React.useMemo(() => {
    if (Array.isArray(navTree) && navTree.length > 0) {
      return navTree;
    }
    return FALLBACK_DEPARTMENTS;
  }, [navTree]);

  // Expande nós automaticamente na carga inicial dos dados, sem re-abrir se o usuário tiver recolhido manualmente
  React.useEffect(() => {
    if (!userHasManuallyInteractedRef.current && effectiveTree.length > 0) {
      const depts = new Set<string>();
      const cats = new Set<string>();
      effectiveTree.forEach((d) => {
        if (d.document_count > 0) {
          depts.add(d.slug);
          d.categories?.forEach((c) => {
            if (c.document_count > 0) {
              cats.add(`${d.slug}:${c.slug}`);
            }
          });
        }
      });
      setExpandedDepts(depts);
      setExpandedCats(cats);
    }
  }, [effectiveTree]);

  // Auto-expande o ramo ativo (departamento e categoria) baseado na rota atual do usuário
  React.useEffect(() => {
    const path = location.pathname;
    const docMatch = path.match(/^\/documents\/([^/]+)\/([^/]+)/);
    if (docMatch) {
      const deptSlug = docMatch[1];
      const docSlug = docMatch[2];
      setExpandedDepts((prev) => {
        if (prev.has(deptSlug)) return prev;
        const next = new Set(prev);
        next.add(deptSlug);
        return next;
      });
      const dept = effectiveTree.find((d) => d.slug === deptSlug);
      if (dept?.categories) {
        for (const cat of dept.categories) {
          if (cat.documents?.some((doc) => doc.slug.toLowerCase() === docSlug.toLowerCase())) {
            const catKey = `${deptSlug}:${cat.slug}`;
            setExpandedCats((prev) => {
              if (prev.has(catKey)) return prev;
              const next = new Set(prev);
              next.add(catKey);
              return next;
            });
            break;
          }
        }
      }
    } else {
      const catMatch = path.match(/^\/departments\/([^/]+)\/categories\/([^/]+)/);
      if (catMatch) {
        const deptSlug = catMatch[1];
        const catSlug = catMatch[2];
        setExpandedDepts((prev) => {
          if (prev.has(deptSlug)) return prev;
          const next = new Set(prev);
          next.add(deptSlug);
          return next;
        });
        const catKey = `${deptSlug}:${catSlug}`;
        setExpandedCats((prev) => {
          if (prev.has(catKey)) return prev;
          const next = new Set(prev);
          next.add(catKey);
          return next;
        });
      } else {
        const deptMatch = path.match(/^\/departments\/([^/]+)/);
        if (deptMatch) {
          const deptSlug = deptMatch[1];
          setExpandedDepts((prev) => {
            if (prev.has(deptSlug)) return prev;
            const next = new Set(prev);
            next.add(deptSlug);
            return next;
          });
        }
      }
    }
  }, [location.pathname, effectiveTree]);

  // Contagem total de documentos disponíveis
  const totalDocumentsCount = React.useMemo(() => {
    return effectiveTree.reduce((acc, d) => acc + (d.document_count ?? 0), 0);
  }, [effectiveTree]);

  const toggleDept = (slug: string, e: React.MouseEvent) => {
    e.stopPropagation();
    userHasManuallyInteractedRef.current = true;
    setExpandedDepts((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  };

  const toggleCat = (key: string, e: React.MouseEvent) => {
    e.stopPropagation();
    userHasManuallyInteractedRef.current = true;
    setExpandedCats((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // Permite desabilitar o simulador em produção estrita via VITE_DISABLE_ROLE_SIMULATION=true
  const isRoleSimulationAllowed =
    isAdmin && import.meta.env.VITE_DISABLE_ROLE_SIMULATION !== 'true';

  const { data: health, isLoading: isHealthLoading, isError: isHealthError } =
    useSystemHealthQuery();

  // Fecha automaticamente o drawer mobile e o menu de usuário ao navegar entre rotas
  React.useEffect(() => {
    setMobileDrawerOpen(false);
    setIsUserMenuOpen(false);
  }, [location.pathname, setMobileDrawerOpen]);

  // Fecha o drawer mobile ou o menu de sessão ao pressionar Escape
  React.useEffect(() => {
    if (!isMobileDrawerOpen && !isUserMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (isUserMenuOpen) {
          setIsUserMenuOpen(false);
        } else if (isMobileDrawerOpen) {
          setMobileDrawerOpen(false);
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isMobileDrawerOpen, isUserMenuOpen, setMobileDrawerOpen]);

  // Fecha o popover de sessão ao clicar fora
  React.useEffect(() => {
    if (!isUserMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        userMenuContainerRef.current &&
        !userMenuContainerRef.current.contains(event.target as Node)
      ) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isUserMenuOpen]);

  // Carrega a lista de usuários para simulação de papel quando um Administrador abre o menu
  React.useEffect(() => {
    if (!isUserMenuOpen || !isRoleSimulationAllowed) return;
    let active = true;
    fetchSwitchableUsersApi()
      .then((users) => {
        if (active) setSwitchableUsers(users);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isUserMenuOpen, isRoleSimulationAllowed]);

  const handleLogout = async () => {
    setIsUserMenuOpen(false);
    await logout();
    navigate('/login', { replace: true });
  };

  const handleSwitchUser = async (targetUsername: string) => {
    if (isSwitchingRole) return;
    setIsSwitchingRole(true);
    try {
      await switchUser(targetUsername);
      setIsUserMenuOpen(false);
    } finally {
      setIsSwitchingRole(false);
    }
  };

  const isCatalogRoot = location.pathname === '/';
  const isGovernance = location.pathname.startsWith('/governance');

  const sidebarContent = (
    <div className="flex h-full w-[260px] flex-col bg-surface-secondary text-ink select-none">
      {/* 1. Cabeçalho Institucional da Marca DS Conhecimento */}
      <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-border-default bg-white px-4">
        <Link
          to="/"
          title="Ir para o Acervo Corporativo"
          className="flex items-center gap-2.5 text-left focus-visible:outline-none"
        >
          <BrandSymbol size={30} />
          <div className="flex flex-col overflow-hidden">
            <div className="font-display text-[15px] font-medium leading-tight text-ink">
              <span className="font-extrabold">DS</span> Conhecimento
            </div>
            <div className="font-display text-[9.5px] font-semibold uppercase tracking-[0.12em] text-ink-secondary">
              DI-SANTINNI
            </div>
          </div>
        </Link>

        {/* Botão fechar exclusivo para viewport mobile/tablet */}
        <button
          type="button"
          aria-label="Fechar menu lateral"
          onClick={() => setMobileDrawerOpen(false)}
          className="rounded-md p-1 text-ink-secondary hover:bg-surface-secondary hover:text-ink lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 2. Slot Real de Perfil & Sessão Autenticada */}
      <div
        ref={userMenuContainerRef}
        className="relative border-b border-border-default bg-surface-secondary px-3 py-2"
      >
        <button
          type="button"
          onClick={() => setIsUserMenuOpen((prev) => !prev)}
          aria-expanded={isUserMenuOpen}
          aria-haspopup="menu"
          aria-label="Menu de sessão do usuário"
          data-testid="sidebar-session-slot"
          className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left transition-colors hover:bg-surface-tertiary"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border-default bg-white text-[11px] font-bold text-ink">
              {initials}
            </div>
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-xs font-semibold leading-tight text-ink">
                {user?.display_name ?? 'Sessão Corporativa'}
              </span>
              <span className="truncate text-[11px] leading-tight text-ink-secondary">
                {primaryRoleLabel}
              </span>
            </div>
          </div>
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform',
              isUserMenuOpen && 'rotate-180'
            )}
          />
        </button>

        {/* Popover de Sessão, Permissões e Alternância de Papel */}
        {isUserMenuOpen && user ? (
          <div
            role="menu"
            aria-label="Opções da sessão corporativa"
            className="absolute top-full right-3 left-3 z-40 mt-1 rounded-xl border border-border-default bg-white p-2 shadow-lg"
          >
            <div className="border-b border-border-subtle px-2.5 py-2">
              <div className="truncate text-xs font-bold text-ink">
                {user.display_name}
              </div>
              <div className="truncate text-[11px] text-ink-secondary">
                {user.email}
              </div>
              {departmentRolesSummary.length > 0 ? (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {departmentRolesSummary.map(({ department, roles }) => (
                    <span
                      key={department}
                      className="rounded bg-surface-secondary px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary"
                    >
                      {department}: {roles.join(', ')}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>

            {isAdmin ? (
              <div className="border-b border-border-subtle py-1">
                <Link
                  to="/governance"
                  role="menuitem"
                  onClick={() => setIsUserMenuOpen(false)}
                  className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-surface-secondary"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-ink-secondary" />
                  <span>Painel de Governança</span>
                </Link>
              </div>
            ) : null}

            {isRoleSimulationAllowed && switchableUsers.length > 0 ? (
              <div className="border-b border-border-subtle py-1.5">
                <div className="flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  <Users className="h-3 w-3" />
                  <span>Simular Papel (Admin)</span>
                </div>
                <div className="max-h-40 space-y-0.5 overflow-y-auto">
                  {switchableUsers.map((candidate) => (
                    <button
                      key={candidate.username}
                      type="button"
                      role="menuitem"
                      disabled={isSwitchingRole}
                      onClick={() => void handleSwitchUser(candidate.username)}
                      className={cn(
                        'flex w-full items-center justify-between rounded-md px-2.5 py-1 text-left text-xs transition-colors',
                        candidate.username === user.username
                          ? 'bg-surface-secondary font-semibold text-ink'
                          : 'text-ink-secondary hover:bg-surface-secondary hover:text-ink'
                      )}
                    >
                      <span className="truncate">{candidate.display_name}</span>
                      {candidate.username === user.username ? (
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="pt-1">
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleLogout()}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-semibold text-danger transition-colors hover:bg-danger-bg"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Encerrar Sessão</span>
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {/* 3. Ações Rápidas: Busca Spotlight (Ctrl+K) e Novo Procedimento */}
      <div className="flex flex-col gap-2 px-3 pt-2.5 pb-1.5">
        <div
          onClick={openSpotlight}
          className="relative w-full cursor-pointer group"
          title="Atalho: Ctrl+K ou clique para buscar"
        >
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted group-hover:text-brand" />
          <input
            type="text"
            readOnly
            aria-label="Buscar manuais (Ctrl+K)"
            placeholder="Buscar manuais... (Ctrl+K)"
            className="h-7 w-full cursor-pointer rounded-[5px] border border-border-default bg-white pr-2 pl-7 text-xs text-ink placeholder:text-ink-muted group-hover:border-brand focus:border-brand focus:outline-none"
          />
        </div>

        {canCreateDocument ? (
          <button
            type="button"
            onClick={openNewDoc}
            className="flex h-[30px] w-full items-center justify-center gap-1.5 rounded-md border border-border-strong bg-white text-xs font-semibold text-ink transition-colors hover:bg-surface-tertiary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Novo Procedimento</span>
          </button>
        ) : null}
      </div>

      {/* 4. Navegação Principal & Árvore Hierárquica em Cascata */}
      <div className="flex-1 overflow-x-hidden overflow-y-auto px-2 py-2 ds-scrollbar">
        {/* Seção Geral */}
        <div className="mb-3">
          <div className="px-2 py-1 text-[10.5px] font-bold uppercase tracking-[0.06em] text-ink-muted">
            Geral
          </div>
          <ul className="space-y-0.5">
            <li>
              <Link
                to="/"
                className={cn(
                  'flex items-center justify-between rounded-[5px] px-2 py-1.5 text-[13px] transition-colors',
                  isCatalogRoot
                    ? 'bg-surface-tertiary font-semibold text-ink'
                    : 'text-ink hover:bg-surface-tertiary/60'
                )}
              >
                <span className="flex items-center gap-2 truncate">
                  <BookOpen className="h-3.5 w-3.5 shrink-0 text-ink-secondary" />
                  <span className="truncate">Todos os Manuais</span>
                </span>
                <span className="rounded-full bg-slate-900/5 px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary">
                  {totalDocumentsCount}
                </span>
              </Link>
            </li>
            {isAdmin ? (
              <li>
                <Link
                  to="/governance"
                  className={cn(
                    'flex items-center justify-between rounded-[5px] px-2 py-1.5 text-[13px] transition-colors',
                    isGovernance
                      ? 'bg-surface-tertiary font-semibold text-ink'
                      : 'text-ink hover:bg-surface-tertiary/60'
                  )}
                >
                  <span className="flex items-center gap-2 truncate">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-ink-secondary" />
                    <span className="truncate">Governança & Auditoria</span>
                  </span>
                </Link>
              </li>
            ) : null}
          </ul>
        </div>

        {/* Seção Departamentos & Sistemas Real da API */}
        <div>
          <div className="px-2 py-1 text-[10.5px] font-bold uppercase tracking-[0.06em] text-ink-muted">
            Departamentos &amp; Sistemas
          </div>
          <ul className="space-y-0.5" aria-label="Departamentos Corporativos">
            {effectiveTree.map((dept) => {
              const deptPath = `/departments/${dept.slug}`;
              const isDeptActive =
                location.pathname === deptPath ||
                location.pathname.startsWith(`/departments/${dept.slug}/`) ||
                location.pathname.startsWith(`/documents/${dept.slug}/`);
              const isExpanded = expandedDepts.has(dept.slug);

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
                        if (!isExpanded && dept.categories && dept.categories.length > 0) {
                          setExpandedDepts((prev) => new Set(prev).add(dept.slug));
                        }
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2 truncate"
                    >
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-ink-secondary" />
                      <span className="truncate">{dept.name}</span>
                    </Link>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        title={`${dept.document_count} ${dept.document_count === 1 ? 'procedimento' : 'procedimentos'}`}
                        className="rounded-full bg-slate-900/5 px-1.5 py-0.5 text-[11px] font-medium text-ink-muted"
                      >
                        {dept.document_count}
                      </span>
                      {dept.categories && dept.categories.length > 0 ? (
                        <button
                          type="button"
                          onClick={(e) => toggleDept(dept.slug, e)}
                          aria-label={isExpanded ? `Recolher ${dept.name}` : `Expandir ${dept.name}`}
                          title={isExpanded ? 'Recolher departamento' : 'Expandir departamento'}
                          className="flex h-6 w-6 items-center justify-center rounded p-1 text-ink-muted transition-colors hover:bg-slate-200/60 hover:text-ink focus-visible:outline-none"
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
                  {isExpanded && dept.categories && dept.categories.length > 0 ? (
                    <ul className="ml-3.5 space-y-0.5 border-l border-border-default pl-2">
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
                                  if (!isCatExpanded && cat.documents && cat.documents.length > 0) {
                                    setExpandedCats((prev) => new Set(prev).add(catKey));
                                  }
                                }}
                                className="flex min-w-0 flex-1 items-center gap-1.5 truncate"
                              >
                                <FolderKanban className="h-3 w-3 shrink-0 text-ink-muted" />
                                <span className="truncate">{cat.name}</span>
                              </Link>

                              <div className="flex shrink-0 items-center gap-1.5">
                                <span
                                  title={`${cat.document_count} ${cat.document_count === 1 ? 'procedimento' : 'procedimentos'}`}
                                  className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-slate-900/5 px-1.5 py-0.5 text-[10.5px] font-medium text-ink-muted"
                                >
                                  {cat.document_count}
                                </span>
                                {cat.documents && cat.documents.length > 0 ? (
                                  <button
                                    type="button"
                                    onClick={(e) => toggleCat(catKey, e)}
                                    aria-label={isCatExpanded ? `Recolher categoria ${cat.name}` : `Expandir categoria ${cat.name}`}
                                    title={isCatExpanded ? 'Recolher categoria' : 'Expandir categoria'}
                                    className="flex h-5 w-5 items-center justify-center rounded p-0.5 text-ink-muted transition-colors hover:bg-slate-200/60 hover:text-ink focus-visible:outline-none"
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
                            {isCatExpanded && cat.documents && cat.documents.length > 0 ? (
                              <ul className="ml-3 space-y-0.5 border-l border-border-subtle pl-2">
                                {cat.documents.map((doc) => {
                                  const docPath = `/documents/${dept.slug}/${doc.slug}`;
                                  const isDocActive =
                                    location.pathname === docPath ||
                                    location.pathname.startsWith(`${docPath}/`);

                                  return (
                                    <li key={doc.id}>
                                      <Link
                                        to={docPath}
                                        title={doc.title}
                                        className={cn(
                                          'flex items-center justify-between rounded-[4px] px-2 py-1 text-[11.5px] transition-colors',
                                          isDocActive
                                            ? 'bg-brand text-white font-semibold shadow-2xs'
                                            : 'text-ink-secondary hover:bg-surface-tertiary/60 hover:text-ink'
                                        )}
                                      >
                                        <span className="flex min-w-0 items-center gap-1.5 truncate">
                                          <FileText className="h-3 w-3 shrink-0 opacity-70" />
                                          <span className="truncate">{doc.title}</span>
                                        </span>
                                        <span
                                          className={cn(
                                            'ml-1 shrink-0 rounded px-1 font-mono text-[9.5px]',
                                            isDocActive
                                              ? 'bg-white/20 text-white'
                                              : 'bg-slate-900/5 text-ink-muted'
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
        </div>
      </div>

      {/* 5. Rodapé Institucional & Status de Conectividade com o FastAPI */}
      <div className="border-t border-border-default bg-surface-secondary px-4 py-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-ink">DS Conhecimento</div>
            <div className="text-[11px] text-ink-secondary">
              Di-Santinni S/A • Governança &amp; SOPs
            </div>
          </div>
          <div
            title={
              health?.status === 'healthy'
                ? `Backend FastAPI conectado (${health.database})`
                : isHealthError
                  ? 'Sem conexão com o backend FastAPI'
                  : 'Verificando conexão...'
            }
            className="flex items-center gap-1.5 rounded-full border border-border-default bg-white px-2 py-0.5 text-[10px] font-medium text-ink-secondary"
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                health?.status === 'healthy'
                  ? 'bg-emerald-600'
                  : isHealthLoading
                    ? 'bg-amber-500 animate-pulse'
                    : isHealthError
                      ? 'bg-red-600'
                      : 'bg-slate-400'
              )}
            />
            <span>
              {health?.status === 'healthy'
                ? 'API Online'
                : isHealthLoading
                  ? 'Sincronizando'
                  : 'API Offline'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Sidebar Desktop (>= 1024px) */}
      <aside
        aria-label="Navegação lateral corporativa"
        className={cn(
          'hidden h-screen shrink-0 border-r border-border-default bg-surface-secondary transition-all duration-150 lg:block',
          isSidebarCollapsed ? 'lg:w-0 lg:overflow-hidden lg:border-r-0' : 'lg:w-[260px]'
        )}
      >
        {sidebarContent}
      </aside>

      {/* Drawer Mobile / Tablet (< 1024px) */}
      {isMobileDrawerOpen ? (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navegação"
        >
          <div
            data-testid="mobile-sidebar-backdrop"
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-[260px] shrink-0 border-r border-border-default bg-surface-secondary shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      ) : null}
    </>
  );
}
