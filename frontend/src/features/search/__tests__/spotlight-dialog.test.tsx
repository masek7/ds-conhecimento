import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/features/auth/context/auth-context';
import { ShellProvider } from '@/features/shell/context/shell-context';
import { SpotlightDialog } from '@/features/search/components/spotlight-dialog';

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

const DEPARTMENTS = [
  { id: 1, name: 'Tecnologia da Informação', slug: 'ti' },
  { id: 2, name: 'Recursos Humanos', slug: 'rh' },
];

const SEARCH_RESULTS = [
  {
    id: '101',
    title: 'POP-ERP-001: Fechamento Contábil',
    slug: 'POP-ERP-001',
    description: 'Fechamento mensal',
    status: 'published',
    department_name: 'Tecnologia da Informação',
    department_slug: 'ti',
    category_name: 'ERP Corporativo',
    category_slug: 'erp-corporativo',
    tags: ['erp', 'contabil'],
    match_locations: ['title', 'content'],
    snippet: 'Processo de <mark>fechamento</mark> mensal no ERP.',
    version_number: 2,
  },
  {
    id: '102',
    title: 'POP-RH-002: Política Legada',
    slug: 'POP-RH-002',
    description: 'Documento arquivado',
    status: 'archived',
    department_name: 'Recursos Humanos',
    department_slug: 'rh',
    category_name: 'Benefícios',
    category_slug: 'beneficios',
    tags: ['rh'],
    match_locations: ['content'],
    snippet: 'Norma antiga <script>alert("xss")</script><img src=x onerror=alert(1)><mark onclick="alert(2)">alerta</mark>',
    version_number: 1,
  },
];

