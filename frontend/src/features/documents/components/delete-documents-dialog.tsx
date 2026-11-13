import * as React from 'react';
import { Trash2, AlertTriangle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { CatalogDocument } from '@/features/documents/api/documents-api';

interface DeleteDocumentsDialogProps {
  open: boolean;
  documents: CatalogDocument[];
  isDeleting?: boolean;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}

export function DeleteDocumentsDialog({
  open,
  documents,
  isDeleting = false,
  onConfirm,
  onClose,
}: DeleteDocumentsDialogProps) {
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isDeleting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isDeleting, onClose]);

  if (!open || documents.length === 0) return null;

  const previewDocs = documents.slice(0, 6);
  const remainingCount = documents.length - previewDocs.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-docs-dialog-title"
    >
      <div className="flex w-full max-w-md flex-col rounded-2xl border border-border-default bg-surface-elevated shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-border-default px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-danger-bg text-danger">
              <Trash2 className="h-4 w-4" />
            </div>
            <div>
              <h2 id="delete-docs-dialog-title" className="text-sm font-bold text-ink">
                Confirmar exclusão de manuais
              </h2>
              <p className="text-[11px] text-ink-muted">
                {documents.length} manual(is) selecionado(s)
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-secondary hover:text-ink disabled:opacity-40"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div className="rounded-xl border border-danger-border bg-danger-bg p-3 text-xs text-danger">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Ação permanente e irreversível</p>
                <p className="mt-1 opacity-90">
                  Todas as versões, comentários e anexos vinculados serão removidos. Manuais abertos em edição ou leitura por outros usuários serão bloqueados automaticamente.
                </p>
              </div>
            </div>
          </div>

          <ul className="max-h-44 space-y-1.5 overflow-y-auto rounded-xl border border-border-default bg-surface-secondary/60 p-3 text-xs">
            {previewDocs.map((doc) => (
              <li key={doc.id} className="flex items-center justify-between gap-2 text-ink">
                <span className="truncate font-medium">{doc.title}</span>
                <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                  /{doc.slug}
                </span>
              </li>
            ))}
            {remainingCount > 0 ? (
              <li className="pt-1 text-[11px] font-medium text-ink-muted">
                + {remainingCount} outro(s) manual(is)
              </li>
            ) : null}
          </ul>

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isDeleting}
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={isDeleting}
              onClick={() => void onConfirm()}
            >
              {isDeleting ? 'Excluindo...' : `Confirmar Exclusão (${documents.length})`}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
