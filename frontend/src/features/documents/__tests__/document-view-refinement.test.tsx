import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ShellProvider } from '@/features/shell/context/shell-context';
import { AuthProvider } from '@/features/auth/context/auth-context';
import { AppRoutes } from '@/app/router';
import type { DocumentDetails } from '@/features/documents/api/documents-api';

const MOCK_DOCUMENT_WITH_HEADINGS: DocumentDetails = {
  id: 'doc-long-001',
  slug: 'POP-ERP-001',
  title: 'POP-ERP-001: Fechamento Mensal de Estoque e Apuração Fiscal',
  description: 'Procedimento operacional para conferência contábil e apuração fiscal.',
  status: 'published',
  department: {
    id: 'dept-ti',
    name: 'Tecnologia da Informação',
    slug: 'ti',
  },
  category: {
    id: 'cat-erp',
    name: 'ERP Corporativo (SAP / Protheus)',
    slug: 'erp-corporativo',
  },
  owner: 'Carlos Silva (Analista Sênior)',
  current_version: {
    id: 'ver-2',
    version_number: 2,
    title_snapshot: 'POP-ERP-001: Fechamento Mensal de Estoque',
    content_markdown: `## 1. Objetivo\nDefinir as rotinas mensais de fechamento.\n\n### 1.1 Escopo\nAplica-se a todas as filiais.\n\n## 2. Responsabilidades\nContabilidade e TI.\n\n## 3. Procedimento Operacional\nPasso a passo detalhado.`,
    created_at: '11/11/2026 às 14:00',
    is_published: true,
  },
  versions: [
    {
      id: 'ver-2',
      version_number: 2,
      change_summary: 'Revisão semestral',
      created_by: 'Carlos Silva',
      created_at: '11/11/2026 14:00',
      is_published: true,
    },
  ],
  comments: [
    {
      id: 'comm-1',
      body: 'Validado pelo setor contábil.',
      author: 'Roberto Auditor',
      is_resolved: false,
      created_at: '11/11/2026 15:00',
    },
  ],
  tags: ['estoque', 'fiscal', 'sap'],
  can_edit: true,
  can_publish: false,
};

const MOCK_DOCUMENT_SHORT_NO_HEADINGS: DocumentDetails = {
  id: 'doc-short-002',
  slug: 'NOT-COM-002',
  title: 'Nota Rápida sobre Horário de Suporte',
  description: undefined,
  status: 'published',
  department: {
    id: 'dept-ti',
    name: 'Tecnologia da Informação',
    slug: 'ti',
  },
  category: {
    id: 'cat-geral',
    name: 'Geral',
    slug: 'geral',
  },
  owner: 'Equipe de Suporte',
  current_version: {
    id: 'ver-1',
    version_number: 1,
    title_snapshot: 'Nota Rápida sobre Horário de Suporte',
    content_markdown: 'O suporte técnico corporativo opera de segunda a sexta-feira, das 08h às 18h.',
    created_at: '10/11/2026 às 08:30',
    is_published: true,
  },
  versions: [
    {
      id: 'ver-1',
      version_number: 1,
      change_summary: 'Publicação inicial',
      created_by: 'Suporte',
      created_at: '10/11/2026 08:30',
      is_published: true,
    },
  ],
  comments: [],
  tags: [],
  can_edit: false, // Usuário sem permissão de edição
  can_publish: false,
};

