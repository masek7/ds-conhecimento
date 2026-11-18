const ALLOWED_TAGS = new Set([
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'strong',
  'em',
  'b',
  'i',
  'u',
  's',
  'del',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'hr',
  'br',
  'a',
  'img',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'div',
  'span',
  'sup',
  'sub',
]);

const ALLOWED_ATTRS: Record<string, Set<string>> = {
  '*': new Set(['class']),
  a: new Set(['href', 'title', 'target', 'rel']),
  img: new Set(['src', 'alt', 'title']),
  ol: new Set(['start', 'type', 'reversed']),
  li: new Set(['value']),
  th: new Set(['colspan', 'rowspan']),
  td: new Set(['colspan', 'rowspan']),
};

export function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) {
    return !trimmed.startsWith('//');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeElementTree(root: Element): void {
  const children = Array.from(root.childNodes);
  for (const child of children) {
    if (child.nodeType === 1) {
      const el = child as Element;
      const tag = el.tagName.toLowerCase();

      if (!ALLOWED_TAGS.has(tag)) {
        // Remove tags perigosas completamente com seu conteúdo executável
        if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object' || tag === 'embed') {
          el.remove();
        } else {
          // Desembrulha tags desconhecidas mantendo apenas texto/filhos permitidos
          sanitizeElementTree(el);
          const frag = el.ownerDocument.createDocumentFragment();
          while (el.firstChild) {
            frag.appendChild(el.firstChild);
          }
          el.replaceWith(frag);
        }
        continue;
      }

      const globalAllowed = ALLOWED_ATTRS['*'];
      const tagAllowed = ALLOWED_ATTRS[tag];
      for (const attr of Array.from(el.attributes)) {
        const attrName = attr.name.toLowerCase();
        if (attrName.startsWith('on') || attrName === 'style') {
          el.removeAttribute(attr.name);
          continue;
        }
        if (!globalAllowed.has(attrName) && !tagAllowed?.has(attrName)) {
          el.removeAttribute(attr.name);
          continue;
        }
        if ((attrName === 'href' || attrName === 'src') && !isSafeUrl(attr.value)) {
          el.removeAttribute(attr.name);
        }
      }

      if (tag === 'a' && el.hasAttribute('href')) {
        el.setAttribute('rel', 'noopener noreferrer');
      }

      sanitizeElementTree(el);
    } else if (child.nodeType !== 3) {
      // Remove comentários HTML ou nós não textuais
      child.parentNode?.removeChild(child);
    }
  }
}

/**
 * Sanitiza HTML gerado pelo motor Markdown antes de inserção no DOM do Leitor,
 * bloqueando scripts, manipuladores on*, URLs javascript:/data: e tags arbitrárias.
 */
export function sanitizeDocumentHtml(html: string): string {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') {
    return escapeHtmlText(html);
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  sanitizeElementTree(doc.body);
  return doc.body.innerHTML;
}
