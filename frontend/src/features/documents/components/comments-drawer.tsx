import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { MessageSquare, X, Send, CheckCircle2, Clock, Quote, AlertTriangle } from 'lucide-react';
import { useShell } from '@/features/shell/context/shell-context';
import {
  addDocumentCommentApi,
  resolveDocumentCommentApi,
  type CommentAnchorData,
} from '@/features/documents/api/documents-api';
import { getApiErrorMessage } from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function CommentsDrawer() {
  const queryClient = useQueryClient();
  const {
    isCommentsDrawerOpen,
    closeCommentsDrawer,
    activeDocument,
    setActiveDocument,
    pendingCommentAnchor,
    setPendingCommentAnchor,
  } = useShell();

  const [newCommentBody, setNewCommentBody] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [resolvingId, setResolvingId] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const closeBtnRef = React.useRef<HTMLButtonElement | null>(null);

  React.useEffect(() => {
    setNewCommentBody('');
  }, [activeDocument?.id]);

  React.useEffect(() => {
    if (!isCommentsDrawerOpen) return;
    setErrorMsg(null);
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeCommentsDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCommentsDrawerOpen, closeCommentsDrawer]);

  if (!isCommentsDrawerOpen || !activeDocument) return null;

  const comments = activeDocument.comments ?? [];

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCommentBody.trim() || !activeDocument.id) return;

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const added = await addDocumentCommentApi(
        activeDocument.id,
        newCommentBody.trim(),
        pendingCommentAnchor ?? undefined
      );
      // Atualiza o documento ativo em memória imediatamente
      setActiveDocument({
        ...activeDocument,
        comments: [added, ...activeDocument.comments],
      });
      setNewCommentBody('');
      setPendingCommentAnchor(null);
      await queryClient.invalidateQueries({ queryKey: ['document'] });
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Falha ao adicionar comentário.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResolveComment = async (commentId: string) => {
    if (!activeDocument.id) return;
    setResolvingId(commentId);
    setErrorMsg(null);
    try {
      await resolveDocumentCommentApi(activeDocument.id, commentId);
      // Marca como resolvido localmente
      setActiveDocument({
        ...activeDocument,
        comments: activeDocument.comments.map((c) =>
          c.id === commentId ? { ...c, is_resolved: true } : c
        ),
      });
      await queryClient.invalidateQueries({ queryKey: ['document'] });
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Falha ao resolver comentário.'));
    } finally {
      setResolvingId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Comentários e Discussões"
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeCommentsDrawer();
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-border-default bg-surface-elevated shadow-2xl animate-in slide-in-from-right duration-200">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-border-default px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-tertiary text-ink">
              <MessageSquare className="h-4 w-4 text-ink-secondary" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-ink">Comentários & Discussões</h2>
              <p className="text-[11px] text-ink-secondary">
                {activeDocument.slug} • {comments.length} comentário(s)
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Fechar gaveta de comentários"
            onClick={closeCommentsDrawer}
            className="rounded-md p-1.5 text-ink-muted hover:bg-surface-secondary hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="mx-4 mt-3 rounded-lg border border-danger-border bg-danger-bg px-3 py-2 text-xs font-medium text-danger"
          >
            {errorMsg}
          </div>
        ) : null}

        {/* Lista de Comentários */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {comments.length === 0 ? (
            <div className="py-16 text-center">
              <MessageSquare className="mx-auto h-8 w-8 text-ink-muted" />
              <p className="mt-2 text-xs font-medium text-ink">Nenhum comentário registrado</p>
              <p className="text-[11px] text-ink-secondary">
                Colaboradores e revisores podem propor melhorias neste documento.
              </p>
            </div>
          ) : (
            comments.map((comm) => (
              <div
                key={comm.id}
                className={cn(
                  'rounded-xl border p-3.5 transition-colors',
                  comm.is_resolved
                    ? 'border-border-default bg-surface-secondary/50 text-ink-muted'
                    : 'border-border-default bg-surface shadow-2xs'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-ink">{comm.author}</span>
                    {comm.is_resolved ? (
                      <span className="inline-flex items-center gap-1 rounded bg-surface-tertiary px-1.5 py-0.5 text-[10px] font-semibold text-ink-secondary">
                        <CheckCircle2 className="h-2.5 w-2.5 text-ink-muted" />
                        Resolvido
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] text-warning">
                        <Clock className="h-2.5 w-2.5" />
                        Em aberto
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-ink-muted">{comm.created_at}</span>
                </div>

                {(() => {
                  const anchorObj: CommentAnchorData | null =
                    comm.anchor_data && typeof comm.anchor_data === 'object'
                      ? comm.anchor_data
                      : typeof comm.anchor_data === 'string' && comm.anchor_data.trim()
                        ? { quote: comm.anchor_data }
                        : null;
                  if (!anchorObj?.quote) return null;
                  const verNum = anchorObj.version_number ?? comm.version_number;
                  return (
                    <div className="mt-2 rounded-lg border-l-2 border-brand bg-surface-secondary/70 px-2.5 py-1.5 text-[11px] text-ink-secondary">
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                        <span className="inline-flex items-center gap-1 font-semibold text-ink-muted">
                          <Quote className="h-3 w-3" />
                          <span>Trecho citado{verNum ? ` (v${verNum})` : ''}</span>
                        </span>
                        {comm.is_anchor_outdated ? (
                          <span className="inline-flex items-center gap-1 rounded bg-warning-bg px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            Trecho alterado
                          </span>
                        ) : null}
                      </div>
                      <p className="italic line-clamp-3 text-ink-secondary">
                        “{anchorObj.quote}”
                      </p>
                    </div>
                  );
                })()}

                <p className="mt-2 text-xs leading-relaxed text-ink whitespace-pre-wrap">
                  {comm.body}
                </p>

                {!comm.is_resolved && activeDocument.can_edit ? (
                  <div className="mt-3 flex justify-end border-t border-border-subtle pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={resolvingId === comm.id}
                      onClick={() => handleResolveComment(comm.id)}
                      className="h-6 gap-1 px-2 text-[11px]"
                    >
                      <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                      <span>{resolvingId === comm.id ? 'Resolvendo...' : 'Marcar como Resolvido'}</span>
                    </Button>
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>

        {/* Formulário de Novo Comentário */}
        <form onSubmit={handleAddComment} className="border-t border-border-default bg-surface-secondary/60 p-4">
          {pendingCommentAnchor ? (
            <div className="mb-2.5 flex items-start justify-between gap-2 rounded-lg border border-border-default bg-surface p-2 text-[11px]">
              <div className="min-w-0">
                <span className="block font-semibold text-brand">
                  Ancorado no trecho{pendingCommentAnchor.version_number ? ` (v${pendingCommentAnchor.version_number})` : ''}:
                </span>
                <span className="block italic text-ink-secondary line-clamp-2">
                  “{pendingCommentAnchor.quote}”
                </span>
              </div>
              <button
                type="button"
                aria-label="Remover trecho ancorado"
                onClick={() => setPendingCommentAnchor(null)}
                className="rounded p-0.5 text-ink-muted hover:bg-surface-secondary hover:text-ink"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}
          <label className="block text-xs font-semibold text-ink mb-1.5">
            Adicionar Comentário ou Apontamento
          </label>
          <textarea
            rows={3}
            required
            value={newCommentBody}
            onChange={(e) => setNewCommentBody(e.target.value)}
            placeholder="Escreva sua observação ou sugestão de melhoria..."
            className="w-full rounded-lg border border-border-default bg-surface p-2.5 text-xs text-ink placeholder:text-ink-muted focus:border-brand focus:outline-none"
          />
          <div className="mt-2.5 flex justify-end">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSubmitting || !newCommentBody.trim()}
              className="gap-1.5 text-xs"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{isSubmitting ? 'Enviando...' : 'Publicar Comentário'}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
