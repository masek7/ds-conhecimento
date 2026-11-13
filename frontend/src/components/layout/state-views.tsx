import * as React from 'react';
import { Link } from 'react-router';
import { AlertCircle, RefreshCw, FileText, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface LoadingStateProps {
  title?: string;
  description?: string;
  skeletonRows?: number;
  className?: string;
}

/**
 * Estado institucional de carregamento do DS Conhecimento.
 * Combina indicador acessível (role="status") com skeleton minimalista de baixa densidade.
 */
export function LoadingState({
  title = 'Carregando informações do acervo...',
  description = 'Sincronizando dados com o servidor corporativo DS Conhecimento.',
  skeletonRows = 3,
  className,
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        'mx-auto w-full max-w-4xl rounded-xl border border-border-default bg-surface p-6 shadow-xs',
        className
      )}
    >
      <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
        <div className="h-4 w-4 animate-spin rounded-full border-2 border-border-strong border-t-brand" />
        <div>
          <p className="text-sm font-semibold text-ink">{title}</p>
          <p className="text-xs text-ink-secondary">{description}</p>
        </div>
      </div>

      <div className="mt-5 space-y-3" aria-hidden="true">
        {Array.from({ length: skeletonRows }).map((_, index) => (
          <div
            key={index}
            className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface-secondary/60 p-4"
          >
            <div className="h-3.5 w-1/3 animate-pulse rounded bg-surface-tertiary" />
            <div className="h-3 w-3/4 animate-pulse rounded bg-surface-tertiary/80" />
          </div>
        ))}
      </div>
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  statusCode?: number;
  onRetry?: () => void;
  showBackToCatalog?: boolean;
  className?: string;
}

/**
 * Estado institucional de erro do DS Conhecimento (role="alert").
 * Exibe código HTTP (quando aplicável), descrição clara e ação de recuperação.
 */
export function ErrorState({
  title = 'Não foi possível concluir a operação',
  message,
  statusCode,
  onRetry,
  showBackToCatalog = true,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'mx-auto w-full max-w-2xl rounded-xl border border-danger-border bg-surface p-6 shadow-xs',
        className
      )}
    >
      <div className="flex items-start gap-3.5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-danger-bg text-danger">
          <AlertCircle className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold text-ink">{title}</h2>
            {statusCode ? (
              <span className="rounded bg-danger-bg px-2 py-0.5 font-mono text-xs font-semibold text-danger">
                HTTP {statusCode}
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-ink-secondary">{message}</p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {onRetry ? (
              <Button variant="primary" size="sm" onClick={onRetry}>
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Tentar Novamente</span>
              </Button>
            ) : null}
            {showBackToCatalog ? (
              <Link
                to="/"
                className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-border-default bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-surface-secondary"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Voltar ao Acervo Corporativo</span>
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

/**
 * Estado vazio institucional para listas ou filtros sem correspondência.
 */
export function EmptyState({
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'mx-auto flex w-full max-w-xl flex-col items-center justify-center rounded-xl border border-border-default bg-surface px-6 py-10 text-center shadow-xs',
        className
      )}
    >
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-surface-tertiary text-ink-secondary">
        <FileText className="h-5 w-5" />
      </div>
      <h3 className="text-sm font-bold text-ink">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-ink-secondary">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
