import * as React from 'react';
import { cn } from '@/lib/utils';

export type BadgeVariant =
  | 'default'
  | 'published'
  | 'review'
  | 'in_review'
  | 'draft'
  | 'archived'
  | 'danger';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const badgeVariantClasses: Record<BadgeVariant, string> = {
  default: 'bg-surface-tertiary text-ink-secondary border-border-default',
  published: 'bg-success-bg text-success border-emerald-200 dark:border-emerald-500/30',
  review: 'bg-warning-bg text-warning border-amber-200 dark:border-amber-500/30',
  in_review: 'bg-warning-bg text-warning border-amber-200 dark:border-amber-500/30',
  draft: 'bg-info-bg text-info border-blue-200 dark:border-blue-500/30',
  archived: 'bg-surface-tertiary text-ink-muted border-border-default',
  danger: 'bg-danger-bg text-danger border-red-200 dark:border-red-500/30',
};

export function Badge({
  className,
  variant = 'default',
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-medium',
        badgeVariantClasses[variant],
        className
      )}
      {...props}
    />
  );
}
