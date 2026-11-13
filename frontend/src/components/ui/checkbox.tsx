import * as React from 'react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface CheckboxProps {
  id?: string;
  name?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  children?: React.ReactNode;
}

/**
 * Componente Checkbox unificado do DS Conhecimento.
 * Substitui o input nativo do navegador por um controle estilizado no design system oficial,
 * com fundo no tom da marca quando selecionado, ícone de check nítido e foco acessível.
 */
export function Checkbox({
  id,
  name,
  checked,
  onCheckedChange,
  disabled = false,
  className,
  ariaLabel,
}: CheckboxProps) {
  return (
    <button
      id={id}
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        if (!disabled) onCheckedChange(!checked);
      }}
      className={cn(
        'flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border transition-all select-none',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/25',
        checked
          ? 'border-brand bg-brand text-brand-fg shadow-2xs'
          : 'border-border-strong bg-surface hover:border-brand',
        disabled && 'cursor-not-allowed opacity-50 bg-surface-secondary',
        className
      )}
    >
      {name ? <input type="hidden" name={name} value={checked ? 'true' : 'false'} /> : null}
      {checked ? <Check className="h-3 w-3 stroke-[3] text-brand-fg" /> : null}
    </button>
  );
}
