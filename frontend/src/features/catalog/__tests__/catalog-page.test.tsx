import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/features/auth/context/auth-context';
import { ShellProvider } from '@/features/shell/context/shell-context';
import { CatalogPage } from '@/features/catalog/pages/catalog-page';
import { TopBar } from '@/components/layout/topbar';

const ADMIN_USER = {
  id: 1,
  username: 'admin',
  display_name: 'Carlos Silva',
  email: 'carlos.silva@empresa.com',
  is_admin: true,
  is_active: true,
  global_roles: ['Administrador'],
  departments: ['ti', 'rh'],
  department_roles: {},
};

const READER_USER = {
  id: 2,
  username: 'joao.santos',
  display_name: 'João Santos',
  email: 'joao.santos@empresa.com',
  is_admin: false,
  is_active: true,
  global_roles: ['Leitor'],
  departments: ['rh'],
  department_roles: { rh: 'reader' },
};

const NAV_TREE = [
  {
    id: 1,
    name: 'Tecnologia da Informação',
    slug: 'ti',
    document_count: 4,
    categories: [
      {
        id: 11,
        name: 'ERP Corporativo',
        slug: 'erp-corporativo',
        is_global: false,
        document_count: 4,
        documents: [],
      },
    ],
  },
  {
    id: 2,
    name: 'Recursos Humanos',
    slug: 'rh',
    document_count: 1,
    categories: [],
  },
];

const API_DOCS = [
  {
    id: '1',
    slug: 'POP-ERP-001',
    title: 'POP-ERP-001: Fechamento Contábil',
    description: 'Procedimento oficial',
    status: 'published',
    department_name: 'Tecnologia da Informação',
    department_slug: 'ti',
    category_name: 'ERP Corporativo',
    published_version_number: 2,
    latest_version_number: 2,
    updated_at: '12/11/2026 10:00',
    tags: ['erp'],
    can_edit: true,
    can_publish: true,
  },
  {
    id: '2',
    slug: 'POP-ERP-002',
    title: 'POP-ERP-002: Revisão de Acessos',
    status: 'in_review',
    department_name: 'Tecnologia da Informação',
    department_slug: 'ti',
    category_name: 'ERP Corporativo',
    published_version_number: null,
    latest_version_number: 1,
    updated_at: '12/11/2026 10:05',
    tags: [],
    can_edit: true,
    can_publish: false,
  },
  {
    id: '3',
    slug: 'POP-ERP-003',
    title: 'POP-ERP-003: Rascunho Interno',
    status: 'draft',
    department_name: 'Tecnologia da Informação',
    department_slug: 'ti',
    category_name: 'ERP Corporativo',
    published_version_number: null,
    latest_version_number: 1,
    updated_at: '12/11/2026 10:10',
    tags: [],
    can_edit: true,
    can_publish: false,
  },
  {
    id: '4',
    slug: 'POP-ERP-004',
    title: 'POP-ERP-004: Manual Legado',
    status: 'archived',
    department_name: 'Tecnologia da Informação',
    department_slug: 'ti',
    category_name: 'ERP Corporativo',
    published_version_number: 1,
    latest_version_number: 1,
    updated_at: '12/11/2026 10:15',
    tags: [],
    can_edit: false,
    can_publish: false,
  },
  {
    id: '5',
    slug: 'POP-ERP-005',
    title: 'POP-ERP-005: Status Customizado',
    status: 'pending_external',
    department_name: 'Tecnologia da Informação',
    department_slug: 'ti',
    category_name: 'ERP Corporativo',
    published_version_number: null,
    latest_version_number: 1,
    updated_at: '12/11/2026 10:20',
    tags: [],
    can_edit: false,
    can_publish: false,
  },
];

