import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ShieldCheck,
  Users,
  FileSpreadsheet,
  CheckCircle,
  XCircle,
  Download,
  RefreshCw,
  Search,
  UserPlus,
  Pencil,
  Building2,
  FolderTree,
  Plus,
  Trash2,
  Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  LoadingState,
  ErrorState,
} from '@/components/layout/state-views';
import { useToast } from '@/components/ui/toast';
import { apiClient, getApiErrorMessage } from '@/lib/api-client';
import {
  fetchAdminUsersApi,
  updateAdminUserStatusApi,
  fetchAuditLogsApi,
  fetchAdminDepartmentsApi,
  fetchAdminCategoriesApi,
  deleteAdminCategoryApi,
  type AdminUserItem,
  type AdminDepartmentItem,
  type AdminCategoryItem,
} from '@/features/governance/api/governance-api';
import { AdminUserDialog } from '@/features/governance/components/admin-user-dialog';
import {
  AdminDepartmentDialog,
  AdminCategoryDialog,
} from '@/features/governance/components/admin-structure-dialogs';

export function GovernancePage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [activeTab, setActiveTab] = React.useState<'users' | 'structure' | 'audit'>('users');
  const [userSearch, setUserSearch] = React.useState('');
  const [auditFilter, setAuditFilter] = React.useState('');

  const [isUserDialogOpen, setIsUserDialogOpen] = React.useState(false);
  const [userToEdit, setUserToEdit] = React.useState<AdminUserItem | null>(null);
  const [isDeptDialogOpen, setIsDeptDialogOpen] = React.useState(false);
  const [deptToEdit, setDeptToEdit] = React.useState<AdminDepartmentItem | null>(null);
  const [isCatDialogOpen, setIsCatDialogOpen] = React.useState(false);
  const [catToEdit, setCatToEdit] = React.useState<AdminCategoryItem | null>(null);
  const [catToDelete, setCatToDelete] = React.useState<AdminCategoryItem | null>(null);
  const [deletingCatId, setDeletingCatId] = React.useState<string | null>(null);
  const [togglingUserId, setTogglingUserId] = React.useState<number | string | null>(null);
  const [isExportingCsv, setIsExportingCsv] = React.useState(false);

  const handleOpenCreateModal = () => {
    setUserToEdit(null);
    setIsUserDialogOpen(true);
  };

  const handleOpenEditModal = (user: AdminUserItem) => {
    setUserToEdit(user);
    setIsUserDialogOpen(true);
  };

  // Usuários Administrativos
  const {
    data: users = [],
    isLoading: isUsersLoading,
    isError: isUsersError,
    refetch: refetchUsers,
  } = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: fetchAdminUsersApi,
    staleTime: 1000 * 60,
  });

  // Trilha de Auditoria
  const {
    data: auditData,
    isLoading: isAuditLoading,
    isError: isAuditError,
    refetch: refetchAudit,
  } = useQuery({
    queryKey: ['admin', 'audit-logs', auditFilter],
    queryFn: () => fetchAuditLogsApi(100, auditFilter || undefined),
    staleTime: 1000 * 30,
  });

  const auditLogs = auditData?.logs ?? [];

  const {
    data: adminDepartments = [],
    isLoading: isDeptsLoading,
    isError: isDeptsError,
    refetch: refetchDepts,
  } = useQuery({
    queryKey: ['admin', 'departments'],
    queryFn: fetchAdminDepartmentsApi,
    enabled: activeTab === 'structure',
    staleTime: 1000 * 30,
  });

  const {
    data: adminCategories = [],
    isLoading: isCatsLoading,
    isError: isCatsError,
    refetch: refetchCats,
  } = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: fetchAdminCategoriesApi,
    enabled: activeTab === 'structure',
    staleTime: 1000 * 30,
  });

  const handleStructureSaved = async () => {
    await Promise.all([
      refetchDepts(),
      refetchCats(),
      queryClient.invalidateQueries({ queryKey: ['navigation'] }),
      queryClient.invalidateQueries({ queryKey: ['departments'] }),
      queryClient.invalidateQueries({ queryKey: ['categories'] }),
    ]);
  };

  const handleConfirmDeleteCategory = async () => {
    if (!catToDelete || deletingCatId) return;
    const cat = catToDelete;
    setDeletingCatId(cat.id);
    try {
      await deleteAdminCategoryApi(cat.id);
      toast.success('Categoria removida', `"${cat.name}" foi excluída.`);
      setCatToDelete(null);
      await handleStructureSaved();
    } catch (err) {
      toast.error(
        'Não foi possível remover a categoria',
        getApiErrorMessage(err, 'Verifique se há documentos vinculados.')
      );
    } finally {
      setDeletingCatId(null);
    }
  };

  const handleToggleUserStatus = async (user: AdminUserItem) => {
    if (togglingUserId !== null) return;
    setTogglingUserId(user.id);
    try {
      await updateAdminUserStatusApi(user.id, !user.is_active);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      toast.success(
        user.is_active ? 'Colaborador desativado' : 'Colaborador reativado',
        `Status de ${user.display_name} atualizado com sucesso.`
      );
    } catch (err) {
      console.error(err);
      toast.error(
        'Falha ao alterar status do colaborador',
        getApiErrorMessage(err, 'Não foi possível atualizar o status do colaborador.')
      );
    } finally {
      setTogglingUserId(null);
    }
  };

  const handleExportAuditCsv = async () => {
    if (isExportingCsv) return;
    setIsExportingCsv(true);
    try {
      const blob = await apiClient.downloadBlob('/api/admin/audit/export/csv');
      const downloadUrl = window.URL.createObjectURL(blob);
      const anchor = window.document.createElement('a');
      anchor.href = downloadUrl;
      anchor.download = 'trilha-auditoria-ds.csv';
      window.document.body.appendChild(anchor);
      anchor.click();
      window.document.body.removeChild(anchor);
      window.URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      toast.error(
        'Falha ao exportar auditoria CSV',
        getApiErrorMessage(err, 'Não foi possível exportar a trilha de auditoria.')
      );
    } finally {
      setIsExportingCsv(false);
    }
  };

  const filteredUsers = React.useMemo(() => {
    if (!Array.isArray(users)) return [];
    if (!userSearch.trim()) return users;
    const q = userSearch.toLowerCase();
    return users.filter(
      (u) =>
        (u.display_name && u.display_name.toLowerCase().includes(q)) ||
        (u.username && u.username.toLowerCase().includes(q)) ||
        (u.email && u.email.toLowerCase().includes(q))
    );
  }, [users, userSearch]);

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 py-8 sm:px-6 lg:px-8 xl:px-10">
      {/* Cabeçalho da Governança */}
      <div className="mb-6 flex flex-col justify-between gap-4 border-b border-border-default pb-5 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            <ShieldCheck className="h-4 w-4 text-success" />
            <span>Módulo Administrativo &amp; Conformidade</span>
          </div>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-ink">
            Governança Corporativa &amp; Auditoria
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Gestão de papéis RBAC, status de colaboradores e trilha imutável de eventos normativos Di-Santinni.
          </p>
        </div>

        {/* Abas Superiores */}
        <div className="flex items-center gap-1 rounded-xl border border-border-default bg-surface-secondary p-1">
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              activeTab === 'users'
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Colaboradores &amp; Papéis</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('structure')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              activeTab === 'structure'
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Departamentos &amp; Categorias</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              activeTab === 'audit'
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-secondary hover:text-ink'
            }`}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Trilha de Auditoria</span>
          </button>
        </div>
      </div>

      {activeTab === 'users' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
              <Input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Filtrar colaboradores..."
                className="h-8 pl-8 text-xs"
              />
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void refetchUsers()}
                className="gap-1.5 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Atualizar Lista</span>
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleOpenCreateModal}
                className="gap-1.5 bg-brand text-xs font-semibold text-brand-fg hover:bg-brand-hover shadow-xs"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Novo Colaborador</span>
              </Button>
            </div>
          </div>

          {isUsersLoading ? (
            <LoadingState title="Carregando colaboradores e permissões corporativas..." />
          ) : isUsersError ? (
            <ErrorState
              title="Erro ao carregar colaboradores"
              message="Apenas Administradores corporativos possuem acesso a esta listagem."
              onRetry={() => void refetchUsers()}
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border-default bg-surface shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-border-default bg-surface-secondary text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                  <tr>
                    <th className="px-4 py-3">Colaborador</th>
                    <th className="px-4 py-3">E-mail</th>
                    <th className="px-4 py-3">Papel Global</th>
                    <th className="px-4 py-3">Departamentos</th>
                    <th className="px-4 py-3 text-center">Status</th>
                    <th className="px-4 py-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-ink-muted">
                        Nenhum colaborador encontrado com os critérios de filtro.
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-surface-secondary/50">
                        <td className="px-4 py-3 font-semibold text-ink">
                          <div>{u.display_name}</div>
                          <div className="font-mono text-[10px] text-ink-muted">@{u.username}</div>
                        </td>
                        <td className="px-4 py-3 text-ink-secondary">{u.email || '-'}</td>
                        <td className="px-4 py-3">
                          {u.is_admin ? (
                            <span className="rounded bg-surface-tertiary px-2 py-0.5 font-semibold text-brand">
                              Administrador
                            </span>
                          ) : (
                            <span className="rounded bg-surface-secondary px-2 py-0.5 text-ink-secondary">
                              {Array.isArray(u.global_roles) && u.global_roles.length > 0
                                ? u.global_roles.join(', ')
                                : 'Colaborador'}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-ink-secondary">
                          {Array.isArray(u.departments) && u.departments.length > 0
                            ? u.departments.join(', ')
                            : 'Acesso Geral'}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {u.is_active ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-success">
                              <CheckCircle className="h-3 w-3" /> Ativo
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-semibold text-danger">
                              <XCircle className="h-3 w-3" /> Inativo
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleOpenEditModal(u)}
                              className="h-6 gap-1 px-2 text-[11px] font-medium text-ink hover:bg-surface-secondary"
                            >
                              <Pencil className="h-3 w-3 text-ink-secondary" />
                              <span>Editar</span>
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={togglingUserId === u.id}
                              onClick={() => void handleToggleUserStatus(u)}
                              className={`h-6 px-2 text-[11px] font-medium ${
                                u.is_active
                                  ? 'text-danger hover:bg-danger-bg'
                                  : 'text-success hover:bg-success-bg'
                              }`}
                            >
                              {togglingUserId === u.id
                                ? 'Atualizando...'
                                : u.is_active
                                  ? 'Desativar'
                                  : 'Reativar'}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ) : activeTab === 'structure' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-brand" />
                <h2 className="text-sm font-bold text-ink">Departamentos</h2>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setDeptToEdit(null);
                  setIsDeptDialogOpen(true);
                }}
                className="gap-1.5 bg-brand text-xs font-semibold text-brand-fg hover:bg-brand-hover"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Novo Departamento</span>
              </Button>
            </div>
            {isDeptsLoading ? (
              <LoadingState title="Carregando departamentos..." />
            ) : isDeptsError ? (
              <ErrorState
                title="Erro ao carregar departamentos"
                message="Não foi possível consultar a lista de departamentos corporativos."
                onRetry={() => void refetchDepts()}
              />
            ) : (
              <div className="divide-y divide-border-subtle">
                {adminDepartments.map((dept) => (
                  <div
                    key={dept.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold text-ink">
                          {dept.name}
                        </span>
                        {!dept.is_active ? (
                          <span className="rounded bg-surface-tertiary px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                            Inativo
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[11px] text-ink-muted">
                        /{dept.slug} · {dept.document_count} manual(is) · {dept.category_count} categoria(s)
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={`Editar departamento ${dept.name}`}
                      title={`Editar departamento ${dept.name}`}
                      onClick={() => {
                        setDeptToEdit(dept);
                        setIsDeptDialogOpen(true);
                      }}
                      className="h-7 px-2 text-xs"
                    >
                      <Pencil className="h-3 w-3" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3 rounded-xl border border-border-default bg-surface p-4 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FolderTree className="h-4 w-4 text-brand" />
                <h2 className="text-sm font-bold text-ink">Categorias</h2>
              </div>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setCatToEdit(null);
                  setIsCatDialogOpen(true);
                }}
                className="gap-1.5 bg-brand text-xs font-semibold text-brand-fg hover:bg-brand-hover"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nova Categoria</span>
              </Button>
            </div>
            {isCatsLoading ? (
              <LoadingState title="Carregando categorias..." />
            ) : isCatsError ? (
              <ErrorState
                title="Erro ao carregar categorias"
                message="Não foi possível consultar a lista de categorias cadastradas."
                onRetry={() => void refetchCats()}
              />
            ) : (
              <div className="divide-y divide-border-subtle">
                {adminCategories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <span className="block truncate text-xs font-semibold text-ink">
                        {cat.name}
                      </span>
                      <p className="text-[11px] text-ink-muted">
                        {cat.department_name} · /{cat.slug} · {cat.document_count} manual(is)
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        aria-label={`Editar categoria ${cat.name}`}
                        title={`Editar categoria ${cat.name}`}
                        onClick={() => {
                          setCatToEdit(cat);
                          setIsCatDialogOpen(true);
                        }}
                        className="h-7 px-2 text-xs"
                      >
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={deletingCatId === cat.id}
                        onClick={() => setCatToDelete(cat)}
                        className="h-7 px-2 text-xs text-danger hover:text-danger"
                        aria-label={`Excluir categoria ${cat.name}`}
                        title={`Excluir categoria ${cat.name}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-ink-muted">Ação:</span>
              <Select
                value={auditFilter}
                onChange={setAuditFilter}
                options={[
                  { value: '', label: 'Todas as Ações' },
                  { value: 'auth.login', label: 'Login (auth.login)' },
                  { value: 'auth.logout', label: 'Logout (auth.logout)' },
                  { value: 'auth.switch_user', label: 'Troca de Usuário (auth.switch_user)' },
                  { value: 'DOCUMENT_CREATE', label: 'Documento Criado' },
                  { value: 'DOCUMENT_EDIT', label: 'Rascunho Salvo' },
                  { value: 'DOCUMENT_IMPORT_DOCX', label: 'Importação DOCX' },
                  { value: 'DOCUMENT_EXPORT_PDF', label: 'PDF Exportado' },
                ]}
                className="w-56"
              />
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isExportingCsv}
                onClick={() => void handleExportAuditCsv()}
                className="gap-1.5 text-xs font-semibold"
              >
                {isExportingCsv ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>{isExportingCsv ? 'Exportando CSV...' : 'Exportar CSV Oficial'}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void refetchAudit()}
                className="gap-1.5 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Atualizar Trilha</span>
              </Button>
            </div>
          </div>

          {isAuditLoading ? (
            <LoadingState title="Carregando trilha auditável de eventos..." />
          ) : isAuditError ? (
            <ErrorState
              title="Erro ao carregar registros de auditoria"
              message="Acesso restrito à auditoria corporativa e administradores."
              onRetry={() => void refetchAudit()}
            />
          ) : (
            <div className="overflow-hidden rounded-2xl border border-border-default bg-surface shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-border-default bg-surface-secondary text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
                  <tr>
                    <th className="px-4 py-3">Data e Hora</th>
                    <th className="px-4 py-3">Responsável</th>
                    <th className="px-4 py-3">Ação</th>
                    <th className="px-4 py-3">Detalhes</th>
                    <th className="px-4 py-3 text-right">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-ink-muted">
                        Nenhum registro de auditoria encontrado.
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-surface-secondary/50">
                        <td className="px-4 py-3 font-mono text-[11px] text-ink-secondary whitespace-nowrap">
                          {log.created_at || '-'}
                        </td>
                        <td className="px-4 py-3 font-semibold text-ink">{log.actor}</td>
                        <td className="px-4 py-3">
                          <span className="rounded bg-surface-tertiary px-2 py-0.5 font-mono text-[10px] text-ink">
                            {log.action}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-ink-secondary font-mono text-[11px] max-w-md truncate">
                          {typeof log.details === 'object' && log.details !== null
                            ? JSON.stringify(log.details)
                            : String(log.details || '-')}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[10px] text-ink-muted">
                          {log.ip_address || '127.0.0.1'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal de Criação / Edição de Colaborador */}
      <AdminUserDialog
        isOpen={isUserDialogOpen}
        onClose={() => setIsUserDialogOpen(false)}
        userToEdit={userToEdit}
        onSuccess={() => void refetchUsers()}
      />

      <AdminDepartmentDialog
        open={isDeptDialogOpen}
        department={deptToEdit}
        onClose={() => setIsDeptDialogOpen(false)}
        onSaved={handleStructureSaved}
      />

      <AdminCategoryDialog
        open={isCatDialogOpen}
        category={catToEdit}
        departments={adminDepartments}
        onClose={() => setIsCatDialogOpen(false)}
        onSaved={handleStructureSaved}
      />

      <Dialog
        open={catToDelete !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && deletingCatId === null) {
            setCatToDelete(null);
          }
        }}
        title="Excluir categoria"
        description={
          catToDelete
            ? `Confirme a remoção da categoria "${catToDelete.name}".`
            : undefined
        }
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={deletingCatId !== null}
              onClick={() => setCatToDelete(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={deletingCatId !== null}
              onClick={() => void handleConfirmDeleteCategory()}
            >
              {deletingCatId !== null ? 'Excluindo...' : 'Confirmar Exclusão'}
            </Button>
          </>
        }
      >
        {catToDelete ? (
          <div className="space-y-2 text-xs text-ink-secondary">
            <p>
              Você está prestes a excluir permanentemente a categoria{' '}
              <strong className="text-ink">{catToDelete.name}</strong> ({catToDelete.department_name}).
            </p>
            {catToDelete.document_count > 0 ? (
              <p className="rounded-lg border border-danger-border bg-danger-bg px-3 py-2 font-medium text-danger">
                Esta categoria possui {catToDelete.document_count} manual(is) vinculado(s) e só poderá ser removida após desvinculá-los.
              </p>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
