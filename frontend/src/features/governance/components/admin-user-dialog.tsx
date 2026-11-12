import * as React from 'react';
import { X, UserPlus, UserCog, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDepartmentsQuery } from '@/features/departments/api/departments-api';
import {
  createAdminUserApi,
  updateAdminUserApi,
  type AdminUserItem,
} from '@/features/governance/api/governance-api';

const DEFAULT_DEPARTMENTS = [
  'Tecnologia da Informação',
  'Recursos Humanos',
  'Financeiro & Controladoria',
  'Operações & Logística',
];

const GLOBAL_ROLES = [
  { value: 'Leitor', label: 'Leitor (Apenas Consulta)' },
  { value: 'Editor', label: 'Editor (Cria e Edita Rascunhos)' },
  { value: 'Revisor', label: 'Revisor (Revisa Conteúdo)' },
  { value: 'Aprovador', label: 'Aprovador (Homologa e Publica)' },
  { value: 'Administrador', label: 'Administrador Pleno' },
];

const DEPT_ROLES = [
  { value: 'Leitor', label: 'Leitor' },
  { value: 'Editor', label: 'Editor' },
  { value: 'Revisor', label: 'Revisor' },
  { value: 'Aprovador', label: 'Aprovador' },
];

export interface AdminUserDialogProps {
  isOpen: boolean;
  onClose: () => void;
  userToEdit?: AdminUserItem | null;
  onSuccess: () => void;
}

