import * as React from 'react';
import { cn } from '@/lib/utils';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

/**
 * Componente Input oficial do DS Conhecimento.
 * Mantém altura padrão de 42px (2.625rem), borda #E2E8F0, raio de 8px e foco #94A3B8,
 * idêntico ao padrão visual aprovado em "Criar Novo Manual ou POP" e "Auditoria".
 */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', ...props }, ref) => {
    return (
      <input
        ref={ref}
        type={type}
        className={cn(
          'ds-control flex w-full text-sm transition-colors disabled:cursor-not-allowed',
          className
        )}
        {...props}
      />
    );
  }
);

Input.displayName = 'Input';
