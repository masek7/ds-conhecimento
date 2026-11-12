import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/features/auth/context/auth-context';
import type { AuthUser } from '@/features/auth/types/auth.types';
import { ShellProvider } from '@/features/shell/context/shell-context';
import { AppRoutes } from '@/app/router';

const DEFAULT_TEST_ADMIN_USER: AuthUser = {
  id: 1,
  username: 'admin',
  display_name: 'Carlos Silva',
  email: 'carlos.silva@empresa.com',
  departments: ['Tecnologia da Informação', 'Recursos Humanos', 'Financeiro & Controladoria'],
  is_admin: true,
  global_roles: ['Administrador'],
  department_roles: {
    'Tecnologia da Informação': ['Gestor de Departamento'],
  },
};

function renderShellWithRouter(
  initialEntries: string[] = ['/'],
  initialUser: AuthUser = DEFAULT_TEST_ADMIN_USER
) {
  const testQueryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={testQueryClient}>
      <AuthProvider initialUser={initialUser}>
        <ShellProvider>
          <MemoryRouter initialEntries={initialEntries}>
            <AppRoutes />
          </MemoryRouter>
        </ShellProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Etapa 2A — Layout Shell (Sidebar Responsiva, TopBar, Breadcrumbs, Rotas, Acessibilidade e Estados)', () => {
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
              id: 'ti',
              name: 'Tecnologia da Informação',
              slug: 'ti',
              document_count: 1,
              categories: [
                {
                  id: 'erp',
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
            {
              id: 'rh',
              name: 'Recursos Humanos',
              slug: 'rh',
              document_count: 1,
              categories: [],
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.includes('/api/documents')) {
        return new Response(
          JSON.stringify([
            {
              id: 'pop-erp-001',
              slug: 'POP-ERP-001',
              title: 'POP-ERP-001: Fechamento de Estoque',
              department_name: 'Tecnologia da Informação',
              department_slug: 'ti',
              category_name: 'ERP Corporativo',
              published_version_number: 2,
              latest_version_number: 2,
              status: 'published',
              updated_at: '12/11/2026 10:00',
              tags: ['erp'],
              can_edit: true,
              can_publish: true,
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.includes('/api/auth/users')) {
        return new Response(
          JSON.stringify([
            {
              username: 'admin',
              display_name: 'Carlos Silva (Admin Global)',
              email: 'carlos.silva@empresa.com',
              is_current: true,
              global_roles: ['Administrador'],
              departments: ['Tecnologia da Informação'],
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          status: 'healthy',
          service: 'ds-conhecimento',
          database: 'connected',
        }),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }
      );
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  it('renderiza a marca oficial DS Conhecimento, Sidebar, TopBar, Breadcrumbs e telemetria real da API (/api/health)', async () => {
    renderShellWithRouter(['/']);

    expect(screen.getByLabelText('Símbolo DS Conhecimento')).toBeInTheDocument();
    expect(screen.getByText('DI-SANTINNI')).toBeInTheDocument();

    const breadcrumbNav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(breadcrumbNav).getByText('Acervo Corporativo')).toHaveAttribute(
      'aria-current',
      'page'
    );

    // Verifica que apenas os layouts Slite (padrão) e Linear existem no TopBar (Outline foi descontinuado)
    const layoutGroup = screen.getByRole('group', {
      name: 'Alternar visualização do catálogo',
    });
    expect(within(layoutGroup).getByRole('button', { name: 'Slite' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(within(layoutGroup).getByRole('button', { name: 'Linear' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(within(layoutGroup).queryByRole('button', { name: /Outline/i })).toBeNull();

    // Verifica integração com /api/health
    await waitFor(() => {
      expect(screen.getByText('API Online')).toBeInTheDocument();
    });
    expect(
      screen.getByText(/Serviço "ds-conhecimento" ativo • Banco de dados: connected/i)
    ).toBeInTheDocument();
  });

  it('alterna entre a visualização Slite (padrão) e Linear no catálogo e persiste em localStorage', async () => {
    renderShellWithRouter(['/']);

    expect(await screen.findByTestId('catalog-layout-slite')).toBeInTheDocument();

    const linearBtn = screen.getByRole('button', { name: 'Linear' });
    fireEvent.click(linearBtn);

    expect(screen.getByTestId('catalog-layout-linear')).toBeInTheDocument();
    expect(window.localStorage.getItem('ds_catalog_layout')).toBe('linear');
  });

  it('suporta navegação direta por URL atualizando Breadcrumbs e ações contextuais do TopBar (Catálogo -> Sistema -> Leitor -> Editor)', () => {
    const { unmount } = renderShellWithRouter([
      '/departments/ti/categories/erp-corporativo',
    ]);

    const breadcrumbNav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(breadcrumbNav).getByText('Acervo Corporativo')).toBeInTheDocument();
    expect(within(breadcrumbNav).getByText('Tecnologia da Informação')).toBeInTheDocument();
    expect(
      within(breadcrumbNav).getByText('ERP Corporativo (SAP / Protheus)')
    ).toHaveAttribute('aria-current', 'page');

    unmount();

    // Navegação direta para visualização de documento (/documents/POP-ERP-001)
    const { unmount: unmountReader } = renderShellWithRouter([
      '/documents/POP-ERP-001',
    ]);
    expect(screen.getByRole('link', { name: /Editar Documento/i })).toHaveAttribute(
      'href',
      '/documents/POP-ERP-001/edit'
    );
    unmountReader();

    // Navegação direta para edição de documento (/documents/POP-ERP-001/edit)
    renderShellWithRouter(['/documents/POP-ERP-001/edit']);
    expect(screen.getByRole('button', { name: 'Salvar Rascunho' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Publicar Versão' })).toBeInTheDocument();
  });

  it('abre e fecha o Drawer responsivo da Sidebar em telas compactas (< 1024px) via botão, backdrop, navegação e tecla Escape', async () => {
    renderShellWithRouter(['/']);

    const openDrawerBtn = screen.getByRole('button', { name: 'Abrir menu lateral' });
    fireEvent.click(openDrawerBtn);

    const mobileDialog = screen.getByRole('dialog', { name: 'Menu de navegação' });
    expect(mobileDialog).toBeInTheDocument();
    expect(mobileDialog).toHaveAttribute('aria-modal', 'true');

    // Pressionar Escape deve fechar o drawer
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Menu de navegação' })).toBeNull();

    // Reabre e fecha ao clicar no backdrop
    fireEvent.click(openDrawerBtn);
    expect(screen.getByRole('dialog', { name: 'Menu de navegação' })).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('mobile-sidebar-backdrop'));
    expect(screen.queryByRole('dialog', { name: 'Menu de navegação' })).toBeNull();

    // Reabre e fecha automaticamente ao navegar para um departamento dentro do Drawer
    fireEvent.click(openDrawerBtn);
    const dialog = screen.getByRole('dialog', { name: 'Menu de navegação' });
    const deptLink = await within(dialog).findByRole('link', { name: /Recursos Humanos/i });
    fireEvent.click(deptLink);
    expect(screen.queryByRole('dialog', { name: 'Menu de navegação' })).toBeNull();
  });

  it('valida acessibilidade básica (landmarks ARIA, navegação por teclado e recolhimento da Sidebar em resoluções de notebook)', () => {
    renderShellWithRouter(['/']);

    // Landmarks semânticos obrigatórios
    expect(
      screen.getByRole('complementary', { name: 'Navegação lateral corporativa' })
    ).toBeInTheDocument();
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument();

    // Recolhimento e expansão da Sidebar em telas de notebook/desktop (>= 1024px)
    const desktopSidebar = screen.getByRole('complementary', {
      name: 'Navegação lateral corporativa',
    });
    expect(desktopSidebar.className).toContain('lg:w-[260px]');

    const collapseBtn = screen.getByRole('button', { name: 'Recolher barra lateral' });
    fireEvent.click(collapseBtn);
    expect(desktopSidebar.className).toContain('lg:w-0');

    const expandBtn = screen.getByRole('button', { name: 'Expandir barra lateral' });
    expect(expandBtn).toBeInTheDocument();
    fireEvent.click(expandBtn);
    expect(desktopSidebar.className).toContain('lg:w-[260px]');
  });

  it('exibe corretamente os estados institucionais de Carregamento (Loading), Erro (Error com retry) e Rota 404', async () => {
    const { unmount } = renderShellWithRouter(['/']);

    // Estado de Carregamento
    fireEvent.click(screen.getByRole('button', { name: 'Carregando' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Carregando catálogo corporativo...'
    );

    // Estado de Erro e recuperação via "Tentar Novamente"
    fireEvent.click(screen.getByRole('button', { name: 'Erro' }));
    const alertBox = screen.getByRole('alert');
    expect(alertBox).toHaveTextContent('HTTP 503');
    fireEvent.click(within(alertBox).getByRole('button', { name: /Tentar Novamente/i }));
    expect(await screen.findByTestId('catalog-layout-slite')).toBeInTheDocument();

    unmount();

    // Rota inexistente (404)
    renderShellWithRouter(['/caminho/inexistente/404']);
    const notFoundAlert = screen.getByRole('alert');
    expect(notFoundAlert).toHaveTextContent('HTTP 404');
    expect(notFoundAlert).toHaveTextContent('Página ou documento não encontrado');
  });
});
