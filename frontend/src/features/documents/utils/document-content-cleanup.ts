/**
 * Normaliza texto para comparação textual tolerante a acentuação, maiúsculas/minúsculas e pontuação.
 */
function normalizeComparisonText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove acentuação
    .replace(/[^\w\s]/g, ' ') // Substitui pontuações por espaço
    .replace(/\s+/g, ' ') // Colapsa múltiplos espaços
    .trim();
}

export interface DocumentMetadataForCleanup {
  title?: string;
  slug?: string;
  description?: string;
}

/**
 * Remove duplicações do início do conteúdo Markdown que já são apresentadas
 * pelo cabeçalho institucional (título H1 idêntico/equivalente, bloco legado de metadados
 * e parágrafo inicial replicando a descrição cadastrada).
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

  const normTitle = doc.title ? normalizeComparisonText(doc.title) : '';
  const normSlug = doc.slug ? normalizeComparisonText(doc.slug) : '';
  const normDesc = doc.description ? normalizeComparisonText(doc.description) : '';

  // Título limpo sem o código/slug (ex: "Fechamento Mensal de Estoque..." a partir de "POP-ERP-001: Fechamento...")
  const cleanDocTitle =
    doc.title && doc.slug
      ? normalizeComparisonText(doc.title.replace(new RegExp(`^${doc.slug}[:\\s-]*`, 'i'), ''))
      : normTitle;

  const trimmed = markdown.trimStart();

  // 1. Verifica se o markdown começa com um título de nível 1 (# ...)
  const h1Match = trimmed.match(/^#\s+([^\n]+)/);
  if (!h1Match) {
    // Não começa com H1 (ex: começa direto com "## 1. Objetivo" ou texto) -> Preserva intacto!
    return markdown;
  }

  const headingText = h1Match[1].trim();
  const normHeading = normalizeComparisonText(headingText);
  const cleanHeading = doc.slug
    ? normalizeComparisonText(headingText.replace(new RegExp(`^${doc.slug}[:\\s-]*`, 'i'), ''))
    : normHeading;

  // Verifica se o H1 é uma duplicação evidente do título ou slug do documento
  const isExactTitle = normHeading === normTitle;
  const isSlugMatch = normSlug ? normHeading.startsWith(normSlug) : false;
  const isCleanTitleMatch =
    cleanDocTitle.length >= 5 &&
    cleanHeading.length >= 5 &&
    (cleanDocTitle === cleanHeading ||
      cleanDocTitle.includes(cleanHeading) ||
      cleanHeading.includes(cleanDocTitle));
  const isFuzzyTitleMatch =
    normTitle.length >= 5 &&
    normHeading.length >= 5 &&
    (normTitle.includes(normHeading) || normHeading.includes(normTitle));

  const isDuplicateTitle = isExactTitle || isSlugMatch || isCleanTitleMatch || isFuzzyTitleMatch;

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

      if (isExactDesc || isDescSubset) {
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
