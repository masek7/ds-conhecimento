import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ShellProvider } from '@/features/shell/context/shell-context';
import { AuthProvider } from '@/features/auth/context/auth-context';
import { AppRoutes } from '@/app/router';

function renderAppWithRoutes(initialEntries = ['/']) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider
        initialUser={{
          id: 1,
          username: 'admin',
          display_name: 'Carlos Silva (Admin Global)',
          email: 'carlos.silva@empresa.com',
          is_admin: true,
          global_roles: ['administrador'],
          departments: ['ti', 'rh', 'financeiro'],
          department_roles: {},
        }}
      >
        <ShellProvider>
          <MemoryRouter initialEntries={initialEntries}>
            <AppRoutes />
          </MemoryRouter>
        </ShellProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Funcionalidade dos Botões e Interações da Interface', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    window.localStorage.clear();
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url.includes('/api/navigation/tree')) {
        return new Response(
          JSON.stringify([
            {
              id: 'dept-ti',
              name: 'Tecnologia da Informação',
              slug: 'ti',
              document_count: 1,
              categories: [
                {
                  id: 'cat-erp',
                  name: 'ERP Corporativo',
                  slug: 'erp-corporativo',
                  is_global: false,
                  document_count: 1,
                  documents: [
                    {
                      id: 'doc-1',
                      title: 'POP-ERP-001: Fechamento de Estoque',
                      slug: 'POP-ERP-001',
                      status: 'published',
                      version: 'v2',
                      department_slug: 'ti',
                    },
                  ],
                },
              ],
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }

      if (url.includes('/api/documents/lookup/POP-ERP-001') || url.includes('/api/documents/ti/POP-ERP-001')) {
        return new Response(
          JSON.stringify({
            id: 'doc-1',
            title: 'POP-ERP-001: Fechamento de Estoque',
            slug: 'POP-ERP-001',
            description: 'Rotina contábil e fiscal de virada de mês.',
            status: 'published',
            department: { id: 'dept-ti', name: 'Tecnologia da Informação', slug: 'ti' },
            category: { id: 'cat-erp', name: 'ERP Corporativo', slug: 'erp-corporativo' },
            owner: 'Carlos Silva',
            current_version: {
              id: 'ver-2',
              version_number: 2,
              title_snapshot: 'POP-ERP-001: Fechamento de Estoque',
              content_markdown: '# 1. Objetivo\n\nTexto normativo do procedimento.',
              change_summary: 'Revisão de prazos',
              created_at: '11/11/2026 às 10:00',
              is_published: true,
            },
            versions: [
              {
                id: 'ver-2',
                version_number: 2,
                change_summary: 'Revisão de prazos',
                created_by: 'Carlos Silva',
                created_at: '11/11/2026 10:00',
                is_published: true,
              },
              {
                id: 'ver-1',
                version_number: 1,
                change_summary: 'Versão inicial homologada',
                created_by: 'Maria Gestora',
                created_at: '01/10/2026 14:00',
                is_published: false,
              },
            ],
            comments: [
              {
                id: 'comm-1',
                body: 'Favor validar prazos com o setor fiscal.',
                author: 'Roberto Contador',
                is_resolved: false,
                created_at: '10/11/2026 15:30',
              },
            ],
            tags: ['estoque', 'fiscal', 'sap'],
            can_edit: true,
            can_publish: true,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }

      if (url.includes('/api/search')) {
        return new Response(
          JSON.stringify({
            results: [
              {
                id: 'doc-1',
                title: 'POP-ERP-001: Fechamento de Estoque',
                slug: 'POP-ERP-001',
                department_name: 'Tecnologia da Informação',
                department_slug: 'ti',
                category_name: 'ERP Corporativo',
                version_number: 2,
                status: 'published',
                snippet: 'Conciliação de <mark>estoque</mark> mensal.',
              },
            ],
            total: 1,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }

      if (url.includes('/api/health')) {
        return new Response(
          JSON.stringify({ status: 'healthy', service: 'ds-conhecimento', database: 'connected' }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }

      if (url.includes('/api/departments')) {
        return new Response(
          JSON.stringify([
            { id: 'dept-ti', name: 'Tecnologia da Informação', slug: 'ti', is_active: true },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }

      if (url.includes('/api/categories')) {
        return new Response(
          JSON.stringify([
            { id: 'cat-erp', name: 'ERP Corporativo', slug: 'erp-corporativo', department_id: 'dept-ti' },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ message: 'ok' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    });

    vi.stubGlobal('fetch', fetchMock);
  });

  it('abre a busca Spotlight ao clicar no campo de busca da Sidebar ou pressionar Ctrl+K', async () => {
    renderAppWithRoutes(['/']);

    // Clica na caixa de busca na Sidebar
    const searchBox = screen.getByRole('textbox', { name: /Buscar manuais/i });
    expect(searchBox).toBeInTheDocument();
    fireEvent.click(searchBox);

    // O modal Spotlight deve ser exibido com role="dialog"
    const dialog = await screen.findByRole('dialog', { name: 'Busca Global de Manuais' });
    expect(dialog).toBeInTheDocument();

    // Digita termo de busca
    const input = screen.getByPlaceholderText(/Buscar manuais, procedimentos, POPs/i);
    fireEvent.change(input, { target: { value: 'estoque' } });

    // Aguarda resultado
    await waitFor(() => {
      expect(screen.getByText('POP-ERP-001: Fechamento de Estoque')).toBeInTheDocument();
    });

    // Pressiona Escape para fechar
    fireEvent.keyDown(input, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Busca Global de Manuais' })).toBeNull();
    });
  });

  it('abre o modal "Novo Procedimento" ao clicar no botão da Sidebar', async () => {
    renderAppWithRoutes(['/']);

    const newDocBtn = screen.getByRole('button', { name: /Novo Procedimento/i });
    fireEvent.click(newDocBtn);

    const dialog = await screen.findByRole('dialog', { name: 'Criar Novo Procedimento' });
    expect(dialog).toBeInTheDocument();

    expect(screen.getByText('Novo Procedimento / Manual')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Ex: Manual de Fechamento Fiscal Mensal')).toBeInTheDocument();
  });

  it('abre a gaveta de Histórico e de Comentários no leitor de documentos', async () => {
    renderAppWithRoutes(['/documents/ti/POP-ERP-001']);

    // Aguarda carregar documento
    await screen.findByText('1. Objetivo');

    // Clica no botão Histórico no TopBar
    const historyBtn = screen.getByTitle('Abrir histórico de versões');
    fireEvent.click(historyBtn);

    const versionsDialog = await screen.findByRole('dialog', { name: 'Histórico de Versões' });
    expect(versionsDialog).toBeInTheDocument();
    expect(screen.getByText('Versão v2')).toBeInTheDocument();
    expect(screen.getByText('Versão v1')).toBeInTheDocument();

    // Fecha a gaveta
    fireEvent.click(screen.getByRole('button', { name: 'Fechar gaveta de versões' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Histórico de Versões' })).toBeNull();
    });

    // Clica no botão Comentários no TopBar
    const commentsBtn = screen.getByTitle('Abrir comentários do documento');
    fireEvent.click(commentsBtn);

    const commentsDialog = await screen.findByRole('dialog', { name: 'Comentários e Discussões' });
    expect(commentsDialog).toBeInTheDocument();
    expect(screen.getByText('Favor validar prazos com o setor fiscal.')).toBeInTheDocument();
  });
});