function renderSpotlight() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/']}>
          <ShellProvider>
            <SpotlightDialog />
            <Routes>
              <Route path="/" element={<div data-testid="home-page">Home</div>} />
              <Route
                path="/documents/:deptSlug/:docSlug"
                element={<div data-testid="doc-reader-route">Documento Aberto</div>}
              />
            </Routes>
          </ShellProvider>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Etapa 2D — Consolidação do Spotlight (Busca Global)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('abre via Ctrl+K e fecha ao pressionar Escape', async () => {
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
        return Promise.resolve(
          new Response(JSON.stringify(DEPARTMENTS), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        );
      })
    );

    renderSpotlight();

    expect(screen.queryByRole('dialog', { name: 'Busca Global de Manuais' })).toBeNull();

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    const dialog = await screen.findByRole('dialog', { name: 'Busca Global de Manuais' });
    expect(dialog).toBeInTheDocument();

    const input = screen.getByRole('combobox', { name: /Buscar manuais, procedimentos e POPs/i });
    fireEvent.keyDown(input, { key: 'Escape' });

    expect(screen.queryByRole('dialog', { name: 'Busca Global de Manuais' })).toBeNull();
  });

  it('aplica debounce, repassa AbortSignal ao fetch e cancela requisições anteriores sem sobrescrever resultados recentes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const signals: AbortSignal[] = [];
    const searchUrls: string[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes('/api/auth/current-user')) {
          return Promise.resolve(
            new Response(JSON.stringify(ADMIN_USER), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        if (url.includes('/api/departments')) {
          return Promise.resolve(
            new Response(JSON.stringify(DEPARTMENTS), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        if (url.includes('/api/search')) {
          searchUrls.push(url);
          if (init?.signal) signals.push(init.signal);

          if (url.includes('q=antigo')) {
            return new Promise<Response>((_resolve, reject) => {
              init?.signal?.addEventListener('abort', () => {
                reject(new DOMException('Aborted', 'AbortError'));
              });
            });
          }

          return Promise.resolve(
            new Response(
              JSON.stringify({
                query: 'novo',
                total: 15,
                results: [SEARCH_RESULTS[0]],
              }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            )
          );
        }
        return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      })
    );

    renderSpotlight();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    const input = await screen.findByRole('combobox', {
      name: /Buscar manuais, procedimentos e POPs/i,
    });
    fireEvent.change(input, { target: { value: 'antigo' } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });

    await waitFor(() => {
      expect(searchUrls.some((u) => u.includes('q=antigo'))).toBe(true);
    });

    // Muda para busca mais recente antes da primeira concluir
    fireEvent.change(input, { target: { value: 'novo' } });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(260);
    });

    expect(signals[0]?.aborted).toBe(true);
    expect(await screen.findByText('POP-ERP-001: Fechamento Contábil')).toBeInTheDocument();
    expect(screen.getByTestId('spotlight-total-summary')).toHaveTextContent(
      '15 resultados encontrados · exibindo 1'
    );
  });

  it('suporta filtros combinados por departamento e status e exibe estados Loading, Error+Retry e Empty', async () => {
    let shouldFail = true;
    const requestedUrls: string[] = [];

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
        if (url.includes('/api/departments')) {
          return Promise.resolve(
            new Response(JSON.stringify(DEPARTMENTS), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        if (url.includes('/api/search')) {
          requestedUrls.push(url);
          if (shouldFail) {
            return Promise.resolve(
              new Response(JSON.stringify({ detail: 'Erro na busca' }), {
                status: 500,
                headers: { 'content-type': 'application/json' },
              })
            );
          }
          if (url.includes('status=draft')) {
            return Promise.resolve(
              new Response(JSON.stringify({ query: '', total: 0, results: [] }), {
                status: 200,
                headers: { 'content-type': 'application/json' },
              })
            );
          }
          return Promise.resolve(
            new Response(JSON.stringify({ query: '', total: 1, results: [SEARCH_RESULTS[1]] }), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      })
    );

    renderSpotlight();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    const deptSelect = await screen.findByRole('combobox', { name: 'Filtrar por departamento' });
    fireEvent.click(deptSelect);
    fireEvent.click(await screen.findByRole('option', { name: 'Recursos Humanos' }));

    const statusSelect = screen.getByRole('combobox', { name: 'Filtrar por status' });
    fireEvent.click(statusSelect);
    fireEvent.click(await screen.findByRole('option', { name: 'Arquivado' }));

    expect(await screen.findByTestId('spotlight-error')).toBeInTheDocument();
    expect(screen.queryByTestId('spotlight-empty')).toBeNull();

    shouldFail = false;
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));

    expect(await screen.findByText('POP-RH-002: Política Legada')).toBeInTheDocument();
    expect(screen.getAllByText('Arquivado').length).toBeGreaterThanOrEqual(2);
    expect(requestedUrls.some((u) => u.includes('dept=rh') && u.includes('status=archived'))).toBe(
      true
    );

    // Testa estado vazio legítimo
    fireEvent.click(screen.getByRole('combobox', { name: 'Filtrar por status' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Rascunho' }));
    expect(await screen.findByTestId('spotlight-empty')).toBeInTheDocument();
  });

  it('renderiza snippets com <mark> de forma segura tratando tags HTML maliciosas e malformadas como texto literal', async () => {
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
        if (url.includes('/api/departments')) {
          return Promise.resolve(
            new Response(JSON.stringify(DEPARTMENTS), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        if (url.includes('/api/search')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                query: 'alerta',
                total: 2,
                results: [
                  SEARCH_RESULTS[0],
                  {
                    ...SEARCH_RESULTS[1],
                    snippet:
                      '<script>alert("xss")</script><img src=x onerror=alert(1)><mark onclick="alert(2)">alerta</mark> e <mark>sem_fechar',
                  },
                ],
              }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            )
          );
        }
        return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      })
    );

    renderSpotlight();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    const input = await screen.findByRole('combobox', {
      name: /Buscar manuais, procedimentos e POPs/i,
    });
    fireEvent.change(input, { target: { value: 'alerta' } });

    expect(await screen.findByText('POP-ERP-001: Fechamento Contábil')).toBeInTheDocument();

    const dialog = screen.getByRole('dialog');
    // Não deve existir nenhuma tag script ou img injetada no DOM
    expect(dialog.querySelector('script')).toBeNull();
    expect(dialog.querySelector('img')).toBeNull();

    // <mark> válido é preservado
    const marks = dialog.querySelectorAll('mark');
    expect(marks.length).toBe(1);
    expect(marks[0]).toHaveTextContent('fechamento');

    // Tags maliciosas e <mark onclick=...> são exibidas estritamente como texto literal
    expect(dialog).toHaveTextContent('<script>alert("xss")</script>');
    expect(dialog).toHaveTextContent('<img src=x onerror=alert(1)>');
    expect(dialog).toHaveTextContent('<mark onclick="alert(2)">alerta</mark>');
    expect(dialog).toHaveTextContent('<mark>sem_fechar');
  });

  it('suporta navegação completa por teclado (ArrowDown, ArrowUp, Home, End, Enter), aria-activedescendant e scrollIntoView', async () => {
    const scrollIntoViewMock = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoViewMock;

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
        if (url.includes('/api/departments')) {
          return Promise.resolve(
            new Response(JSON.stringify(DEPARTMENTS), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        if (url.includes('/api/search')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                query: 'pop',
                total: 2,
                results: SEARCH_RESULTS,
              }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            )
          );
        }
        return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      })
    );

    renderSpotlight();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    const input = await screen.findByRole('combobox', {
      name: /Buscar manuais, procedimentos e POPs/i,
    });
    fireEvent.change(input, { target: { value: 'pop' } });

    const listbox = await screen.findByRole('listbox', { name: 'Resultados da busca' });
    expect(listbox).toBeInTheDocument();

    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(2);
    expect(input).toHaveAttribute('aria-activedescendant', 'spotlight-option-0');
    expect(options[0]).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input).toHaveAttribute('aria-activedescendant', 'spotlight-option-1');
    expect(options[1]).toHaveAttribute('aria-selected', 'true');
    expect(scrollIntoViewMock).toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'Home' });
    expect(input).toHaveAttribute('aria-activedescendant', 'spotlight-option-0');

    fireEvent.keyDown(input, { key: 'End' });
    expect(input).toHaveAttribute('aria-activedescendant', 'spotlight-option-1');

    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(input).toHaveAttribute('aria-activedescendant', 'spotlight-option-0');

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await screen.findByTestId('doc-reader-route')).toBeInTheDocument();
  });

  it('atualiza aria-activedescendant com segurança quando os resultados diminuem ou ficam vazios durante a navegação', async () => {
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
        if (url.includes('/api/departments')) {
          return Promise.resolve(
            new Response(JSON.stringify(DEPARTMENTS), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        if (url.includes('/api/search')) {
          if (url.includes('q=vazio')) {
            return Promise.resolve(
              new Response(JSON.stringify({ query: 'vazio', total: 0, results: [] }), {
                status: 200,
                headers: { 'content-type': 'application/json' },
              })
            );
          }
          if (url.includes('q=unico')) {
            return Promise.resolve(
              new Response(
                JSON.stringify({ query: 'unico', total: 1, results: [SEARCH_RESULTS[0]] }),
                { status: 200, headers: { 'content-type': 'application/json' } }
              )
            );
          }
          return Promise.resolve(
            new Response(JSON.stringify({ query: 'pop', total: 2, results: SEARCH_RESULTS }), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      })
    );

    renderSpotlight();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    const input = await screen.findByRole('combobox', {
      name: /Buscar manuais, procedimentos e POPs/i,
    });
    fireEvent.change(input, { target: { value: 'pop' } });
    await screen.findByRole('listbox');

    // Move para o índice 1
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input).toHaveAttribute('aria-activedescendant', 'spotlight-option-1');

    // Reduz para 1 resultado: aria-activedescendant nunca pode apontar para spotlight-option-1
    fireEvent.change(input, { target: { value: 'unico' } });
    await waitFor(() => {
      expect(screen.getAllByRole('option')).toHaveLength(1);
    });
    expect(input).toHaveAttribute('aria-activedescendant', 'spotlight-option-0');
    expect(document.getElementById('spotlight-option-0')).toBeInTheDocument();
    expect(document.getElementById('spotlight-option-1')).toBeNull();

    // Fica vazio: aria-activedescendant deve ser removido
    fireEvent.change(input, { target: { value: 'vazio' } });
    await screen.findByTestId('spotlight-empty');
    expect(input).not.toHaveAttribute('aria-activedescendant');
  });
});
