import * as React from 'react';
import { FolderTree, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/select';
import {
  useDepartmentsQuery,
  useCategoriesQuery,
} from '@/features/departments/api/departments-api';
import {
  updateDocumentClassificationApi,
  type UpdateDocumentClassificationResponse,
} from '@/features/documents/api/documents-api';
import { getApiErrorMessage } from '@/lib/api-client';

interface ChangeClassificationDialogProps {
  open: boolean;
  documentId: string;
  documentTitle: string;
  currentDepartmentId: string;
  currentDepartmentSlug: string;
  currentCategoryId: string | null;
  onSuccess: (result: UpdateDocumentClassificationResponse) => void | Promise<void>;
  onClose: () => void;
}

export function ChangeClassificationDialog({
  open,
  documentId,
  documentTitle,
  currentDepartmentId,
  currentDepartmentSlug,
  currentCategoryId,
  onSuccess,
  onClose,
}: ChangeClassificationDialogProps) {
  const { data: rawDepartments } = useDepartmentsQuery();
  const departments = Array.isArray(rawDepartments) ? rawDepartments : [];
  const [selectedDeptId, setSelectedDeptId] = React.useState(currentDepartmentId);
  const [selectedCategoryId, setSelectedCategoryId] = React.useState(currentCategoryId ?? '');
  const [isSaving, setIsSaving] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setSelectedDeptId(currentDepartmentId);
    setSelectedCategoryId(currentCategoryId ?? '');
    setErrorMsg(null);
  }, [open, currentDepartmentId, currentCategoryId]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isSaving, onClose]);

  const selectedDeptSlug =
    departments.find((d) => d.id === selectedDeptId)?.slug ?? currentDepartmentSlug;
  const { data: rawCategories } = useCategoriesQuery(selectedDeptSlug || undefined);
  const categories = Array.isArray(rawCategories) ? rawCategories : [];

  const handleDeptChange = (newDeptId: string) => {
    setSelectedDeptId(newDeptId);
    setSelectedCategoryId('');
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeptId || isSaving) return;
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const res = await updateDocumentClassificationApi(documentId, {
        department_id: selectedDeptId,
        category_id: selectedCategoryId || null,
      });
      await onSuccess(res);
      onClose();
    } catch (err) {
      setErrorMsg(
        getApiErrorMessage(err, 'Não foi possível alterar o departamento e categoria.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (!open) return null;

  const deptOptions = (departments ?? []).map((dept) => ({
    value: dept.id,
    label: dept.name,
  }));

  const categoryOptions = [
    { value: '', label: 'Sem categoria / Geral' },
    ...(categories ?? []).map((cat) => ({
      value: cat.id,
      label: cat.name,
    })),
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-classification-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-border-default bg-surface-elevated shadow-2xl">
        <div className="flex items-center justify-between border-b border-border-default px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-tertiary text-ink">
              <FolderTree className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 id="change-classification-title" className="text-sm font-bold text-ink">
                Alterar Departamento e Categoria
              </h2>
              <p className="truncate text-[11px] text-ink-muted">{documentTitle}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-secondary hover:text-ink disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 px-6 py-5">
          {errorMsg ? (
            <div
              role="alert"
              className="rounded-xl border border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs font-medium text-danger"
            >
              {errorMsg}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-ink">Departamento *</label>
            <Select
              ariaLabel="Departamento do procedimento"
              value={selectedDeptId}
              onChange={handleDeptChange}
              disabled={isSaving || deptOptions.length === 0}
              options={deptOptions}
              placeholder="Selecione um departamento..."
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-ink">
              Categoria / Setor (Opcional)
            </label>
            <Select
              ariaLabel="Categoria ou setor do procedimento"
              value={selectedCategoryId}
              onChange={(val) => {
                setSelectedCategoryId(val);
                setErrorMsg(null);
              }}
              disabled={isSaving}
              options={categoryOptions}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSaving}
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSaving || !selectedDeptId}
            >
              {isSaving ? 'Salvando...' : 'Salvar Alterações'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
