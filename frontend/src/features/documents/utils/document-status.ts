import type { BadgeVariant } from '@/components/ui/badge';

export interface DocumentStatusMeta {
  label: string;
  badgeVariant: BadgeVariant;
}

const STATUS_META_MAP: Record<string, DocumentStatusMeta> = {
  published: { label: 'Publicado', badgeVariant: 'published' },
  in_review: { label: 'Em revisão', badgeVariant: 'in_review' },
  draft: { label: 'Rascunho', badgeVariant: 'draft' },
  archived: { label: 'Arquivado', badgeVariant: 'archived' },
};

/**
 * Mapeia o status editorial retornado pelo backend para rótulo e variante visual.
 * Status desconhecidos ou ausentes nunca são classificados incorretamente como Rascunho.
 */
export function getDocumentStatusMeta(status?: string | null): DocumentStatusMeta {
  if (!status) {
    return { label: 'Status desconhecido', badgeVariant: 'default' };
  }
  return STATUS_META_MAP[status] ?? { label: 'Status desconhecido', badgeVariant: 'default' };
}