function renderReaderTestApp(
  initialRoute: string,
  docMock: DocumentDetails = MOCK_DOCUMENT_WITH_HEADINGS
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  const fetchMock = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
    const url = String(input);

    if (url.includes('/api/navigation/tree')) {
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }

    if (url.includes('/api/health')) {
      return new Response(
        JSON.stringify({ status: 'healthy', database: 'connected' }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }

    if (url.includes('/api/documents/')) {
      return new Response(JSON.stringify(docMock), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ status: 'ok' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });

  vi.stubGlobal('fetch', fetchMock);

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider
        initialUser={{
          id: 1,
          username: 'admin',
          display_name: 'Carlos Silva (Administrador)',
          email: 'carlos.silva@empresa.com',
          is_admin: true,
          global_roles: ['administrador'],
          departments: ['ti'],
          department_roles: {},
        }}
      >
        <ShellProvider>
          <MemoryRouter initialEntries={[initialRoute]}>
            <AppRoutes />
          </MemoryRouter>
        </ShellProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Refatoração da Interface de Visualização de Documentos (Critérios 1 a 10)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('1. As ações Exportar PDF e Editar Documento aparecem apenas uma vez (na barra superior)', async () => {
    renderReaderTestApp('/documents/ti/POP-ERP-001', MOCK_DOCUMENT_WITH_HEADINGS);

    // Aguarda carregar documento
    await screen.findByText('1. Objetivo');

    // "Exportar PDF" deve existir estritamente uma única vez em toda a página
    const exportPdfButtons = screen.getAllByRole('button', { name: /Exportar PDF/i });
    expect(exportPdfButtons).toHaveLength(1);

    // "Editar Documento" deve existir estritamente uma única vez em toda a página
    const editDocLinks = screen.getAllByRole('link', { name: /Editar Documento/i });
    expect(editDocLinks).toHaveLength(1);
    expect(editDocLinks[0]).toHaveAttribute('href', '/documents/ti/POP-ERP-001/edit');
  });

  it('2. Histórico e Comentários não são duplicados no painel lateral', async () => {
    renderReaderTestApp('/documents/ti/POP-ERP-001', MOCK_DOCUMENT_WITH_HEADINGS);

    await screen.findByText('1. Objetivo');

    // Botões de Histórico e Comentários existem apenas na barra superior
    const historyButtons = screen.getAllByRole('button', { name: /Histórico/i });
    expect(historyButtons).toHaveLength(1);

    const commentsButtons = screen.getAllByRole('button', { name: /Comentários/i });
    expect(commentsButtons).toHaveLength(1);
    expect(within(commentsButtons[0]).getByText('(1)')).toBeInTheDocument();
  });

  it('3. As permissões continuam determinando a disponibilidade das ações (ex: leitor sem permissão não vê Editar)', async () => {
    renderReaderTestApp('/documents/ti/NOT-COM-002', MOCK_DOCUMENT_SHORT_NO_HEADINGS);

    // Aguarda carregar documento
    await screen.findByText('Nota Rápida sobre Horário de Suporte');

    // Como can_edit é false, o botão Editar Documento NÃO deve estar presente
    const editDocLinks = screen.queryAllByRole('link', { name: /Editar Documento/i });
    expect(editDocLinks).toHaveLength(0);

    // Ações públicas como Exportar PDF permanecem disponíveis
    expect(screen.getByRole('button', { name: /Exportar PDF/i })).toBeInTheDocument();
  });

  it('4. O índice lateral aparece quando existem subseções', async () => {
    renderReaderTestApp('/documents/ti/POP-ERP-001', MOCK_DOCUMENT_WITH_HEADINGS);

    await screen.findByText('1. Objetivo');

    // O índice lateral "Neste Procedimento" deve ser exibido com aria-label específico
    const aside = screen.getByLabelText('Sumário do documento');
    expect(aside).toBeInTheDocument();
    expect(within(aside).getByText('Neste Procedimento')).toBeInTheDocument();

    // Deve listar as seções extraídas
    expect(within(aside).getByText('1. Objetivo')).toBeInTheDocument();
    expect(within(aside).getByText('1.1 Escopo')).toBeInTheDocument();
    expect(within(aside).getByText('2. Responsabilidades')).toBeInTheDocument();
    expect(within(aside).getByText('3. Procedimento Operacional')).toBeInTheDocument();
  });

  it('5. O índice lateral desaparece completamente quando não existem subseções', async () => {
    renderReaderTestApp('/documents/ti/NOT-COM-002', MOCK_DOCUMENT_SHORT_NO_HEADINGS);

    await screen.findByText('Nota Rápida sobre Horário de Suporte');

    // Quando não há títulos/subseções, nenhum sumário lateral deve existir no DOM
    expect(screen.queryByLabelText('Sumário do documento')).toBeNull();
    expect(screen.queryByText('Neste Procedimento')).toBeNull();
  });

  it('6. Os links do índice navegam para os títulos corretos e suportam scrollIntoView', async () => {
    renderReaderTestApp('/documents/ti/POP-ERP-001', MOCK_DOCUMENT_WITH_HEADINGS);

    await screen.findByText('1. Objetivo');

    const aside = screen.getByLabelText('Sumário do documento');
    const linkObjetivo = within(aside).getByRole('link', { name: '1. Objetivo' });
    expect(linkObjetivo).toHaveAttribute('href', expect.stringMatching(/^#secao-/));

    // Mock do scrollIntoView no elemento de destino
    const headingTarget = document.getElementById(linkObjetivo.getAttribute('href')!.replace('#', ''));
    expect(headingTarget).not.toBeNull();
    const scrollSpy = vi.fn();
    headingTarget!.scrollIntoView = scrollSpy;

    fireEvent.click(linkObjetivo);
    expect(scrollSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
  });

  it('7. Documentos curtos não possuem altura artificial excessiva (sem min-h artificial)', async () => {
    renderReaderTestApp('/documents/ti/NOT-COM-002', MOCK_DOCUMENT_SHORT_NO_HEADINGS);

    await screen.findByText('Nota Rápida sobre Horário de Suporte');

    const article = document.querySelector('article.ds-prose');
    expect(article).not.toBeNull();
    // Garante que a classe antiga min-h-[300px] foi eliminada
    expect(article?.className).not.toContain('min-h-[');
  });

  it('8. Documentos extensos continuam apresentando leitura e hierarquia corretas', async () => {
    renderReaderTestApp('/documents/ti/POP-ERP-001', MOCK_DOCUMENT_WITH_HEADINGS);

    await screen.findByText('1. Objetivo');

    // Hierarquia 1 a 6 no cabeçalho do documento (dentro do <header> do documento)
    const docHeader = screen.getByTestId('document-header');
    const hScope = within(docHeader);

    // 1. Status
    expect(hScope.getByText('Publicado Oficial')).toBeInTheDocument();
    // 2. Versão e Data
    expect(hScope.getByText('v2')).toBeInTheDocument();
    expect(hScope.getByText(/Atualizado em 11\/11\/2026/i)).toBeInTheDocument();
    // 3. Título
    expect(hScope.getByRole('heading', { level: 1, name: /POP-ERP-001: Fechamento Mensal/i })).toBeInTheDocument();
    // 4. Descrição
    expect(hScope.getByText('Procedimento operacional para conferência contábil e apuração fiscal.')).toBeInTheDocument();
    // 5. Metadados
    expect(hScope.getByText('Tecnologia da Informação')).toBeInTheDocument();
    expect(hScope.getByText('ERP Corporativo (SAP / Protheus)')).toBeInTheDocument();
    expect(hScope.getByText('Carlos Silva (Analista Sênior)')).toBeInTheDocument();
    // 6. Tags
    expect(hScope.getByText('#estoque')).toBeInTheDocument();
    expect(hScope.getByText('#fiscal')).toBeInTheDocument();
    expect(hScope.getByText('#sap')).toBeInTheDocument();
  });

  it('9. O layout permanece funcional em diferentes larguras de tela (sumário responsivo no mobile)', async () => {
    renderReaderTestApp('/documents/ti/POP-ERP-001', MOCK_DOCUMENT_WITH_HEADINGS);

    await screen.findByText('1. Objetivo');

    // Em telas mobile, o <details> com sumário retrátil está presente
    const mobileSummary = screen.getByText(/Neste Procedimento \(4 seções\)/i);
    expect(mobileSummary).toBeInTheDocument();
  });

  it('10. Nenhuma funcionalidade existente foi quebrada (abertura de gavetas via TopBar)', async () => {
    renderReaderTestApp('/documents/ti/POP-ERP-001', MOCK_DOCUMENT_WITH_HEADINGS);

    await screen.findByText('1. Objetivo');

    // Abrir gaveta de versões
    const historyBtn = screen.getByRole('button', { name: /Histórico/i });
    fireEvent.click(historyBtn);

    const versionsDialog = await screen.findByRole('dialog', { name: 'Histórico de Versões' });
    expect(versionsDialog).toBeInTheDocument();

    // Fechar gaveta
    fireEvent.click(screen.getByRole('button', { name: 'Fechar gaveta de versões' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Histórico de Versões' })).toBeNull();
    });

    // Abrir gaveta de comentários
    const commentsBtn = screen.getByRole('button', { name: /Comentários/i });
    fireEvent.click(commentsBtn);

    const commentsDialog = await screen.findByRole('dialog', { name: 'Comentários e Discussões' });
    expect(commentsDialog).toBeInTheDocument();
    expect(screen.getByText('Validado pelo setor contábil.')).toBeInTheDocument();
  });

  it('11. Elimina duplicação inicial de título entre cabeçalho e artigo, iniciando na primeira seção real', async () => {
    const docWithDuplicateTitleInBody: DocumentDetails = {
      ...MOCK_DOCUMENT_WITH_HEADINGS,
      current_version: {
        ...MOCK_DOCUMENT_WITH_HEADINGS.current_version,
        content_markdown: `# POP-ERP-001: Fechamento Mensal de Estoque e Apuração Fiscal\n\nProcedimento operacional para conferência contábil e apuração fiscal.\n\n## 1. Objetivo\nPadronizar a rotina.`,
      },
    };

    renderReaderTestApp('/documents/ti/POP-ERP-001', docWithDuplicateTitleInBody);

    await screen.findByText('1. Objetivo');

    const article = document.querySelector('article.ds-prose');
    expect(article).not.toBeNull();

    // O cabeçalho possui o H1 oficial
    const docHeader = screen.getByTestId('document-header');
    expect(within(docHeader).getByRole('heading', { level: 1 })).toHaveTextContent(
      'POP-ERP-001: Fechamento Mensal de Estoque e Apuração Fiscal'
    );

    // O interior do artigo NÃO repete o H1
    expect(within(article as HTMLElement).queryByRole('heading', { level: 1 })).toBeNull();
    // E o artigo começa diretamente pela primeira seção H2
    expect(within(article as HTMLElement).getByRole('heading', { level: 2 })).toHaveTextContent(
      '1. Objetivo'
    );
  });

  it('12. Preserva títulos editoriais H1 legítimos quando diferentes do nome cadastrado', async () => {
    const docWithDistinctEditorialH1: DocumentDetails = {
      ...MOCK_DOCUMENT_WITH_HEADINGS,
      title: 'POP-TI-099: Norma de Nuvem',
      current_version: {
        ...MOCK_DOCUMENT_WITH_HEADINGS.current_version,
        content_markdown: `# Guia de Melhores Práticas em Nuvem Pública\n\n## 1. Escopo\nDiretrizes de segurança.`,
      },
    };

    renderReaderTestApp('/documents/ti/POP-TI-099', docWithDistinctEditorialH1);

    await screen.findByText('1. Escopo');

    const article = document.querySelector('article.ds-prose');
    expect(article).not.toBeNull();

    // Como o H1 é um título editorial legítimo diferente, ele é preservado dentro do artigo
    expect(
      within(article as HTMLElement).getByRole('heading', {
        level: 1,
        name: 'Guia de Melhores Práticas em Nuvem Pública',
      })
    ).toBeInTheDocument();
  });

  it('13. Trunca nomes extensos no breadcrumb com reticências e disponibiliza nome completo em tooltip (title)', async () => {
    const docWithExtremelyLongName: DocumentDetails = {
      ...MOCK_DOCUMENT_WITH_HEADINGS,
      title: 'Manual Normativo Ultra Detalhado com Nome Excessivamente Longo para Teste de Truncamento no Breadcrumb Corporativo',
    };

    renderReaderTestApp('/documents/ti/POP-ERP-001', docWithExtremelyLongName);

    await screen.findByText('1. Objetivo');

    const breadcrumbNav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    const currentBreadcrumbSpan = within(breadcrumbNav).getByText(/Manual Normativo Ultra Detalhado/i);

    // Garante que a classe de truncamento com reticências está aplicada
    expect(currentBreadcrumbSpan.className).toContain('truncate');

    // Garante que o atributo title para tooltip nativo com o nome completo está presente
    expect(currentBreadcrumbSpan).toHaveAttribute(
      'title',
      'Manual Normativo Ultra Detalhado com Nome Excessivamente Longo para Teste de Truncamento no Breadcrumb Corporativo'
    );
  });
});