export function AdminUserDialog({
  isOpen,
  onClose,
  userToEdit,
  onSuccess,
}: AdminUserDialogProps) {
  const isEditing = Boolean(userToEdit);
  const { data: deptData } = useDepartmentsQuery();

  const availableDepartments = React.useMemo(() => {
    if (deptData && deptData.length > 0) {
      return deptData.map((d) => d.name);
    }
    return DEFAULT_DEPARTMENTS;
  }, [deptData]);

  const [username, setUsername] = React.useState('');
  const [displayName, setDisplayName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [isAdmin, setIsAdmin] = React.useState(false);
  const [isActive, setIsActive] = React.useState(true);
  const [globalRole, setGlobalRole] = React.useState('Leitor');
  const [deptRole, setDeptRole] = React.useState('Leitor');
  const [selectedDepts, setSelectedDepts] = React.useState<string[]>([]);

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Preenche dados ao abrir para criação ou edição
  React.useEffect(() => {
    if (!isOpen) return;

    setErrorMessage(null);
    if (userToEdit) {
      setUsername(userToEdit.username || '');
      setDisplayName(userToEdit.display_name || '');
      setEmail(userToEdit.email || '');
      setPassword('');
      setIsAdmin(Boolean(userToEdit.is_admin));
      setIsActive(Boolean(userToEdit.is_active));

      const primaryGlobalRole =
        Array.isArray(userToEdit.global_roles) && userToEdit.global_roles.length > 0
          ? userToEdit.global_roles[0]
          : userToEdit.is_admin
            ? 'Administrador'
            : 'Leitor';
      setGlobalRole(primaryGlobalRole);

      // Departamentos vinculados
      const userDepts = Array.isArray(userToEdit.departments) ? userToEdit.departments : [];
      setSelectedDepts(userDepts);

      // Papel departamental inferido
      const firstDeptRole = userToEdit.department_roles
        ? Object.values(userToEdit.department_roles)[0]
        : null;
      if (Array.isArray(firstDeptRole) && firstDeptRole.length > 0) {
        setDeptRole(firstDeptRole[0]);
      } else if (typeof firstDeptRole === 'string') {
        setDeptRole(firstDeptRole);
      } else {
        setDeptRole('Leitor');
      }
    } else {
      // Novo Colaborador
      setUsername('');
      setDisplayName('');
      setEmail('');
      setPassword('');
      setIsAdmin(false);
      setIsActive(true);
      setGlobalRole('Leitor');
      setDeptRole('Leitor');
      setSelectedDepts([]);
    }
  }, [isOpen, userToEdit]);

  if (!isOpen) return null;

  const toggleDepartment = (deptName: string) => {
    setSelectedDepts((prev) =>
      prev.includes(deptName) ? prev.filter((d) => d !== deptName) : [...prev, deptName]
    );
  };

  const handleAdminCheckboxChange = (checked: boolean) => {
    setIsAdmin(checked);
    if (checked) {
      setGlobalRole('Administrador');
    } else if (globalRole === 'Administrador') {
      setGlobalRole('Leitor');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!displayName.trim()) {
      setErrorMessage('O nome completo do colaborador é obrigatório.');
      return;
    }

    if (!isEditing) {
      if (!username.trim()) {
        setErrorMessage('O nome de usuário (@login) é obrigatório.');
        return;
      }
      if (!password || password.length < 6) {
        setErrorMessage('A senha de acesso provisória deve conter no mínimo 6 caracteres.');
        return;
      }
    } else if (password && password.length < 6) {
      setErrorMessage('Caso deseje redefinir a senha, utilize no mínimo 6 caracteres.');
      return;
    }

    const deptRolesMap: Record<string, string> = {};
    selectedDepts.forEach((dept) => {
      deptRolesMap[dept] = deptRole;
    });

    setIsSubmitting(true);
    try {
      if (isEditing && userToEdit) {
        const payload = {
          display_name: displayName.trim(),
          email: email.trim() || undefined,
          password: password.trim() ? password.trim() : undefined,
          is_admin: isAdmin,
          is_active: isActive,
          global_role: globalRole,
          departments: selectedDepts,
          department_roles: deptRolesMap,
        };
        await updateAdminUserApi(userToEdit.id, payload);
      } else {
        const payload = {
          username: username.trim().toLowerCase(),
          display_name: displayName.trim(),
          email: email.trim() || undefined,
          password: password.trim(),
          is_admin: isAdmin,
          is_active: isActive,
          global_role: globalRole,
          departments: selectedDepts,
          department_roles: deptRolesMap,
        };
        await createAdminUserApi(payload);
      }

      onSuccess();
      onClose();
    } catch (err: any) {
      console.error(err);
      const detail = err?.response?.data?.detail || err?.message || 'Falha ao salvar colaborador.';
      setErrorMessage(typeof detail === 'string' ? detail : JSON.stringify(detail));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-user-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="flex w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-border-default bg-white shadow-2xl animate-in fade-in zoom-in-95 duration-150 max-h-[90vh]">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-border-default px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-white">
              {isEditing ? <UserCog className="h-5 w-5" /> : <UserPlus className="h-5 w-5" />}
            </div>
            <div>
              <h2 id="admin-user-modal-title" className="text-base font-bold text-ink">
                {isEditing ? 'Editar Colaborador' : 'Novo Colaborador'}
              </h2>
              <p className="text-xs text-ink-secondary">
                {isEditing
                  ? `Atualize papéis, acessos e credenciais de @${userToEdit?.username}`
                  : 'Cadastre um novo usuário com credenciais e permissões corporativas'}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-md p-1.5 text-ink-muted hover:bg-surface-secondary hover:text-ink disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Formulário com rolagem interna */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {errorMessage ? (
            <div className="rounded-lg border border-danger-border bg-danger-bg p-3 text-xs text-danger font-medium">
              {errorMessage}
            </div>
          ) : null}

          {/* Linha 1: Username & Nome Completo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Nome de Usuário (@login) *
              </label>
              <Input
                type="text"
                required={!isEditing}
                disabled={isEditing || isSubmitting}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="ex: rodrigo.silva"
                className="h-8 text-xs font-mono"
              />
              <span className="mt-1 block text-[10.5px] text-ink-muted">
                {isEditing
                  ? 'Identificador imutável da conta corporativa'
                  : 'Utilizado para login corporativo'}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1">
                Nome Completo *
              </label>
              <Input
                type="text"
                required
                disabled={isSubmitting}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="ex: Rodrigo Silva"
                className="h-8 text-xs"
              />
            </div>
          </div>

          {/* Linha 2: E-mail Corporativo */}
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              E-mail Corporativo
            </label>
            <Input
              type="email"
              disabled={isSubmitting}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ex: rodrigo.silva@disantinni.com.br"
              className="h-8 text-xs"
            />
          </div>

          {/* Linha 3: Senha de Acesso */}
          <div>
            <label className="block text-xs font-semibold text-ink mb-1">
              {isEditing ? 'Redefinir Senha (Opcional)' : 'Senha Provisória de Acesso *'}
            </label>
            <Input
              type="password"
              required={!isEditing}
              disabled={isSubmitting}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                isEditing
                  ? 'Deixe em branco para manter a senha atual'
                  : 'Mínimo de 6 caracteres'
              }
              className="h-8 text-xs"
            />
            {isEditing ? (
              <span className="mt-1 block text-[10.5px] text-ink-muted">
                Preencha somente se desejar alterar a senha do colaborador.
              </span>
            ) : null}
          </div>

          {/* Linha 4: Permissões Globais e Papéis */}
          <div className="rounded-xl border border-border-default bg-surface-secondary/40 p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-ink">Acesso Administrador Global</span>
                <p className="text-[11px] text-ink-secondary">
                  Permite gerenciar usuários, papéis e visualizar a trilha de auditoria
                </p>
              </div>
              <input
                type="checkbox"
                id="admin-form-is-admin"
                checked={isAdmin}
                disabled={isSubmitting}
                onChange={(e) => handleAdminCheckboxChange(e.target.checked)}
                className="h-4 w-4 rounded border-border-strong text-brand focus:ring-brand"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-border-subtle">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  Papel Global
                </label>
                <select
                  value={globalRole}
                  disabled={isAdmin || isSubmitting}
                  onChange={(e) => setGlobalRole(e.target.value)}
                  className="h-8 w-full rounded-md border border-border-default bg-white px-2.5 text-xs text-ink focus:outline-none disabled:bg-surface-secondary disabled:text-ink-muted"
                >
                  {GLOBAL_ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  Papel nos Departamentos
                </label>
                <select
                  value={deptRole}
                  disabled={isSubmitting}
                  onChange={(e) => setDeptRole(e.target.value)}
                  className="h-8 w-full rounded-md border border-border-default bg-white px-2.5 text-xs text-ink focus:outline-none"
                >
                  {DEPT_ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Linha 5: Departamentos Vinculados */}
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
              Departamentos Vinculados
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-border-default bg-white p-3">
              {availableDepartments.map((deptName) => {
                const checked = selectedDepts.includes(deptName);
                return (
                  <label
                    key={deptName}
                    className="flex items-center gap-2 text-xs text-ink cursor-pointer hover:text-brand"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={isSubmitting}
                      onChange={() => toggleDepartment(deptName)}
                      className="h-3.5 w-3.5 rounded border-border-strong text-brand focus:ring-brand"
                    />
                    <span className="truncate">{deptName}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Linha 6: Status Ativo */}
          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="admin-form-is-active"
              checked={isActive}
              disabled={isSubmitting}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-border-strong text-brand focus:ring-brand"
            />
            <label
              htmlFor="admin-form-is-active"
              className="text-xs font-medium text-ink cursor-pointer"
            >
              Conta de usuário ativa no sistema corporativo
            </label>
          </div>

          {/* Rodapé com Ações */}
          <div className="flex items-center justify-end gap-2 border-t border-border-default pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={onClose}
              className="text-xs"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isSubmitting}
              className="gap-1.5 bg-brand text-xs font-semibold text-white hover:bg-brand-hover"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Salvando...</span>
                </>
              ) : (
                <span>{isEditing ? 'Atualizar Colaborador' : 'Cadastrar Colaborador'}</span>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
