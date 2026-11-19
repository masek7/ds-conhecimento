import * as React from 'react';
import { cn } from '@/lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-brand text-brand-fg hover:bg-brand-hover border border-transparent shadow-sm',
  secondary:
    'bg-surface-secondary text-ink hover:bg-surface-tertiary border border-border-default',
  outline:
    'bg-surface text-ink hover:bg-surface-secondary border border-border-default',
  ghost:
    'bg-transparent text-ink-secondary hover:bg-surface-secondary hover:text-ink border border-transparent',
  danger:
    'bg-red-600 text-white hover:bg-red-700 dark:bg-red-700 dark:text-ink dark:hover:bg-red-600 border border-transparent shadow-sm',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs rounded-sm font-medium',
  md: 'h-[42px] px-4 text-sm rounded-md font-semibold',
  lg: 'h-11 px-5 text-base rounded-md font-semibold',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', type = 'button', ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(
          'inline-flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-border-focus disabled:pointer-events-none disabled:opacity-50',
          variantClasses[variant],
          sizeClasses[size],
          className
        )}
        {...props}
      />
    );
  }
);

Button.displayName = 'Button';
