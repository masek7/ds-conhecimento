import * as React from 'react';
import { AlertTriangle, RefreshCw, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface StaleDraftDialogProps {
  open: boolean;
  baseVersionNumber?: number | null;
  latestPublishedVersionNumber?: number | null;
  isSubmitting?: boolean;
  onUpdateToLatest: () => void | Promise<void>;
  onDeleteDraft: () => void | Promise<void>;
  onClose: () => void;
}

export function StaleDraftDialog({
  open,
  baseVersionNumber,
  latestPublishedVersionNumber,
  isSubmitting = false,
  onUpdateToLatest,
  onDeleteDraft,
  onClose,
}: StaleDraftDialogProps) {
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stale-draft-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl border border-border-default bg-surface-elevated shadow-2xl">
        <div className="flex items-center justify-between border-b border-border-default px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-warning-bg text-warning">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <h2 id="stale-draft-dialog-title" className="text-sm font-bold text-ink">
                Versão mais recente disponível
              </h2>
              <p className="text-[11px] text-ink-muted">
                Rascunho baseado na v{baseVersionNumber ?? '?'} • Vigente atual: v
                {latestPublishedVersionNumber ?? '?'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-secondary hover:text-ink disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          <div className="rounded-xl border border-amber-200 bg-warning-bg p-3.5 text-xs text-warning dark:border-amber-500/30">
            <p className="font-semibold">Este rascunho está desatualizado</p>
            <p className="mt-1 opacity-90">
              Este rascunho foi criado a partir da versão{' '}
              <strong>v{baseVersionNumber ?? '?'}</strong>, mas já existe uma versão publicada mais
              recente (<strong>v{latestPublishedVersionNumber ?? '?'}</strong>). Para evitar
              sobrescrever alterações publicadas, escolha como deseja prosseguir:
            </p>
          </div>

          <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-end">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={isSubmitting}
              onClick={() => void onDeleteDraft()}
              className="gap-1.5"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Excluir rascunho</span>
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={isSubmitting}
              onClick={() => void onUpdateToLatest()}
              className="gap-1.5"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>
                Atualizar rascunho para v{latestPublishedVersionNumber ?? 'mais recente'}
              </span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
