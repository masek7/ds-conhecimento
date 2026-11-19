import * as React from 'react';
import { Building2, FolderTree, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { getApiErrorMessage } from '@/lib/api-client';
import {
  createAdminDepartmentApi,
  updateAdminDepartmentApi,
  createAdminCategoryApi,
  updateAdminCategoryApi,
  type AdminDepartmentItem,
  type AdminCategoryItem,
} from '@/features/governance/api/governance-api';

interface AdminDepartmentDialogProps {
  open: boolean;
  department: AdminDepartmentItem | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function AdminDepartmentDialog({
  open,
  department,
  onClose,
  onSaved,
}: AdminDepartmentDialogProps) {
  const toast = useToast();
  const [name, setName] = React.useState('');
  const [slug, setSlug] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [isActive, setIsActive] = React.useState(true);
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setName(department?.name ?? '');
    setSlug(department?.slug ?? '');
    setDescription(department?.description ?? '');
    setIsActive(department?.is_active ?? true);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, department, onClose]);

  if (!open) return null;

  const isEditing = Boolean(department);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setIsSubmitting(true);
    try {
      if (isEditing && department) {
        await updateAdminDepartmentApi(department.id, {
          name: name.trim(),
          description: description.trim(),
          is_active: isActive,
        });
        toast.success('Departamento atualizado', `"${name.trim()}" salvo com sucesso.`);
      } else {
        await createAdminDepartmentApi({
          name: name.trim(),
          slug: slug.trim() || undefined,
          description: description.trim() || undefined,
          is_active: isActive,
        });
        toast.success('Departamento criado', `"${name.trim()}" adicionado ao acervo.`);
      }
      await onSaved();
      onClose();
    } catch (err) {
      toast.error(
        'Falha ao salvar departamento',
        getApiErrorMessage(err, 'Não foi possível salvar o departamento.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-dept-dialog-title"
    >
      <div className="flex w-full max-w-md flex-col rounded-2xl border border-border-default bg-surface-elevated shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-border-default px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/10 text-brand">
              <Building2 className="h-4 w-4" />
            </div>
            <h2 id="admin-dept-dialog-title" className="text-sm font-bold text-ink">
              {isEditing ? 'Editar Departamento' : 'Novo Departamento'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-secondary hover:text-ink"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 px-6 py-5">
          <div>
            <label htmlFor="dept-name" className="mb-1.5 block text-xs font-semibold text-ink">
              Nome do Departamento
            </label>
            <Input
              id="dept-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Logística e Distribuição"
              required
            />
          </div>

          {!isEditing ? (
            <div>
              <label htmlFor="dept-slug" className="mb-1.5 block text-xs font-semibold text-ink">
                Slug (opcional)
              </label>
              <Input
                id="dept-slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="Gerado automaticamente se vazio"
              />
            </div>
          ) : null}

          <div>
            <label htmlFor="dept-desc" className="mb-1.5 block text-xs font-semibold text-ink">
              Descrição
            </label>
            <Input
              id="dept-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Escopo e responsabilidades do setor"
            />
          </div>

          <div
            onClick={() => !isSubmitting && setIsActive((prev) => !prev)}
            className="flex cursor-pointer items-center gap-2 text-xs text-ink-secondary select-none"
          >
            <Checkbox
              id="admin-dept-is-active"
              checked={isActive}
              disabled={isSubmitting}
              ariaLabel="Departamento ativo na navegação"
              onCheckedChange={setIsActive}
            />
            <span>Departamento ativo na navegação</span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={isSubmitting || !name.trim()}>
              {isSubmitting ? 'Salvando...' : isEditing ? 'Salvar Alterações' : 'Criar Departamento'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface AdminCategoryDialogProps {
  open: boolean;
  category: AdminCategoryItem | null;
  departments: AdminDepartmentItem[];
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

export function AdminCategoryDialog({
  open,
  category,
  departments,
  onClose,
  onSaved,
}: AdminCategoryDialogProps) {
  const toast = useToast();
  const [name, setName] = React.useState('');
  const [slug, setSlug] = React.useState('');
  const [departmentId, setDepartmentId] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setName(category?.name ?? '');
    setSlug(category?.slug ?? '');
    setDepartmentId(category?.department_id ?? '');

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, category, onClose]);

  if (!open) return null;

  const isEditing = Boolean(category);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setIsSubmitting(true);
    try {
      if (isEditing && category) {
        await updateAdminCategoryApi(category.id, {
          name: name.trim(),
          department_id: departmentId || null,
        });
        toast.success('Categoria atualizada', `"${name.trim()}" salva com sucesso.`);
      } else {
        await createAdminCategoryApi({
          name: name.trim(),
          slug: slug.trim() || undefined,
          department_id: departmentId || null,
        });
        toast.success('Categoria criada', `"${name.trim()}" adicionada à estrutura.`);
      }
      await onSaved();
      onClose();
    } catch (err) {
      toast.error(
        'Falha ao salvar categoria',
        getApiErrorMessage(err, 'Não foi possível salvar a categoria.')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-cat-dialog-title"
    >
      <div className="flex w-full max-w-md flex-col rounded-2xl border border-border-default bg-surface-elevated shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-border-default px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand/10 text-brand">
              <FolderTree className="h-4 w-4" />
            </div>
            <h2 id="admin-cat-dialog-title" className="text-sm font-bold text-ink">
              {isEditing ? 'Editar Categoria' : 'Nova Categoria'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-secondary hover:text-ink"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 px-6 py-5">
          <div>
            <label htmlFor="cat-name" className="mb-1.5 block text-xs font-semibold text-ink">
              Nome da Categoria
            </label>
            <Input
              id="cat-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Procedimentos de Troca"
              required
            />
          </div>

          {!isEditing ? (
            <div>
              <label htmlFor="cat-slug" className="mb-1.5 block text-xs font-semibold text-ink">
                Slug (opcional)
              </label>
              <Input
                id="cat-slug"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="Gerado automaticamente se vazio"
              />
            </div>
          ) : null}

          <div>
            <label htmlFor="cat-dept" className="mb-1.5 block text-xs font-semibold text-ink">
              Departamento Vinculado
            </label>
            <Select
              id="cat-dept"
              value={departmentId}
              onChange={(val) => setDepartmentId(val)}
              options={[
                { value: '', label: 'Global (todos os departamentos)' },
                ...departments.map((d) => ({ value: d.id, label: d.name })),
              ]}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={isSubmitting || !name.trim()}>
              {isSubmitting ? 'Salvando...' : isEditing ? 'Salvar Alterações' : 'Criar Categoria'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
