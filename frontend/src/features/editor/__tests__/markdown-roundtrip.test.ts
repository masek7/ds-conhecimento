import { describe, it, expect } from 'vitest';
import {
  parseMarkdownToAst,
  serializeAstToMarkdown,
  normalizeAst,
  extractSemanticEntities,
  runMarkdownRoundTrip,
  renderMarkdownToHtml,
} from '../config/markdown-engine';
import { sanitizeDocumentHtml } from '@/features/documents/utils/sanitize-html';
import { SLASH_COMMANDS, filterSlashCommands } from '../components/slash-command-menu';
import { ALL_MARKDOWN_FIXTURES } from './fixtures';

describe('Motor Tiptap 3 + @tiptap/markdown — Customizações Obrigatórias e Round-Trip', () => {
  describe('1. Preservação das Customizações Obrigatórias (HardBreak e CorporateImage)', () => {
    it('deve serializar HardBreak como dois espaços seguidos de quebra de linha ("  \\n") e nunca como barra invertida ("\\\\\\n")', () => {
      const calloutWithHardBreak = [
        '> **Sistema:** ERP Corporativo (Módulo Fiscal / Estoque)  ',
        '> **Responsável:** Controladoria & TI',
      ].join('\n');

      const result = runMarkdownRoundTrip(calloutWithHardBreak);

      expect(result.md1).not.toContain('\\\n');
      expect(result.md1).toContain('  \n');
      expect(result.md1).toContain('Controladoria & TI');
      expect(result.md1).not.toContain('&amp;');
      expect(result.ast1).toEqual(result.ast2);
      expect(result.md1).toBe(result.md2);
    });

    it('deve manter CorporateImage como bloco separado (inline: false) garantindo linha em branco antes do bloco seguinte', () => {
      const imageBeforeHeadingAndCode = `# Evidência de Tela

![Tela de Fechamento](/api/media/fechamento.png)

## Próximo Passo

\`\`\`sql
SELECT 1;
\`\`\``;

      const result = runMarkdownRoundTrip(imageBeforeHeadingAndCode);

      // Verifica que a imagem não colapsou na mesma linha do heading seguinte
      expect(result.md1).toContain('![Tela de Fechamento](/api/media/fechamento.png)\n\n## Próximo Passo');
      expect(result.ast1).toEqual(result.ast2);
      expect(result.md1).toBe(result.md2);
      expect(result.entities1.images).toEqual([
        { src: '/api/media/fechamento.png', alt: 'Tela de Fechamento' },
      ]);
      expect(result.entities2.images).toEqual(result.entities1.images);
    });
  });

  describe('2. Testes Permanentes de Round-Trip nas 18 Fixtures (10 Seed + 6 Sintéticas GFM + 2 Reais Anonimizadas)', () => {
    it.each(ALL_MARKDOWN_FIXTURES)(
      '[$id] ($category) preserva equivalência de AST (AST1 === AST2), idempotência (MD1 === MD2) e entidades semânticas',
      (fixture) => {
        const result = runMarkdownRoundTrip(fixture.md);

        // Invariante 1: Equivalência estrutural da AST ProseMirror após round-trip
        expect(result.ast2).toEqual(result.ast1);

        // Invariante 2: Idempotência da serialização Markdown (MD1 === MD2)
        expect(result.md2).toBe(result.md1);

        // Invariante 3: Preservação integral de entidades (tabelas, imagens, links, listas, blocos de código, callouts)
        expect(result.entities2).toEqual(result.entities1);

        // Garantia adicional para o gerador de PDF (ReportLab): sem artefatos HTML (&amp;) ou barra invertida de quebra
        expect(result.md1).not.toContain('&amp;');
        expect(result.md1).not.toContain('\\\n');
      }
    );
  });

  describe('3. Verificação Explícita de Contagem de Entidades por Tipo', () => {
    it('extrai e preserva todas as células de tabelas GFM, imagens /api/media/* e links', () => {
      const compositeFixture = ALL_MARKDOWN_FIXTURES.find(
        (f) => f.id === 'SYNTH-16-FULL-COMPOSITE-DOCUMENT'
      )!;
      const ast = normalizeAst(parseMarkdownToAst(compositeFixture.md));
      const entities = extractSemanticEntities(ast);

      expect(entities.tables).toBe(1);
      expect(entities.tableRows).toBe(3);
      expect(entities.tableCells).toBe(9);
      expect(entities.images).toEqual([
        { src: '/api/media/arquitetura-erp-crm.png', alt: 'Arquitetura de Integração' },
      ]);
      expect(entities.links).toEqual([
        '/documents/1',
        'https://www.gov.br/receitafederal',
      ]);
      expect(entities.codeBlocks).toBe(1);
      expect(entities.blockquotes).toBe(1);

      const reserialized = serializeAstToMarkdown(parseMarkdownToAst(compositeFixture.md));
      const astAfter = normalizeAst(parseMarkdownToAst(reserialized));
      expect(extractSemanticEntities(astAfter)).toEqual(entities);
    });

    it('deve preservar o atributo start em listas ordenadas separadas por imagens após sanitização', () => {
      const md = [
        '7. Após isso, clicar em fechar.',
        '8. Agora deverá ser feito o upload do arquivo zip.',
        '',
        '![Tela Upload](/api/media/upload.png)',
        '',
        '9. Após isso, clicar no botão logo abaixo.',
        '',
        '![Tela Botao](/api/media/botao.png)',
        '',
        '10. Depois confirmar e aguardar a importação.',
      ].join('\n');

      const sanitized = sanitizeDocumentHtml(renderMarkdownToHtml(md));
      expect(sanitized).toContain('<ol start="7">');
      expect(sanitized).toContain('<ol start="9">');
      expect(sanitized).toContain('<ol start="10">');
    });

    it('deve preservar barras invertidas e entidades &amp; dentro de blocos de código cercados durante round-trip', () => {
      const codeMd = [
        '```bash',
        'curl -X POST \\',
        '  "https://api.corp/xml?a=1&amp;b=2"',
        '```',
      ].join('\n');

      const result = runMarkdownRoundTrip(codeMd);
      expect(result.md1).toContain('curl -X POST \\\n');
      expect(result.md1).toContain('&amp;');
    });

    it('deve filtrar comandos do menu Slash (/) ignorando acentos e caixa', () => {
      expect(SLASH_COMMANDS.length).toBeGreaterThanOrEqual(10);
      expect(filterSlashCommands('titulo').map((c) => c.id)).toEqual(
        expect.arrayContaining(['heading-1', 'heading-2', 'heading-3'])
      );
      expect(filterSlashCommands('TABELA').map((c) => c.id)).toContain('table');
      expect(filterSlashCommands('img').map((c) => c.id)).toContain('image');
      expect(filterSlashCommands('citacao').map((c) => c.id)).toContain('blockquote');
    });
  });
});
