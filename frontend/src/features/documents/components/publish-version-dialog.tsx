import * as React from 'react';
import { useNavigate } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle, X, ShieldCheck } from 'lucide-react';
import { useShell } from '@/features/shell/context/shell-context';
import { transitionDocumentApi } from '@/features/documents/api/documents-api';
import { getApiErrorMessage } from '@/lib/api-client';
import { Button } from '@/components/ui/button';

export function PublishVersionDialog() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const {
    isPublishDialogOpen,
    closePublishDialog,
    activeDocument,
  } = useShell();

  const [summary, setSummary] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!isPublishDialogOpen) return;
    setSummary('');
    setErrorMsg(null);
  }, [isPublishDialogOpen]);

  React.useEffect(() => {
    if (!isPublishDialogOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        closePublishDialog();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPublishDialogOpen, isSubmitting, closePublishDialog]);

  if (!isPublishDialogOpen || !activeDocument) return null;

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDocument.id) return;

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      // Nota de contrato: POST /api/documents/{id}/transition (TransitionRequest) aceita
      // exclusivamente `target_status`; o resumo de versão permanece como confirmação local.
      await transitionDocumentApi(activeDocument.id, {
        target_status: 'published',
      });

      await queryClient.invalidateQueries({ queryKey: ['navigation', 'tree'] });
      await queryClient.invalidateQueries({ queryKey: ['documents'] });
      await queryClient.invalidateQueries({ queryKey: ['document'] });

      closePublishDialog();
      // Redireciona para o leitor do documento publicado
      navigate(`/documents/${activeDocument.department.slug}/${activeDocument.slug}`);
    } catch (err: unknown) {
      setErrorMsg(getApiErrorMessage(err, 'Falha ao publicar versão.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Publicar Versão Oficial"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) closePublishDialog();
      }}
    >
      <div className="flex w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border-default bg-surface-elevated shadow-2xl animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between border-b border-border-default px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <CheckCircle className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-ink">Publicar Versão Oficial</h2>
              <p className="text-[11px] text-ink-secondary">{activeDocument.slug}</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fechar"
            onClick={closePublishDialog}
            className="rounded-md p-1.5 text-ink-muted hover:bg-surface-secondary hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handlePublish} className="space-y-4 px-6 py-5">
          {errorMsg ? (
            <div className="rounded-lg border border-danger-border bg-danger-bg p-3 text-xs text-danger font-medium">
              {errorMsg}
            </div>
          ) : null}

          <div className="rounded-xl border border-emerald-200 bg-success-bg p-3 text-xs text-ink dark:border-emerald-500/30">
            <div className="flex items-center gap-1.5 font-semibold text-success">
              <ShieldCheck className="h-4 w-4" />
              <span>Homologação Normativa</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-ink-secondary">
              Esta ação incrementará o número da versão pública e tornará o conteúdo
              imediatamente visível a todos os colaboradores com permissão de leitura.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">
              Resumo da Alteração / Nota de Versão *
            </label>
            <textarea
              rows={3}
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Ex: Atualização das regras de prazo de reembolso e adequação da tabela de alçadas..."
              className="w-full rounded-lg border border-border-default bg-surface p-2.5 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-border-default pt-4">
            <Button type="button" variant="outline" size="sm" onClick={closePublishDialog}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSubmitting || !summary.trim()}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {isSubmitting ? 'Publicando...' : 'Confirmar e Publicar'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
