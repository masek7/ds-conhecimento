import * as React from 'react';
import type { Editor } from '@tiptap/react';
import {
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Code,
  Table as TableIcon,
  Minus,
  ImagePlus,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SlashCommandRange {
  from: number;
  to: number;
}

export interface SlashCommandCoords {
  top: number;
  bottom: number;
  left: number;
}

export interface SlashCommandTrigger {
  query: string;
  range: SlashCommandRange;
  coords: SlashCommandCoords;
}

export interface SlashCommandContext {
  editor: Editor;
  range: SlashCommandRange;
  onInsertImage: () => void;
}

export interface SlashCommandItem {
  id: string;
  label: string;
  description: string;
  aliases: string[];
  icon: LucideIcon;
  execute: (ctx: SlashCommandContext) => void;
}

export interface SlashCommandMenuHandle {
  handleKeyDown: (event: KeyboardEvent) => boolean;
}

export interface SlashCommandMenuProps {
  editor: Editor;
  trigger: SlashCommandTrigger;
  onInsertImage: () => void;
  onClose: (dismissedFrom?: number) => void;
}

export const SLASH_COMMANDS: SlashCommandItem[] = [
  {
    id: 'heading-1',
    label: 'Título 1',
    description: 'Seção principal do procedimento',
    aliases: ['h1', 'titulo', 'titulo 1'],
    icon: Heading1,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setHeading({ level: 1 }).run();
    },
  },
  {
    id: 'heading-2',
    label: 'Título 2',
    description: 'Subseção estrutural',
    aliases: ['h2', 'subtitulo', 'titulo 2'],
    icon: Heading2,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setHeading({ level: 2 }).run();
    },
  },
  {
    id: 'heading-3',
    label: 'Título 3',
    description: 'Tópico ou detalhamento',
    aliases: ['h3', 'titulo 3'],
    icon: Heading3,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setHeading({ level: 3 }).run();
    },
  },
  {
    id: 'bullet-list',
    label: 'Lista com Marcadores',
    description: 'Itens não ordenados',
    aliases: ['lista', 'bullet', 'ul', 'marcadores'],
    icon: List,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).toggleBulletList().run();
    },
  },
  {
    id: 'ordered-list',
    label: 'Lista Numerada',
    description: 'Passo a passo sequencial',
    aliases: ['numerada', 'ol', 'passos', 'lista'],
    icon: ListOrdered,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).toggleOrderedList().run();
    },
  },
  {
    id: 'blockquote',
    label: 'Citação / Alerta',
    description: 'Bloco de destaque ou aviso normativo',
    aliases: ['citacao', 'callout', 'quote', 'alerta'],
    icon: Quote,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).toggleBlockquote().run();
    },
  },
  {
    id: 'code-block',
    label: 'Bloco de Código',
    description: 'Trecho técnico ou comando de terminal',
    aliases: ['codigo', 'code', 'pre'],
    icon: Code,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).toggleCodeBlock().run();
    },
  },
  {
    id: 'table',
    label: 'Tabela 3×3',
    description: 'Grade normativa com linha de cabeçalho',
    aliases: ['tabela', 'table', 'grade'],
    icon: TableIcon,
    execute: ({ editor, range }) => {
      editor
        .chain()
        .focus()
        .deleteRange(range)
        .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
        .run();
    },
  },
  {
    id: 'horizontal-rule',
    label: 'Linha Divisória',
    description: 'Separador visual entre seções',
    aliases: ['divisor', 'hr', 'linha', 'separador'],
    icon: Minus,
    execute: ({ editor, range }) => {
      editor.chain().focus().deleteRange(range).setHorizontalRule().run();
    },
  },
  {
    id: 'image',
    label: 'Inserir Imagem',
    description: 'Enviar imagem ou anexo do computador',
    aliases: ['imagem', 'img', 'foto', 'anexo'],
    icon: ImagePlus,
    execute: ({ editor, range, onInsertImage }) => {
      editor.chain().focus().deleteRange(range).run();
      onInsertImage();
    },
  },
];

