import * as React from 'react';
import { X, UserPlus, UserCog, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, type SelectOption } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { useDepartmentsQuery } from '@/features/departments/api/departments-api';
import {
  createAdminUserApi,
  updateAdminUserApi,
  type AdminUserItem,
} from '@/features/governance/api/governance-api';
import { cn } from '@/lib/utils';
import { getApiErrorMessage } from '@/lib/api-client';

const DEFAULT_DEPARTMENTS = [
  'Tecnologia da Informação',
  'Recursos Humanos',
  'Financeiro & Controladoria',
  'Operações & Logística',
];

const GLOBAL_ROLES: SelectOption[] = [
  { value: 'Leitor', label: 'Leitor', badge: 'Apenas Leitura' },
  { value: 'Editor', label: 'Editor', badge: 'Cria, Edita e Publica' },
  { value: 'Administrador', label: 'Administrador', badge: 'Acesso Total' },
];

const DEPT_ROLES: SelectOption[] = [
  { value: 'Leitor', label: 'Leitor' },
  { value: 'Editor', label: 'Editor' },
];

function normalizeRole(role: string | undefined | null, isDeptRole = false): string {
  if (!role) return 'Leitor';
  if (role === 'Administrador') return isDeptRole ? 'Editor' : 'Administrador';
  if (
    role === 'Editor' ||
    role === 'Gestor de Departamento' ||
    role === 'Revisor' ||
    role === 'Aprovador'
  ) {
    return 'Editor';
  }
  return 'Leitor';
}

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
  const [hasChangedDeptRole, setHasChangedDeptRole] = React.useState(false);
  const [originalDeptRoles, setOriginalDeptRoles] = React.useState<Record<string, string>>({});
  const [selectedDepts, setSelectedDepts] = React.useState<string[]>([]);

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Preenche dados ao abrir para criação ou edição
  React.useEffect(() => {
    if (!isOpen) return;

    setErrorMessage(null);
    setHasChangedDeptRole(false);
    if (userToEdit) {
      setUsername(userToEdit.username || '');
      setDisplayName(userToEdit.display_name || '');
      setEmail(userToEdit.email || '');
      setPassword('');
      setIsAdmin(Boolean(userToEdit.is_admin));
      setIsActive(Boolean(userToEdit.is_active));

      const primaryGlobalRole =
        Array.isArray(userToEdit.global_roles) && userToEdit.global_roles.length > 0
          ? normalizeRole(userToEdit.global_roles[0])
          : userToEdit.is_admin
            ? 'Administrador'
            : 'Leitor';
      setGlobalRole(primaryGlobalRole);

      // Departamentos vinculados
      const userDepts = Array.isArray(userToEdit.departments) ? userToEdit.departments : [];
      setSelectedDepts(userDepts);

      // Preserva mapa de papéis por departamento quando existentes
      const normalizedMap: Record<string, string> = {};
      if (userToEdit.department_roles) {
        for (const [deptName, roles] of Object.entries(userToEdit.department_roles)) {
          if (Array.isArray(roles) && roles.length > 0) {
            normalizedMap[deptName] = normalizeRole(roles[0], true);
          } else if (typeof roles === 'string') {
            normalizedMap[deptName] = normalizeRole(roles, true);
          }
        }
      }
      setOriginalDeptRoles(normalizedMap);

      // Papel departamental inferido
      const firstDeptRole = Object.values(normalizedMap)[0];
      setDeptRole(firstDeptRole ?? 'Leitor');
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
      setOriginalDeptRoles({});
      setSelectedDepts([]);
    }
  }, [isOpen, userToEdit]);

  // Fecha o modal com tecla Escape quando não estiver enviando
  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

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

  const handleGlobalRoleChange = (val: string) => {
    setGlobalRole(val);
    setIsAdmin(val === 'Administrador');
  };

  const handleDeptRoleChange = (val: string) => {
    setDeptRole(val);
    setHasChangedDeptRole(true);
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
      if (!hasChangedDeptRole && originalDeptRoles[dept]) {
        deptRolesMap[dept] = originalDeptRoles[dept];
      } else {
        deptRolesMap[dept] = deptRole;
      }
    });

    setIsSubmitting(true);
    try {
      if (isEditing && userToEdit) {
        const payload = {
          display_name: displayName.trim(),
          email: email.trim(),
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
    } catch (err: unknown) {
      console.error(err);
      setErrorMessage(getApiErrorMessage(err, 'Falha ao salvar colaborador.'));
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
      <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border-default bg-surface-elevated shadow-2xl animate-in fade-in zoom-in-95 duration-150 max-h-[90vh]">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-border-default px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-brand-fg">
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
              <label className="block text-xs font-semibold text-ink mb-1.5">
                Nome de Usuário (@login) *
              </label>
              <Input
                type="text"
                required={!isEditing}
                disabled={isEditing || isSubmitting}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="ex: rodrigo.silva"
                className="font-mono"
              />
              <span className="mt-1 block text-[10.5px] text-ink-muted">
                {isEditing
                  ? 'Identificador imutável da conta corporativa'
                  : 'Utilizado para login corporativo'}
              </span>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink mb-1.5">
                Nome Completo *
              </label>
              <Input
                type="text"
                required
                disabled={isSubmitting}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="ex: Rodrigo Silva"
              />
            </div>
          </div>

          {/* Linha 2: E-mail Corporativo */}
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
              E-mail Corporativo
            </label>
            <Input
              type="email"
              disabled={isSubmitting}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ex: rodrigo.silva@disantinni.com.br"
            />
          </div>

          {/* Linha 3: Senha de Acesso */}
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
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
            />
            {isEditing ? (
              <span className="mt-1 block text-[10.5px] text-ink-muted">
                Preencha somente se desejar alterar a senha do colaborador.
              </span>
            ) : null}
          </div>

          {/* Linha 4: Permissões Globais e Papéis com Selects Customizados */}
          <div className="rounded-xl border border-border-default bg-surface-secondary/40 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold text-ink">Acesso Administrador Global</span>
                <p className="text-[11px] text-ink-secondary">
                  Permite gerenciar usuários, papéis e visualizar a trilha de auditoria
                </p>
              </div>
              <Checkbox
                id="admin-form-is-admin"
                checked={isAdmin}
                disabled={isSubmitting}
                ariaLabel="Acesso Administrador Global"
                onCheckedChange={handleAdminCheckboxChange}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-3 border-t border-border-subtle">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">
                  Papel Global
                </label>
                <Select
                  value={globalRole}
                  disabled={isSubmitting}
                  onChange={handleGlobalRoleChange}
                  options={GLOBAL_ROLES}
                  ariaLabel="Papel Global do Colaborador"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1.5">
                  Papel nos Departamentos
                </label>
                <Select
                  value={deptRole}
                  disabled={isSubmitting}
                  onChange={handleDeptRoleChange}
                  options={DEPT_ROLES}
                  ariaLabel="Papel Padrão nos Departamentos"
                />
              </div>
            </div>
          </div>

          {/* Linha 5: Departamentos Vinculados com Checkboxes Oficiais */}
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
              Departamentos Vinculados
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl border border-border-default bg-surface p-3 shadow-2xs">
              {availableDepartments.map((deptName) => {
                const checked = selectedDepts.includes(deptName);
                return (
                  <div
                    key={deptName}
                    onClick={() => !isSubmitting && toggleDepartment(deptName)}
                    className={cn(
                      'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs cursor-pointer transition-colors select-none',
                      checked
                        ? 'bg-surface-secondary/90 font-semibold text-ink shadow-2xs'
                        : 'text-ink-secondary hover:bg-surface-secondary/60 hover:text-ink'
                    )}
                  >
                    <Checkbox
                      checked={checked}
                      disabled={isSubmitting}
                      ariaLabel={`Vincular ao departamento ${deptName}`}
                      onCheckedChange={() => toggleDepartment(deptName)}
                    />
                    <span className="truncate">{deptName}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Linha 6: Status Ativo */}
          <div
            onClick={() => !isSubmitting && setIsActive(!isActive)}
            className="flex items-center gap-2.5 pt-1 cursor-pointer select-none"
          >
            <Checkbox
              id="admin-form-is-active"
              checked={isActive}
              disabled={isSubmitting}
              ariaLabel="Conta de usuário ativa no sistema"
              onCheckedChange={setIsActive}
            />
            <span className="text-xs font-medium text-ink">
              Conta de usuário ativa no sistema corporativo
            </span>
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
              className="gap-1.5 bg-brand text-xs font-semibold text-brand-fg hover:bg-brand-hover shadow-xs"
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
