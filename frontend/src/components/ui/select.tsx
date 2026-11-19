import * as React from 'react';
import { createPortal } from 'react-dom';
import {
  autoUpdate,
  computePosition,
  flip,
  offset,
  shift,
  size as floatingSize,
} from '@floating-ui/dom';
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
 * Substitui o <select> nativo do navegador pelo popover customizado portaled ao body
 * com posicionamento inteligente (@floating-ui/dom), item selecionado com check,
 * navegação por teclado e suporte a badge secundário.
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
  const [highlightedIndex, setHighlightedIndex] = React.useState(0);
  const [floatingStyles, setFloatingStyles] = React.useState<React.CSSProperties>({
    position: 'fixed',
    top: 0,
    left: 0,
    visibility: 'hidden',
  });

  const containerRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const listboxRef = React.useRef<HTMLUListElement>(null);
  const optionRefs = React.useRef<Array<HTMLLIElement | null>>([]);
  const highlightedIndexRef = React.useRef(highlightedIndex);
  highlightedIndexRef.current = highlightedIndex;

  const selectedOption = options.find((opt) => opt.value === value);

  const openDropdown = React.useCallback(() => {
    if (disabled) return;
    const currentIdx = options.findIndex((opt) => opt.value === value);
    setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
    setOpen(true);
  }, [disabled, options, value]);

  // Posiciona o listbox portaled via @floating-ui/dom com fallback seguro para jsdom/Vitest
  React.useLayoutEffect(() => {
    if (!open) return;
    const triggerEl = triggerRef.current;
    const floatingEl = listboxRef.current;
    if (!triggerEl || !floatingEl) return;

    let cancelled = false;

    const updatePosition = () => {
      const rect = triggerEl.getBoundingClientRect();
      const isZeroRect =
        rect.width === 0 && rect.height === 0 && rect.top === 0 && rect.left === 0;

      if (isZeroRect) {
        if (!cancelled) {
          setFloatingStyles({
            position: 'fixed',
            top: 4,
            left: 0,
            visibility: 'visible',
          });
        }
        return;
      }

      void computePosition(triggerEl, floatingEl, {
        strategy: 'fixed',
        placement: 'bottom-start',
        middleware: [
          offset(4),
          flip(),
          shift({ padding: 8 }),
          floatingSize({
            apply({ rects, elements }) {
              if (rects.reference.width > 0) {
                elements.floating.style.minWidth = `${rects.reference.width}px`;
              }
            },
          }),
        ],
      })
        .then(({ x, y }) => {
          if (cancelled) return;
          setFloatingStyles({
            position: 'fixed',
            top: Number.isFinite(y) ? y : rect.bottom + 4,
            left: Number.isFinite(x) ? x : rect.left,
            minWidth: rect.width > 0 ? rect.width : undefined,
            visibility: 'visible',
          });
        })
        .catch(() => {
          if (cancelled) return;
          setFloatingStyles({
            position: 'fixed',
            top: rect.bottom + 4,
            left: rect.left,
            minWidth: rect.width > 0 ? rect.width : undefined,
            visibility: 'visible',
          });
        });
    };

    const cleanup = autoUpdate(triggerEl, floatingEl, updatePosition);
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [open, options.length]);

  // Mantém a opção destacada visível durante navegação por teclado
  React.useEffect(() => {
    if (!open) return;
    optionRefs.current[highlightedIndex]?.scrollIntoView?.({ block: 'nearest' });
  }, [open, highlightedIndex]);

  // Fecha ao clicar fora e intercepta Escape / setas / Enter em fase de captura
  React.useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const clickedInsideTrigger = containerRef.current?.contains(target) ?? false;
      const clickedInsideListbox = listboxRef.current?.contains(target) ?? false;
      if (!clickedInsideTrigger && !clickedInsideListbox) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }

      if (options.length === 0) return;

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        event.stopPropagation();
        setHighlightedIndex((prev) => (prev + 1) % options.length);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        event.stopPropagation();
        setHighlightedIndex((prev) => (prev - 1 + options.length) % options.length);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        event.stopPropagation();
        const activeOption = options[highlightedIndexRef.current];
        if (activeOption) {
          onChange(activeOption.value);
        }
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, options, onChange]);

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || open) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      openDropdown();
    }
  };

  const listboxPortal =
    open && typeof document !== 'undefined'
      ? createPortal(
          <ul
            ref={listboxRef}
            role="listbox"
            style={floatingStyles}
            className="ds-scrollbar z-[60] max-h-60 w-max max-w-[calc(100vw-2rem)] overflow-auto rounded-lg border border-border-default bg-surface-elevated p-1.5 shadow-lg"
          >
            {options.map((option, index) => {
              const isSelected = option.value === value;
              const isHighlighted = index === highlightedIndex;
              return (
                <li
                  key={option.value}
                  ref={(el) => {
                    optionRefs.current[index] = el;
                  }}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setHighlightedIndex(index)}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className={cn(
                    'flex cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-sm transition-colors',
                    isSelected
                      ? 'bg-surface-tertiary font-semibold text-ink'
                      : isHighlighted
                        ? 'bg-surface-secondary text-ink'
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
          </ul>,
          document.body
        )
      : null;

  return (
    <div ref={containerRef} className={cn('relative w-full', className)}>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        disabled={disabled}
        onKeyDown={handleTriggerKeyDown}
        onClick={() => {
          if (disabled) return;
          if (open) {
            setOpen(false);
          } else {
            openDropdown();
          }
        }}
        className={cn(
          'ds-control flex w-full items-center justify-between gap-1.5 text-left transition-colors',
          size === 'sm' ? 'h-8 min-h-0 px-2.5 py-1 text-xs' : 'text-sm',
          open && 'border-border-focus ring-2 ring-zinc-400/20'
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          {selectedOption ? (
            <>
              <span className="truncate font-medium text-ink">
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

      {listboxPortal}
    </div>
  );
}
