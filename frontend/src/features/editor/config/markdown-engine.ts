// ============================================================================
// DS Conhecimento — Motor Oficial Tiptap 3 + @tiptap/markdown (GFM Corporativo)
// Preserva:
// 1. Override explícito de HardBreak ('  \n') compatível com ReportLab (pdf_service.py)
// 2. Fechamento de bloco estrito para Image (inline: false)
// 3. Suporte completo ao Subconjunto Canônico GFM (Tabelas, Callouts, Listas, Código, Links)
// ============================================================================

import { type AnyExtension, type JSONContent, getSchema, generateHTML } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { TableKit } from '@tiptap/extension-table';
import Image from '@tiptap/extension-image';
import { Placeholder } from '@tiptap/extensions';
import { Markdown, MarkdownManager } from '@tiptap/markdown';
import { Node as PMNode } from '@tiptap/pm/model';
import { escapeHtmlText } from '@/features/documents/utils/sanitize-html';

export interface SemanticEntities {
  headings: Array<{ level: number; text: string }>;
  tables: number;
  tableRows: number;
  tableCells: number;
  images: Array<{ src: string; alt: string }>;
  links: string[];
  codeBlocks: number;
  blockquotes: number;
  bulletLists: number;
  orderedLists: number;
  hardBreaks: number;
}

/**
 * Customização explícita do Image (inline: false) garantindo que a serialização
 * Markdown preserve atributos alt/src/title e nunca colida com o bloco subsequente.
 */
export const CorporateImage = Image.extend({
  name: 'image',
  addOptions() {
    return {
      ...this.parent?.(),
      inline: false,
      allowBase64: false,
      resize: false,
      HTMLAttributes: {
        class: 'ds-manual-image',
      },
    };
  },
  parseMarkdown: (token, helpers) => {
    return helpers.createNode('image', {
      src: token.href ?? '',
      title: token.title ?? null,
      alt: token.text ?? '',
    });
  },
  renderMarkdown: (node) => {
    const src = node.attrs?.src ?? '';
    const alt = node.attrs?.alt ?? '';
    const title = node.attrs?.title ?? '';
    return title ? `![${alt}](${src} "${title}")` : `![${alt}](${src})`;
  },
});

/**
 * Monta a lista canônica de extensões do Tiptap 3 compartilhada entre Editor,
 * Leitor e suíte de testes de compatibilidade documental.
 */
export function createCorporateEditorExtensions(placeholderText?: string): AnyExtension[] {
  return [
    StarterKit.configure({
      heading: {
        levels: [1, 2, 3, 4],
      },
      hardBreak: {
        keepMarks: true,
      },
      link: {
        openOnClick: false,
        HTMLAttributes: {
          rel: 'noopener noreferrer',
          target: '_blank',
        },
      },
    }),
    TableKit.configure({
      table: {
        resizable: false,
      },
    }),
    CorporateImage,
    Placeholder.configure({
      placeholder:
        placeholderText ??
        'Digite / em uma nova linha ou comece a redigir o procedimento operacional...',
    }),
    Markdown.configure({
      indentation: {
        style: 'space',
        size: 2,
      },
      markedOptions: {
        gfm: true,
        breaks: false,
      },
    }),
  ];
}

/**
 * Instancia o MarkdownManager oficial do Tiptap 3 com as extensões corporativas
 * e normalização compatível com o gerador PDF ReportLab (backend/app/modules/export/pdf_service.py).
 */
export function createCorporateMarkdownManager(): MarkdownManager {
  const extensions = createCorporateEditorExtensions();
  return new MarkdownManager({
    indentation: {
      style: 'space',
      size: 2,
    },
    markedOptions: {
      gfm: true,
      breaks: false,
    },
    extensions,
  });
}

/**
 * Normaliza recursivamente uma AST JSONContent removendo atributos nulos/default irrelevantes
 * para comparação semântica determinística.
 */
export function normalizeAst(node: JSONContent): JSONContent {
  const copy: JSONContent = { type: node.type };
  if (node.text !== undefined) {
    copy.text = node.text;
  }
  if (node.attrs) {
    const cleanAttrs: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node.attrs)) {
      if (v !== null && v !== undefined && v !== '') {
        cleanAttrs[k] = v;
      }
    }
    if (Object.keys(cleanAttrs).length > 0) {
      copy.attrs = cleanAttrs;
    }
  }
  if (node.marks && node.marks.length > 0) {
    copy.marks = node.marks.map((mark) => {
      const m: { type: string; attrs?: Record<string, unknown> } = { type: mark.type };
      if (mark.attrs) {
        const cleanMarkAttrs: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(mark.attrs)) {
          if (v !== null && v !== undefined && v !== '' && k !== 'target' && k !== 'rel' && k !== 'class') {
            cleanMarkAttrs[k] = v;
          }
        }
        if (Object.keys(cleanMarkAttrs).length > 0) {
          m.attrs = cleanMarkAttrs;
        }
      }
      return m;
    });
  }
  if (node.content && node.content.length > 0) {
    copy.content = node.content.map(normalizeAst);
  }
  return copy;
}

/**
 * Extrai contagens e referências de todas as entidades semânticas da AST ProseMirror.
 */