function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function filterSlashCommands(
  query: string,
  commands: SlashCommandItem[] = SLASH_COMMANDS
): SlashCommandItem[] {
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedQuery) return commands;

  return commands.filter((cmd) => {
    const labelMatch = normalizeSearchText(cmd.label).includes(normalizedQuery);
    const descMatch = normalizeSearchText(cmd.description).includes(normalizedQuery);
    const aliasMatch = cmd.aliases.some((alias) =>
      normalizeSearchText(alias).includes(normalizedQuery)
    );
    return labelMatch || descMatch || aliasMatch;
  });
}

/**
 * Detecta um gatilho "/" no início da linha/parágrafo ou após espaço em branco
 * dentro do editor visual Tiptap (ignorando blocos de código e código inline).
 */
export function detectSlashCommandTrigger(editor: Editor): SlashCommandTrigger | null {
  if (editor.isDestroyed || !editor.isEditable) return null;

  const { selection } = editor.state;
  if (!selection.empty) return null;

  const { $from } = selection;
  if (!$from.parent.isTextblock) return null;
  if ($from.parent.type.name === 'codeBlock') return null;

  const hasCodeMark = $from.marks().some((mark) => mark.type.name === 'code');
  if (hasCodeMark) return null;

  const textBefore = $from.parent.textBetween(0, $from.parentOffset, '\ufffc', '\ufffc');
  const match = textBefore.match(/(?:^|\s)(\/([^\s/]*))$/);
  if (!match) return null;

  const fullToken = match[1];
  const query = match[2] ?? '';
  const from = $from.pos - fullToken.length;
  const to = $from.pos;

  try {
    const rawCoords = editor.view.coordsAtPos(from);
    return {
      query,
      range: { from, to },
      coords: {
        top: rawCoords.top,
        bottom: rawCoords.bottom,
        left: rawCoords.left,
      },
    };
  } catch {
    return null;
  }
}

const MENU_WIDTH = 288;
const MENU_ESTIMATED_HEIGHT = 336;
const VIEWPORT_MARGIN = 12;
const FOOTER_SAFE_MARGIN = 64;
const HEADER_SAFE_MARGIN = 104;

