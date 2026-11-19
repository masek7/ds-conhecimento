/**
 * Normaliza texto para comparação textual tolerante a acentuação, maiúsculas/minúsculas e pontuação.
 */
export function normalizeComparisonText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove acentuação
    .replace(/[^\w\s]/g, ' ') // Substitui pontuações por espaço
    .replace(/\s+/g, ' ') // Colapsa múltiplos espaços
    .trim();
}

/**
 * Extrai o código corporativo do documento (ex: POP-ERP-001, PRO-RH-001, MAN-FIN-001).
 */
export function extractDocumentCode(text?: string | null): string | null {
  if (!text) return null;
  const match = text.trim().match(/^([A-Z]{2,5}(?:-[A-Z0-9]{2,5})*-\d{2,5})[:\s-]*/i);
  return match ? match[1].toUpperCase() : null;
}

/**
 * Extrai o nome legível e limpo do documento para exibição em breadcrumbs,
 * removendo prefixos técnicos redundantes (ex: "POP-ERP-001: " ou slugs).
 */
export function extractCleanTitle(title?: string | null, slug?: string | null): string {
  if (!title) return '';
  let clean = title.trim();
  // Remove código padrão institucional (ex: "POP-ERP-001: " ou "MAN-FIN-001 - ")
  clean = clean.replace(/^([A-Z]{2,5}(?:-[A-Z0-9]{2,5})*-\d{2,5})[:\s-]*/i, '').trim();
  // Remove slug se idêntico ao início
  if (slug) {
    const escapedSlug = slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    clean = clean.replace(new RegExp(`^${escapedSlug}[:\\s-]*`, 'i'), '').trim();
  }
  return clean || title;
}

export interface DocumentMetadataForCleanup {
  title?: string;
  slug?: string;
  description?: string;
}

/**
 * Remove duplicações do início do conteúdo Markdown que já são apresentadas
 * pelo cabeçalho institucional (título H1 idêntico/equivalente pelo código ou assunto,
 * bloco legado de metadados e parágrafo inicial replicando a descrição cadastrada).
 *
 * Preserva integralmente:
 * - Títulos H1 editoriais que sejam distintos do nome/código do documento
 * - Subseções legítimas (H2, H3, etc., como "## 1. Objetivo")
 * - Parágrafos e introduções editoriais que não correspondam à descrição
 */
export function stripDuplicateDocumentHeader(
  markdown: string,
  doc?: DocumentMetadataForCleanup | null
): string {
  if (!markdown || !doc) return markdown;

  const docTitle = doc.title?.trim() || '';
  const docSlug = doc.slug?.trim() || '';
  const docDesc = doc.description?.trim() || '';

  const docCode = extractDocumentCode(docTitle) || extractDocumentCode(docSlug);
  const cleanDocTitle = extractCleanTitle(docTitle, docSlug);

  const normTitle = normalizeComparisonText(docTitle);
  const normSlug = docSlug ? normalizeComparisonText(docSlug) : '';
  const normCleanDocTitle = normalizeComparisonText(cleanDocTitle);
  const normDesc = docDesc ? normalizeComparisonText(docDesc) : '';

  const trimmed = markdown.trimStart();

  // 1. Verifica se o markdown começa com um título de nível 1 (# ...)
  const h1Match = trimmed.match(/^#\s+([^\n]+)/);
  if (!h1Match) {
    // Não começa com H1 (ex: começa direto com "## 1. Objetivo" ou texto) -> Preserva intacto!
    return markdown;
  }

  const headingText = h1Match[1].trim();
  const headingCode = extractDocumentCode(headingText);
  const cleanHeading = extractCleanTitle(headingText, docSlug);

  const normHeading = normalizeComparisonText(headingText);
  const normCleanHeading = normalizeComparisonText(cleanHeading);

  // Regra A: Códigos corporativos idênticos (ex: MAN-FIN-001 no título e no H1)
  const isSameCode = Boolean(docCode && headingCode && docCode === headingCode);

  // Regra B: Título completo ou limpo idêntico
  const isExactTitle = normHeading === normTitle || normCleanHeading === normCleanDocTitle;

  // Regra C: O H1 começa com o código ou slug do documento
  const isCodePrefixMatch = Boolean(docCode && normHeading.startsWith(docCode.toLowerCase()));
  const isSlugPrefixMatch = Boolean(normSlug && normHeading.startsWith(normSlug));

  // Regra D: Sobreposição significativa de assunto entre o H1 e o título cadastrado
  const isHighTitleOverlap =
    normCleanDocTitle.length >= 6 &&
    normCleanHeading.length >= 6 &&
    (normCleanDocTitle.includes(normCleanHeading) ||
      normCleanHeading.includes(normCleanDocTitle) ||
      normTitle.includes(normCleanHeading));

  const isDuplicateTitle =
    isSameCode || isExactTitle || isCodePrefixMatch || isSlugPrefixMatch || isHighTitleOverlap;

  if (!isDuplicateTitle) {
    // Título editorial legítimo e distinto -> Preserva integralmente!
    return markdown;
  }

  // Remove o H1 duplicado
  let remaining = trimmed.slice(h1Match[0].length).trimStart();

  // 2. Verifica se o bloco seguinte é um bloco legado de metadados em blockquote
  // Ex: > **Sistema:** ERP Corporativo  \n> **Responsável:** Controladoria
  const blockquoteMatch = remaining.match(/^>(?:[^\n]+\n?)+/);
  if (blockquoteMatch) {
    const bqContent = blockquoteMatch[0];
    const isMetaBlock =
      /(sistema|respons[aá]vel|classifica[cç][aã]o|p[uú]blico[- ]alvo|aprovador|norma):/i.test(
        bqContent
      );
    if (isMetaBlock) {
      remaining = remaining.slice(blockquoteMatch[0].length).trimStart();
      // Remove separador "---" opcional logo após os metadados legados
      const hrMatch = remaining.match(/^---+\s*\n?/);
      if (hrMatch) {
        remaining = remaining.slice(hrMatch[0].length).trimStart();
      }
    }
  }

  // 3. Verifica se o parágrafo inicial duplica a descrição cadastrada
  if (normDesc && normDesc.length >= 10) {
    // Captura o próximo bloco de texto corrido antes da próxima seção ou quebra dupla
    const nextBlockMatch = remaining.match(/^([^\n#][^\n]+(?:\n[^\n#][^\n]+)*)/);
    if (nextBlockMatch) {
      const nextBlockText = nextBlockMatch[1].trim();
      const normBlock = normalizeComparisonText(nextBlockText);

      const isExactDesc = normBlock === normDesc;
      const isDescSubset =
        normBlock.length >= 15 && (normDesc.includes(normBlock) || normBlock.includes(normDesc));

      // Sobreposição de vocabulário chave (> 60%)
      const descWords = new Set(normDesc.split(' ').filter((w) => w.length > 3));
      const blockWords = normBlock.split(' ').filter((w) => w.length > 3);
      const commonWords = blockWords.filter((w) => descWords.has(w));
      const isHighOverlap =
        blockWords.length > 0 && commonWords.length / blockWords.length >= 0.6;

      if (isExactDesc || isDescSubset || isHighOverlap) {
        remaining = remaining.slice(nextBlockMatch[0].length).trimStart();
      }
    }
  }

  // Remove divisor horizontal "---" residual se existir antes da primeira seção real
  const residualHr = remaining.match(/^---+\s*\n?/);
  if (residualHr) {
    remaining = remaining.slice(residualHr[0].length).trimStart();
  }

  return remaining.trimStart();
}