export function extractSemanticEntities(ast: JSONContent): SemanticEntities {
  const entities: SemanticEntities = {
    headings: [],
    tables: 0,
    tableRows: 0,
    tableCells: 0,
    images: [],
    links: [],
    codeBlocks: 0,
    blockquotes: 0,
    bulletLists: 0,
    orderedLists: 0,
    hardBreaks: 0,
  };

  function collectText(n: JSONContent): string {
    if (n.text) return n.text;
    if (!n.content) return '';
    return n.content.map(collectText).join('');
  }

  function walk(node: JSONContent) {
    switch (node.type) {
      case 'heading':
        entities.headings.push({
          level: Number(node.attrs?.level ?? 1),
          text: collectText(node).trim(),
        });
        break;
      case 'table':
        entities.tables += 1;
        break;
      case 'tableRow':
        entities.tableRows += 1;
        break;
      case 'tableHeader':
      case 'tableCell':
        entities.tableCells += 1;
        break;
      case 'image':
        entities.images.push({
          src: String(node.attrs?.src ?? ''),
          alt: String(node.attrs?.alt ?? ''),
        });
        break;
      case 'codeBlock':
        entities.codeBlocks += 1;
        break;
      case 'blockquote':
        entities.blockquotes += 1;
        break;
      case 'bulletList':
        entities.bulletLists += 1;
        break;
      case 'orderedList':
        entities.orderedLists += 1;
        break;
      case 'hardBreak':
        entities.hardBreaks += 1;
        break;
      default:
        break;
    }

    if (node.marks) {
      for (const mark of node.marks) {
        if (mark.type === 'link' && mark.attrs?.href) {
          const href = String(mark.attrs.href);
          if (!entities.links.includes(href)) {
            entities.links.push(href);
          }
        }
      }
    }

    if (node.content) {
      for (const child of node.content) {
        walk(child);
      }
    }
  }

  walk(ast);
  return entities;
}

/**
 * Converte Markdown canônico para a árvore JSON (AST) do Tiptap/ProseMirror,
 * validando contra o Schema oficial.
 */
export function parseMarkdownToAst(markdown: string): JSONContent {
  const manager = createCorporateMarkdownManager();
  const normalizedInput = markdown.replace(/\r\n/g, '\n');
  const rawAst = manager.parse(normalizedInput);

  const schema = getSchema(createCorporateEditorExtensions());
  const pmDoc: PMNode = PMNode.fromJSON(schema, rawAst);
  return pmDoc.toJSON() as JSONContent;
}

/**
 * Serializa a árvore JSON (AST) do Tiptap/ProseMirror de volta para Markdown GFM canônico,
 * garantindo:
 * 1. Quebras de linha HardBreak como dois espaços ('  \n') compatíveis com ReportLab
 * 2. Imagens em bloco separadas por quebra dupla ('\n\n') de blocos adjacentes
 * 3. Preservação de caracteres comerciais ('&') sem entidades HTML espúrias fora de tags
 */
export function serializeAstToMarkdown(ast: JSONContent): string {
  const manager = createCorporateMarkdownManager();
  let serialized = manager.serialize(ast);

  // 1. Garante que qualquer hardBreak em barra invertida residual seja convertido para dois espaços ('  \n')
  serialized = serialized.replace(/\\\n/g, '  \n');

  // 2. Garante fechamento de bloco após sintaxe de imagem ![alt](src) quando seguida imediatamente por outro bloco
  serialized = serialized.replace(/(!\[[^\]]*\]\([^)]+\))(?!\n)(\S)/g, '$1\n\n$2');

  // 3. Decodifica &amp; comercial em texto comum para manter compatibilidade com o parser ReportLab do backend
  serialized = serialized.replace(/&amp;/g, '&');

  return serialized.trim();
}

/**
 * Executa um ciclo completo de round-trip (Markdown -> AST1 -> MD1 -> AST2 -> MD2)
 * e retorna os artefatos normalizados e entidades para inspeção e testes automatizados.
 */
export function runMarkdownRoundTrip(markdown: string) {
  const rawAst1 = parseMarkdownToAst(markdown);
  const md1 = serializeAstToMarkdown(rawAst1);
  const rawAst2 = parseMarkdownToAst(md1);
  const md2 = serializeAstToMarkdown(rawAst2);

  const ast1 = normalizeAst(rawAst1);
  const ast2 = normalizeAst(rawAst2);
  const entities1 = extractSemanticEntities(ast1);
  const entities2 = extractSemanticEntities(ast2);

  return {
    ast1,
    md1,
    ast2,
    md2,
    entities1,
    entities2,
    isAstEquivalent: JSON.stringify(ast1) === JSON.stringify(ast2),
    isMarkdownIdempotent: md1 === md2,
  };
}

/**
 * Converte Markdown GFM diretamente para HTML estático compatível com as classes
 * tipográficas institucionais (.ds-prose) e ReportLab.
 */
export function renderMarkdownToHtml(markdown: string): string {
  if (!markdown) return '';
  try {
    const ast = parseMarkdownToAst(markdown);
    const extensions = createCorporateEditorExtensions();
    return generateHTML(ast, extensions);
  } catch (err) {
    console.error('Falha ao renderizar Markdown para HTML:', err);
    return `<div class="p-4 text-xs font-mono bg-red-50 text-red-800">${escapeHtmlText(markdown)}</div>`;
  }
}