export const SlashCommandMenu = React.forwardRef<SlashCommandMenuHandle, SlashCommandMenuProps>(
  function SlashCommandMenu({ editor, trigger, onInsertImage, onClose }, ref) {
    const containerRef = React.useRef<HTMLDivElement | null>(null);
    const itemRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
    const [selectedIndex, setSelectedIndex] = React.useState(0);

    const filteredCommands = React.useMemo(
      () => filterSlashCommands(trigger.query),
      [trigger.query]
    );

    React.useEffect(() => {
      setSelectedIndex(0);
    }, [trigger.query]);

    const safeSelectedIndex =
      filteredCommands.length > 0 ? Math.min(selectedIndex, filteredCommands.length - 1) : 0;

    React.useEffect(() => {
      const activeEl = itemRefs.current[safeSelectedIndex];
      if (activeEl && typeof activeEl.scrollIntoView === 'function') {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }, [safeSelectedIndex]);

    const executeCommand = React.useCallback(
      (item: SlashCommandItem) => {
        onClose();
        item.execute({
          editor,
          range: trigger.range,
          onInsertImage,
        });
      },
      [editor, trigger.range, onInsertImage, onClose]
    );

    React.useImperativeHandle(
      ref,
      () => ({
        handleKeyDown: (event: KeyboardEvent): boolean => {
          if (event.key === 'ArrowDown') {
            if (filteredCommands.length === 0) return false;
            event.preventDefault();
            setSelectedIndex((prev) => (prev + 1) % filteredCommands.length);
            return true;
          }

          if (event.key === 'ArrowUp') {
            if (filteredCommands.length === 0) return false;
            event.preventDefault();
            setSelectedIndex(
              (prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length
            );
            return true;
          }

          if (event.key === 'Enter') {
            if (filteredCommands.length === 0) {
              onClose();
              return false;
            }
            const targetItem = filteredCommands[safeSelectedIndex];
            if (!targetItem) return false;
            event.preventDefault();
            executeCommand(targetItem);
            return true;
          }

          if (event.key === 'Escape') {
            event.preventDefault();
            onClose(trigger.range.from);
            return true;
          }

          return false;
        },
      }),
      [filteredCommands, safeSelectedIndex, executeCommand, onClose, trigger.range.from]
    );

    // Fecha o menu ao clicar fora ou rolar a área do editor/janela
    React.useEffect(() => {
      const handleOutsideMouseDown = (event: MouseEvent) => {
        if (
          containerRef.current &&
          event.target instanceof Node &&
          !containerRef.current.contains(event.target)
        ) {
          onClose();
        }
      };

      const handleScroll = (event: Event) => {
        if (
          containerRef.current &&
          event.target instanceof Node &&
          containerRef.current.contains(event.target)
        ) {
          return;
        }
        onClose();
      };

      document.addEventListener('mousedown', handleOutsideMouseDown);
      window.addEventListener('scroll', handleScroll, true);

      return () => {
        document.removeEventListener('mousedown', handleOutsideMouseDown);
        window.removeEventListener('scroll', handleScroll, true);
      };
    }, [onClose]);

    const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;

    const clampedLeft = Math.min(
      Math.max(VIEWPORT_MARGIN, trigger.coords.left),
      Math.max(VIEWPORT_MARGIN, viewportWidth - MENU_WIDTH - VIEWPORT_MARGIN)
    );

    const spaceBelow = viewportHeight - trigger.coords.bottom - FOOTER_SAFE_MARGIN;
    const spaceAbove = trigger.coords.top - HEADER_SAFE_MARGIN;
    const shouldFlipAbove =
      spaceBelow < MENU_ESTIMATED_HEIGHT && spaceAbove > spaceBelow;
    const availableHeight = Math.max(140, shouldFlipAbove ? spaceAbove : spaceBelow);
    const listMaxHeight = Math.min(288, Math.max(104, availableHeight - 36));

    const positionStyle: React.CSSProperties = shouldFlipAbove
      ? {
          left: clampedLeft,
          bottom: Math.max(FOOTER_SAFE_MARGIN, viewportHeight - trigger.coords.top + 6),
        }
      : {
          left: clampedLeft,
          top: Math.min(
            Math.max(VIEWPORT_MARGIN, trigger.coords.bottom + 6),
            Math.max(VIEWPORT_MARGIN, viewportHeight - FOOTER_SAFE_MARGIN - 140)
          ),
        };

    return (
      <div
        ref={containerRef}
        role="listbox"
        aria-label="Comandos rápidos do editor"
        data-testid="slash-command-menu"
        style={positionStyle}
        className="fixed z-50 w-72 overflow-hidden rounded-xl border border-border-default bg-surface-elevated text-ink shadow-lg"
      >
        <div className="flex items-center justify-between border-b border-border-subtle px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
          <span>Comandos Rápidos</span>
          {trigger.query ? (
            <span className="truncate font-mono text-[10px] lowercase text-ink-secondary">
              /{trigger.query}
            </span>
          ) : null}
        </div>

        <div
          style={{ maxHeight: listMaxHeight }}
          className="overflow-y-auto p-1"
        >
          {filteredCommands.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-ink-muted">
              Nenhum comando encontrado para &ldquo;/{trigger.query}&rdquo;
            </div>
          ) : (
            filteredCommands.map((cmd, index) => {
              const Icon = cmd.icon;
              const isSelected = index === safeSelectedIndex;
              return (
                <button
                  key={cmd.id}
                  ref={(el) => {
                    itemRefs.current[index] = el;
                  }}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setSelectedIndex(index)}
                  onClick={() => executeCommand(cmd)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors',
                    isSelected
                      ? 'bg-surface-tertiary text-ink'
                      : 'text-ink-secondary hover:bg-surface-secondary hover:text-ink'
                  )}
                >
                  <span
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-surface',
                      isSelected
                        ? 'border-border-default text-ink'
                        : 'border-border-subtle text-ink-secondary'
                    )}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-ink">
                      {cmd.label}
                    </span>
                    <span className="block truncate text-[11px] text-ink-muted">
                      {cmd.description}
                    </span>
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border-subtle px-3 py-1.5 text-[10px] text-ink-muted">
          <span>↑↓ navegar • Enter inserir</span>
          <span>Esc fechar</span>
        </div>
      </div>
    );
  }
);
