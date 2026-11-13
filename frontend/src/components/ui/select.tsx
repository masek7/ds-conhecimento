import * as React from 'react';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SelectOption {
  value: string;
  label: string;
  badge?: string;
}

export interface SelectProps {
  id?: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  size?: 'default' | 'sm';
}

/**
 * Componente Select customizado unificado do DS Conhecimento.
 * Substitui o <select> nativo do navegador pelo popover customizado com cantos arredondados,
 * item selecionado com check e suporte a badge secundário (ex.: "Leitor [Apenas Consulta]").
 */
export function Select({
  id,
  name,
  value,
  onChange,
  options,
  placeholder = 'Selecione...',
  disabled = false,
  className,
  ariaLabel,
  size = 'default',
}: SelectProps) {
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  React.useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <button
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className={cn(
          'ds-control flex w-full items-center justify-between gap-1.5 text-left transition-colors',
          size === 'sm' ? 'h-8 min-h-0 px-2.5 py-1 text-xs' : 'text-sm',
          open && 'border-border-focus ring-2 ring-zinc-400/20'
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selectedOption ? (
            <>
              <span className={cn('font-medium text-ink', size === 'sm' ? 'truncate' : 'shrink-0')}>
                {selectedOption.label}
              </span>
              {selectedOption.badge ? (
                <span className="shrink-0 whitespace-nowrap rounded bg-surface-tertiary px-2 py-0.5 text-xs font-medium text-ink-secondary">
                  {selectedOption.badge}
                </span>
              ) : null}
            </>
          ) : (
            <span className="truncate text-ink-muted">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-ink-secondary transition-transform duration-150',
            open && 'rotate-180'
          )}
        />
      </button>

      {open ? (
        <ul
          role="listbox"
          className="ds-scrollbar absolute left-0 z-50 mt-1.5 max-h-60 min-w-full w-max max-w-[calc(100vw-2rem)] overflow-auto rounded-lg border border-border-default bg-surface-elevated p-1.5 shadow-lg"
        >
          {options.map((option) => {
            const isSelected = option.value === value;
            return (
              <li
                key={option.value}
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                  isSelected
                    ? 'bg-surface-tertiary font-semibold text-ink'
                    : 'text-ink hover:bg-surface-secondary'
                )}
              >
                <span className="flex items-center gap-2">
                  <span className="shrink-0">{option.label}</span>
                  {option.badge ? (
                    <span className="shrink-0 whitespace-nowrap rounded bg-surface-secondary px-2 py-0.5 text-xs font-normal text-ink-secondary">
                      {option.badge}
                    </span>
                  ) : null}
                </span>
                {isSelected ? <Check className="h-4 w-4 shrink-0 text-ink" /> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
