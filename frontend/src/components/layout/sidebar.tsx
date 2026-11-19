import * as React from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  BookOpen,
  Search,
  Plus,
  ShieldCheck,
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
import { CascadeTree } from '@/features/navigation/components/cascade-tree';
import { useToast } from '@/components/ui/toast';
import { getApiErrorMessage } from '@/lib/api-client';
import type { AuthUser, SwitchableUserBrief } from '@/features/auth/types/auth.types';
import type { HealthStatusResponse } from '@/features/shell/api/health-api';
import { cn } from '@/lib/utils';

interface SidebarInnerProps {
  variant: 'desktop' | 'mobile';
  userMenuContainerRef: React.RefObject<HTMLDivElement | null>;
  user: AuthUser | null;
  initials: string;
  primaryRoleLabel: string;
  departmentRolesSummary: Array<{ department: string; roles: string[] }>;
  isAdmin: boolean;
  canCreateDocument: boolean;
  isRoleSimulationAllowed: boolean;
  isUserMenuOpen: boolean;
  setIsUserMenuOpen: React.Dispatch<React.SetStateAction<boolean>>;
  switchableUsers: SwitchableUserBrief[];
  isSwitchingRole: boolean;
  handleSwitchUser: (username: string) => Promise<void>;
  handleLogout: () => Promise<void>;
  openSpotlight: () => void;
  openNewDoc: () => void;
  setMobileDrawerOpen: (open: boolean) => void;
  isCatalogRoot: boolean;
  isGovernance: boolean;
  totalDocumentsCount: number;
  health?: HealthStatusResponse;
  isHealthLoading: boolean;
  isHealthError: boolean;
}

function SidebarInner({
  variant,
  userMenuContainerRef,
  user,
  initials,
  primaryRoleLabel,
  departmentRolesSummary,
  isAdmin,
  canCreateDocument,
  isRoleSimulationAllowed,
  isUserMenuOpen,
  setIsUserMenuOpen,
  switchableUsers,
  isSwitchingRole,
  handleSwitchUser,
  handleLogout,
  openSpotlight,
  openNewDoc,
  setMobileDrawerOpen,
  isCatalogRoot,
  isGovernance,
  totalDocumentsCount,
  health,
  isHealthLoading,
  isHealthError,
}: SidebarInnerProps) {
  const cascadeIdPrefix = variant === 'mobile' ? 'mobile-' : '';

  return (
    <div className="flex h-full w-[260px] flex-col bg-surface-secondary text-ink select-none">
      {/* 1. Cabeçalho Institucional da Marca DS Conhecimento */}
      <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-border-default bg-surface-secondary px-4">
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
          data-testid={variant === 'desktop' ? 'sidebar-session-slot' : 'mobile-sidebar-session-slot'}
          className="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left transition-colors hover:bg-surface-tertiary"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-border-default bg-surface text-[11px] font-bold text-ink">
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
            className="absolute top-full right-3 left-3 z-40 mt-1 rounded-xl border border-border-default bg-surface-elevated p-2 shadow-lg"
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
                        <Check className="h-3.5 w-3.5 shrink-0 text-success" />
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
        <button
          type="button"
          onClick={openSpotlight}
          aria-label="Buscar manuais (Ctrl+K)"
          title="Atalho: Ctrl+K ou clique para buscar"
          className="group relative flex h-7 w-full items-center rounded-[5px] border border-border-default bg-surface pr-2 pl-7 text-left text-xs text-ink-muted transition-colors hover:border-brand focus-visible:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
        >
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted group-hover:text-brand" />
          <span className="truncate">Buscar manuais... (Ctrl+K)</span>
        </button>

        {canCreateDocument ? (
          <button
            type="button"
            onClick={openNewDoc}
            className="flex h-[30px] w-full items-center justify-center gap-1.5 rounded-md border border-border-strong bg-surface text-xs font-semibold text-ink transition-colors hover:bg-surface-tertiary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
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
                <span className="rounded-full bg-surface-tertiary px-1.5 py-0.5 text-[11px] font-medium text-ink-secondary">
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
        <CascadeTree idPrefix={cascadeIdPrefix} />
      </div>

      {/* 5. Rodapé Institucional & Status de Conectividade com o FastAPI */}
      <div className="flex h-[52px] shrink-0 items-center border-t border-border-default bg-surface-secondary px-4">
        <div className="flex w-full items-center justify-between">
          <div>
            <div className="text-xs font-bold text-ink">DS Conhecimento</div>
          </div>
          <div
            title={
              health?.status === 'healthy'
                ? `Backend FastAPI conectado (${health.database})`
                : isHealthError
                  ? 'Sem conexão com o backend FastAPI'
                  : 'Verificando conexão...'
            }
            className="flex items-center gap-1.5 rounded-full border border-border-default bg-surface px-2 py-0.5 text-[10px] font-medium text-ink-secondary"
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
                      : 'bg-ink-muted'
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
}

export function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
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
  const desktopUserMenuRef = React.useRef<HTMLDivElement | null>(null);
  const mobileUserMenuRef = React.useRef<HTMLDivElement | null>(null);

  // Consulta real da árvore de navegação filtrada por RBAC (deduplicada pelo TanStack Query)
  const { data: navTree } = useNavigationTreeQuery();

  // Contagem total de documentos disponíveis
  const totalDocumentsCount = React.useMemo(() => {
    if (!Array.isArray(navTree)) return 0;
    return navTree.reduce((acc, d) => acc + (d.document_count ?? 0), 0);
  }, [navTree]);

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

  // Fecha o popover de sessão ao clicar fora (considerando refs independentes de desktop e mobile)
  React.useEffect(() => {
    if (!isUserMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      const inDesktop = desktopUserMenuRef.current?.contains(target) ?? false;
      const inMobile = mobileUserMenuRef.current?.contains(target) ?? false;
      if (!inDesktop && !inMobile) {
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
    } catch (err) {
      toast.error(
        'Falha ao alternar perfil',
        getApiErrorMessage(err, 'Falha ao alternar perfil.')
      );
    } finally {
      setIsSwitchingRole(false);
    }
  };

  const isCatalogRoot = location.pathname === '/';
  const isGovernance = location.pathname.startsWith('/governance');

  const sharedInnerProps = {
    user,
    initials,
    primaryRoleLabel,
    departmentRolesSummary,
    isAdmin,
    canCreateDocument,
    isRoleSimulationAllowed,
    isUserMenuOpen,
    setIsUserMenuOpen,
    switchableUsers,
    isSwitchingRole,
    handleSwitchUser,
    handleLogout,
    openSpotlight,
    openNewDoc,
    setMobileDrawerOpen,
    isCatalogRoot,
    isGovernance,
    totalDocumentsCount,
    health,
    isHealthLoading,
    isHealthError,
  };

  return (
    <>
      {/* Sidebar Desktop (>= 1024px) */}
      <aside
        aria-label="Navegação lateral corporativa"
        className={cn(
          'hidden h-full shrink-0 border-r border-border-default bg-surface-secondary transition-all duration-150 lg:block',
          isSidebarCollapsed ? 'lg:w-0 lg:overflow-hidden lg:border-r-0' : 'lg:w-[260px]'
        )}
      >
        <SidebarInner
          {...sharedInnerProps}
          variant="desktop"
          userMenuContainerRef={desktopUserMenuRef}
        />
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
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-[260px] shrink-0 border-r border-border-default bg-surface-secondary shadow-xl">
            <SidebarInner
              {...sharedInnerProps}
              variant="mobile"
              userMenuContainerRef={mobileUserMenuRef}
            />
          </aside>
        </div>
      ) : null}
    </>
  );
}
