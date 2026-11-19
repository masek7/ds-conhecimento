import * as React from 'react';

interface SnippetSegment {
  text: string;
  highlighted: boolean;
}

function decodeBasicHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'");
}

/**
 * Analisa um snippet permitindo exclusivamente marcações exatas `<mark>...</mark>`
 * sem atributos. Qualquer outra tag HTML, script ou atributo de evento é tratado
 * estritamente como texto literal, prevenindo XSS sem uso de dangerouslySetInnerHTML.
 */
export function parseSafeSnippet(snippet: string): SnippetSegment[] {
  if (!snippet) return [];

  const segments: SnippetSegment[] = [];
  const openTag = '<mark>';
  const closeTag = '</mark>';
  const lower = snippet.toLowerCase();

  let cursor = 0;
  while (cursor < snippet.length) {
    const openIdx = lower.indexOf(openTag, cursor);
    if (openIdx === -1) {
      segments.push({ text: decodeBasicHtmlEntities(snippet.slice(cursor)), highlighted: false });
      break;
    }

    if (openIdx > cursor) {
      segments.push({
        text: decodeBasicHtmlEntities(snippet.slice(cursor, openIdx)),
        highlighted: false,
      });
    }

    const contentStart = openIdx + openTag.length;
    const closeIdx = lower.indexOf(closeTag, contentStart);
    if (closeIdx === -1) {
      // Tag <mark> sem fechamento: trata o restante como texto literal para evitar marcação malformada
      segments.push({ text: decodeBasicHtmlEntities(snippet.slice(openIdx)), highlighted: false });
      break;
    }

    const innerText = decodeBasicHtmlEntities(snippet.slice(contentStart, closeIdx));
    if (innerText.length > 0) {
      segments.push({ text: innerText, highlighted: true });
    }
    cursor = closeIdx + closeTag.length;
  }

  return segments;
}

export interface SafeSnippetProps {
  snippet: string;
  className?: string;
}

export function SafeSnippet({ snippet, className }: SafeSnippetProps) {
  const segments = React.useMemo(() => parseSafeSnippet(snippet), [snippet]);

  return (
    <p className={className}>
      {segments.map((seg, idx) =>
        seg.highlighted ? (
          <mark
            key={idx}
            className="rounded-sm bg-amber-100 px-0.5 font-medium text-amber-950 dark:bg-amber-500/25 dark:text-amber-200"
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        )
      )}
    </p>
  );
}