function renderCatalog(initialEntries: string[] = ['/'], withTopBar = false) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={initialEntries}>
          <ShellProvider>
            {withTopBar ? <TopBar /> : null}
            <Routes>
              <Route path="/" element={<CatalogPage enableStatePreviewControls={false} />} />
              <Route
                path="/departments/:deptSlug"
                element={<CatalogPage enableStatePreviewControls={false} />}
              />
              <Route
                path="/departments/:deptSlug/categories/:catSlug"
                element={<CatalogPage enableStatePreviewControls={false} />}
              />
            </Routes>
          </ShellProvider>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Etapa 2D — Consolidação do Catálogo', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('exibe LoadingState real sem apresentar documentos fictícios de fallback', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/auth/current-user')) {
          return Promise.resolve(
            new Response(JSON.stringify(ADMIN_USER), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        if (url.includes('/api/documents')) {
          return new Promise<Response>(() => {});
        }
        return Promise.resolve(
          new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        );
      })
    );

    renderCatalog();

    expect(
      await screen.findByText('Carregando manuais e procedimentos oficiais...')
    ).toBeInTheDocument();
    expect(screen.queryByText(/Fechamento Mensal de Estoque e Apuração Fiscal/i)).toBeNull();
  });

  it('exibe ErrorState e permite tentar novamente com refetch quando /api/documents falha', async () => {
    let shouldFail = true;
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/auth/current-user')) {
          return Promise.resolve(
            new Response(JSON.stringify(ADMIN_USER), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        if (url.includes('/api/documents')) {
          if (shouldFail) {
            return Promise.resolve(
              new Response(JSON.stringify({ detail: 'Erro interno' }), {
                status: 500,
                headers: { 'content-type': 'application/json' },
              })
            );
          }
          return Promise.resolve(
            new Response(JSON.stringify([API_DOCS[0]]), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify(NAV_TREE), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        );
      })
    );

    renderCatalog();

    expect(await screen.findByText('Falha ao carregar o acervo')).toBeInTheDocument();
    expect(screen.queryByText(/Fechamento Mensal de Estoque e Apuração Fiscal/i)).toBeNull();

    shouldFail = false;
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));

    expect(await screen.findByText('POP-ERP-001: Fechamento Contábil')).toBeInTheDocument();
  });

  it('exibe EmptyState e permite limpar filtros para retornar à listagem geral', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/auth/current-user')) {
          return Promise.resolve(
            new Response(JSON.stringify(ADMIN_USER), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        if (url.includes('/api/documents')) {
          if (url.includes('status=archived')) {
            return Promise.resolve(
              new Response(JSON.stringify([]), {
                status: 200,
                headers: { 'content-type': 'application/json' },
              })
            );
          }
          return Promise.resolve(
            new Response(JSON.stringify([API_DOCS[0]]), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify(NAV_TREE), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        );
      })
    );

    renderCatalog();

    expect(await screen.findByText('POP-ERP-001: Fechamento Contábil')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Arquivados' }));

    expect(await screen.findByText('Nenhum procedimento encontrado')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));

    expect(await screen.findByText('POP-ERP-001: Fechamento Contábil')).toBeInTheDocument();
  });

  it('aplica debounce de 250 ms no campo de busca sem disparar requisição a cada tecla', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const docRequests: string[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/auth/current-user')) {
          return Promise.resolve(
            new Response(JSON.stringify(ADMIN_USER), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        if (url.includes('/api/documents')) {
          docRequests.push(url);
          return Promise.resolve(
            new Response(JSON.stringify([API_DOCS[0]]), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify(NAV_TREE), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        );
      })
    );

    renderCatalog();

    await waitFor(() => {
      expect(docRequests.length).toBeGreaterThanOrEqual(1);
    });
    const initialCount = docRequests.length;

    const input = screen.getByLabelText('Filtrar documentos nesta lista');
    fireEvent.change(input, { target: { value: 'f' } });
    fireEvent.change(input, { target: { value: 'fe' } });
    fireEvent.change(input, { target: { value: 'fechamento' } });

    // Antes dos 250ms nenhuma nova requisição deve ter sido disparada
    expect(docRequests.length).toBe(initialCount);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });

    await waitFor(() => {
      expect(docRequests.some((u) => u.includes('search=fechamento'))).toBe(true);
    });
    expect(docRequests.length).toBe(initialCount + 1);
  });

  it('mapeia corretamente os quatro status editoriais e trata status desconhecido sem classificá-lo como Rascunho nas visões Slite e Linear', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/auth/current-user')) {
          return Promise.resolve(
            new Response(JSON.stringify(ADMIN_USER), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        if (url.includes('/api/documents')) {
          return Promise.resolve(
            new Response(JSON.stringify(API_DOCS), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify(NAV_TREE), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        );
      })
    );

    renderCatalog(['/'], true);

    const sliteList = await screen.findByTestId('catalog-layout-slite');
    expect(within(sliteList).getByText('Publicado')).toBeInTheDocument();
    expect(within(sliteList).getByText('Em revisão')).toBeInTheDocument();
    expect(within(sliteList).getAllByText('Rascunho')).toHaveLength(1);
    expect(within(sliteList).getByText('Arquivado')).toBeInTheDocument();
    expect(within(sliteList).getByText('Status desconhecido')).toBeInTheDocument();

    // Alterna para visão Linear e valida os mesmos status
    fireEvent.click(screen.getByRole('button', { name: 'Linear' }));
    const linearList = await screen.findByTestId('catalog-layout-linear');
    expect(within(linearList).getByText('Publicado')).toBeInTheDocument();
    expect(within(linearList).getByText('Em revisão')).toBeInTheDocument();
    expect(within(linearList).getAllByText('Rascunho')).toHaveLength(1);
    expect(within(linearList).getByText('Arquivado')).toBeInTheDocument();
    expect(within(linearList).getByText('Status desconhecido')).toBeInTheDocument();
  });

  it('exibe títulos amigáveis para departamento e categoria via useNavigationTreeQuery e trata slugs inexistentes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/auth/current-user')) {
          return Promise.resolve(
            new Response(JSON.stringify(ADMIN_USER), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        if (url.includes('/api/navigation/tree')) {
          return Promise.resolve(
            new Response(JSON.stringify(NAV_TREE), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify([]), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        );
      })
    );

    const { unmount } = renderCatalog(['/departments/ti/categories/erp-corporativo']);
    expect(
      await screen.findByRole('heading', { name: 'Sistema: ERP Corporativo' })
    ).toBeInTheDocument();
    unmount();

    const { unmount: unmountDept } = renderCatalog(['/departments/ti']);
    expect(
      await screen.findByRole('heading', { name: 'Departamento: Tecnologia da Informação' })
    ).toBeInTheDocument();
    unmountDept();

    renderCatalog(['/departments/inexistente']);
    expect(
      await screen.findByRole('heading', { name: 'Departamento não encontrado' })
    ).toBeInTheDocument();
  });

  it('isola dados entre usuários distintos respeitando RBAC na troca de usuário', async () => {
    let activeUser = ADMIN_USER;

    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/auth/current-user')) {
          return Promise.resolve(
            new Response(JSON.stringify(activeUser), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        if (url.includes('/api/documents')) {
          const docs =
            activeUser.id === 1
              ? [API_DOCS[0], API_DOCS[2]]
              : [
                  {
                    ...API_DOCS[0],
                    id: 'rh-1',
                    slug: 'PRO-RH-001',
                    title: 'PRO-RH-001: Integração RH',
                    department_name: 'Recursos Humanos',
                    department_slug: 'rh',
                  },
                ];
          return Promise.resolve(
            new Response(JSON.stringify(docs), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        return Promise.resolve(
          new Response(JSON.stringify(NAV_TREE), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        );
      })
    );

    const { unmount } = renderCatalog();
    expect(await screen.findByText('POP-ERP-003: Rascunho Interno')).toBeInTheDocument();
    unmount();

    activeUser = READER_USER;
    renderCatalog();
    expect(await screen.findByText('PRO-RH-001: Integração RH')).toBeInTheDocument();
    expect(screen.queryByText('POP-ERP-003: Rascunho Interno')).toBeNull();
  });
});
