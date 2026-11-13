import * as React from 'react';
import { useNavigate } from 'react-router';
import { History, X, CheckCircle, Eye, ArrowLeft, FileEdit, AlertTriangle, FileText } from 'lucide-react';
import { useShell } from '@/features/shell/context/shell-context';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function VersionsDrawer() {
  const navigate = useNavigate();
  const {
    isVersionsDrawerOpen,
    closeVersionsDrawer,
    activeDocument,
    historicalSnapshotVersion,
    setHistoricalSnapshotVersion,
  } = useShell();

  const closeBtnRef = React.useRef<HTMLButtonElement | null>(null);

  React.useEffect(() => {
    if (!isVersionsDrawerOpen) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeVersionsDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isVersionsDrawerOpen, closeVersionsDrawer]);

  if (!isVersionsDrawerOpen || !activeDocument) return null;

  const versions = activeDocument.versions ?? [];
  const drafts = activeDocument.drafts ?? [];
  const docBasePath = `/documents/${activeDocument.department.slug}/${activeDocument.slug}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Histórico de Versões"
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeVersionsDrawer();
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-border-default bg-surface-elevated shadow-2xl animate-in slide-in-from-right duration-200">
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-border-default px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-tertiary text-ink">
              <History className="h-4 w-4 text-ink-secondary" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-ink">Histórico de Versões</h2>
              <p className="text-[11px] text-ink-secondary">
                {activeDocument.slug} • {versions.length} versão(ões) registrada(s)
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            aria-label="Fechar gaveta de versões"
            onClick={closeVersionsDrawer}
            className="rounded-md p-1.5 text-ink-muted hover:bg-surface-secondary hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Banner de Snapshot Ativo */}
        {historicalSnapshotVersion !== null ? (
          <div className="flex items-center justify-between border-b border-amber-200 bg-warning-bg px-4 py-2 text-xs text-warning dark:border-amber-500/30">
            <span>Visualizando snapshot histórico v{historicalSnapshotVersion}</span>
            <button
              type="button"
              onClick={() => {
                setHistoricalSnapshotVersion(null);
                closeVersionsDrawer();
              }}
              className="inline-flex items-center gap-1 font-semibold text-warning hover:underline"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>Voltar à versão atual</span>
            </button>
          </div>
        ) : null}

        {/* Lista de Rascunhos e Versões */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Seção dedicada de Rascunhos */}
          {drafts.length > 0 ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  <FileText className="h-3.5 w-3.5" />
                  <span>Rascunhos em andamento ({drafts.length})</span>
                </h3>
              </div>
              {drafts.map((dr) => (
                <div
                  key={dr.id}
                  className="rounded-xl border border-amber-300/70 bg-warning-bg/40 p-3.5 transition-all dark:border-amber-500/30"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-bold text-ink truncate">{dr.title}</span>
                        <span className="rounded bg-surface-tertiary px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
                          base v{dr.base_version_number ?? 1}
                        </span>
                        {dr.is_stale ? (
                          <span className="inline-flex items-center gap-1 rounded bg-warning-bg px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                            <AlertTriangle className="h-2.5 w-2.5" />
                            Desatualizado
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-[11px] text-ink-secondary">
                        {dr.change_summary || 'Rascunho de trabalho'}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2">
                    <span className="text-[11px] text-ink-muted">
                      {dr.author_name} • {dr.updated_at}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setHistoricalSnapshotVersion(null);
                          closeVersionsDrawer();
                          navigate(`${docBasePath}?draftId=${encodeURIComponent(dr.id)}`);
                        }}
                        className="h-6 gap-1 px-2 text-[11px]"
                      >
                        <Eye className="h-3 w-3" />
                        <span>Visualizar</span>
                      </Button>
                      {activeDocument.can_edit ? (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            closeVersionsDrawer();
                            navigate(`${docBasePath}/edit?draftId=${encodeURIComponent(dr.id)}`);
                          }}
                          className="h-6 gap-1 px-2 text-[11px]"
                        >
                          <FileEdit className="h-3 w-3" />
                          <span>Editar</span>
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {/* Seção dedicada de Versões Publicadas */}
          <div className="space-y-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-ink-secondary">
              Versões Publicadas ({versions.length})
            </h3>
            {versions.length === 0 ? (
              <div className="py-8 text-center text-xs text-ink-secondary">
                Nenhuma versão registrada para este documento.
              </div>
            ) : (
              versions.map((ver) => {
                const isCurrent = ver.version_number === activeDocument.current_version.version_number;
                const isViewingThis = historicalSnapshotVersion === ver.version_number;

                return (
                  <div
                    key={ver.id}
                    className={cn(
                      'rounded-xl border p-4 transition-all',
                      isViewingThis
                        ? 'border-amber-400 bg-warning-bg ring-1 ring-amber-400/50 dark:border-amber-500/60'
                        : ver.is_published
                          ? 'border-emerald-200 bg-success-bg dark:border-emerald-500/30'
                          : 'border-border-default bg-surface'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-ink">
                          Versão v{ver.version_number}
                        </span>
                        {ver.is_published ? (
                          <span className="inline-flex items-center gap-1 rounded bg-success-bg px-1.5 py-0.5 text-[10px] font-semibold text-success">
                            <CheckCircle className="h-2.5 w-2.5" />
                            Publicada Ativa
                          </span>
                        ) : null}
                        {isCurrent ? (
                          <span className="rounded bg-surface-tertiary px-1.5 py-0.5 text-[10px] font-medium text-ink-secondary">
                            Atual
                          </span>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setHistoricalSnapshotVersion(ver.version_number);
                            closeVersionsDrawer();
                            navigate(docBasePath);
                          }}
                          className="h-6 gap-1 px-2 text-[11px]"
                        >
                          <Eye className="h-3 w-3" />
                          <span>{isViewingThis ? 'Em exibição' : 'Visualizar'}</span>
                        </Button>
                        {activeDocument.can_edit ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              closeVersionsDrawer();
                              navigate(`${docBasePath}/edit?version=${ver.version_number}`);
                            }}
                            className="h-6 gap-1 px-2 text-[11px]"
                            title={`Criar rascunho a partir da v${ver.version_number}`}
                          >
                            <FileEdit className="h-3 w-3" />
                            <span>Editar</span>
                          </Button>
                        ) : null}
                      </div>
                    </div>

                    <p className="mt-2 text-xs text-ink">
                      {ver.change_summary || 'Sem resumo de alterações cadastrado.'}
                    </p>

                    <div className="mt-3 flex items-center justify-between border-t border-border-subtle pt-2 text-[11px] text-ink-muted">
                      <span>Por: {ver.created_by}</span>
                      <span>{ver.created_at}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Rodapé */}
        <div className="border-t border-border-default bg-surface-secondary/50 p-4 text-center text-[11px] text-ink-muted">
          Snapshots históricos são imutáveis e auditados pelo backend FastAPI.
        </div>
      </div>
    </div>
  );
}
