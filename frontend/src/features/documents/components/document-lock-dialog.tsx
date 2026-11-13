import * as React from 'react';
import { Lock, Clock, Users, X, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { DocumentLockStatus } from '@/features/documents/api/documents-api';

interface DocumentLockDialogProps {
  open: boolean;
  documentTitle: string;
  lockStatus: DocumentLockStatus | null;
  isSubmittingQueue?: boolean;
  onJoinQueue: () => void | Promise<void>;
  onLeaveQueue: () => void | Promise<void>;
  onAcquireNow: () => void | Promise<void>;
  onReturnToReader: () => void;
}

function formatExpirationTime(iso: string | null): string {
  if (!iso) return 'em alguns minutos';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'em alguns minutos';
  return date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function DocumentLockDialog({
  open,
  documentTitle,
  lockStatus,
  isSubmittingQueue = false,
  onJoinQueue,
  onLeaveQueue,
  onAcquireNow,
  onReturnToReader,
}: DocumentLockDialogProps) {
  React.useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onReturnToReader();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onReturnToReader]);

  if (!open || !lockStatus) return null;

  const holderName = lockStatus.locked_by?.display_name ?? 'Outro usuário';
  const holderEmail = lockStatus.locked_by?.email;
  const isNowAvailable = !lockStatus.locked && lockStatus.can_acquire;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="document-lock-dialog-title"
    >
      <div className="flex w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border-default bg-surface-elevated shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-border-default px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-warning-bg text-warning">
              {isNowAvailable ? (
                <CheckCircle2 className="h-4 w-4 text-success" />
              ) : (
                <Lock className="h-4 w-4" />
              )}
            </div>
            <div>
              <h2
                id="document-lock-dialog-title"
                className="text-sm font-bold text-ink"
              >
                {isNowAvailable ? 'Documento disponível para edição' : 'Documento em edição'}
              </h2>
              <p className="text-[11px] text-ink-muted line-clamp-1">
                {documentTitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onReturnToReader}
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-secondary hover:text-ink"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          {isNowAvailable ? (
            <div className="rounded-xl border border-emerald-300/60 bg-success-bg p-3 text-xs text-ink dark:border-emerald-500/30">
              <p className="font-semibold text-success">
                A edição foi liberada!
              </p>
              <p className="mt-1 text-ink-secondary">
                Você já pode assumir o bloqueio de edição e continuar atualizando este procedimento.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-300/60 bg-warning-bg p-3 text-xs text-ink dark:border-amber-500/30">
              <p className="font-semibold">
                Este manual está bloqueado para edição por{' '}
                <span className="underline decoration-amber-500/50 underline-offset-2">
                  {holderName}
                </span>
                .
              </p>
              {holderEmail ? (
                <p className="mt-0.5 text-[11px] text-ink-muted">{holderEmail}</p>
              ) : null}
              <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[11px] text-ink-secondary">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-warning" />
                  Previsão de expiração: {formatExpirationTime(lockStatus.expires_at)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-warning" />
                  {lockStatus.queue_count === 0
                    ? 'Ninguém na fila'
                    : `${lockStatus.queue_count} na fila`}
                </span>
              </div>
            </div>
          )}

          {lockStatus.in_queue && !isNowAvailable ? (
            <div className="rounded-xl border border-border-default bg-surface-secondary/70 p-3 text-xs text-ink-secondary">
              <p className="font-semibold text-ink">
                Você está na fila de espera (posição #{lockStatus.queue_position ?? 1})
              </p>
              <p className="mt-1 text-[11px] text-ink-muted">
                O sistema verifica automaticamente a cada 15 segundos e avisará assim que o documento for liberado.
              </p>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onReturnToReader}
              className="gap-1.5"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Voltar à Leitura</span>
            </Button>

            {isNowAvailable ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isSubmittingQueue}
                onClick={() => void onAcquireNow()}
              >
                {isSubmittingQueue ? 'Assumindo...' : 'Assumir Edição'}
              </Button>
            ) : lockStatus.in_queue ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isSubmittingQueue}
                onClick={() => void onLeaveQueue()}
              >
                {isSubmittingQueue ? 'Saindo...' : 'Sair da Fila'}
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isSubmittingQueue}
                onClick={() => void onJoinQueue()}
              >
                {isSubmittingQueue ? 'Entrando...' : 'Entrar na Fila de Espera'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
