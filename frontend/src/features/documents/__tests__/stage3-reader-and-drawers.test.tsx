import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/features/auth/context/auth-context';
import { ShellProvider, useShell } from '@/features/shell/context/shell-context';
import { DocumentReaderPage } from '@/features/documents/pages/document-reader-page';
import { VersionsDrawer } from '@/features/documents/components/versions-drawer';
import { CommentsDrawer } from '@/features/documents/components/comments-drawer';
import { sanitizeDocumentHtml } from '@/features/documents/utils/sanitize-html';

const ADMIN_USER = {
  id: 1,
  username: 'admin',
  display_name: 'Carlos Silva',
  email: 'carlos.silva@empresa.com',
  is_admin: true,
  is_active: true,
  global_roles: ['Administrador'],
  departments: ['ti'],
  department_roles: {},
};

const DOC_WITH_DUP_HEADINGS_AND_XSS = {
  id: 'doc-10',
  title: 'POP-SEC-010: Segurança e Auditoria',
  slug: 'POP-SEC-010',
  description: 'Diretrizes de conformidade',
  status: 'archived',
  department: { id: '1', name: 'Tecnologia da Informação', slug: 'ti' },
  category: { id: '11', name: 'Segurança', slug: 'seguranca' },
  owner: 'Carlos Silva',
  current_version: {
    id: 'v2',
    version_number: 2,
    title_snapshot: 'POP-SEC-010',
    content_markdown:
      '## Observações\nTexto inicial.\n\n## Observações\nSegunda seção repetida.\n\n[Link malicioso](javascript:alert(1)) e [Link válido](https://empresa.com/norma)',
    change_summary: 'Revisão v2',
    created_at: '12/11/2026 10:00',
    is_published: false,
  },
  versions: [
    {
      id: 'v2',
      version_number: 2,
      change_summary: 'Revisão v2',
      created_by: 'Carlos Silva',
      created_at: '12/11/2026 10:00',
      is_published: true,
    },
    {
      id: 'v1',
      version_number: 1,
      change_summary: 'Versão inicial',
      created_by: 'Carlos Silva',
      created_at: '10/11/2026 09:00',
      is_published: false,
    },
  ],
  comments: [
    {
      id: 'c1',
      body: 'Revisar item 2',
      author: 'Renata Alves',
      is_resolved: false,
      created_at: '11/11/2026 14:00',
    },
  ],
  tags: ['seguranca'],
  can_edit: true,
  can_publish: true,
};

function DrawerTriggers() {
  const { openVersionsDrawer, openCommentsDrawer } = useShell();
  return (
    <div>
      <button type="button" onClick={openVersionsDrawer}>
        Abrir Versões
      </button>
      <button type="button" onClick={openCommentsDrawer}>
        Abrir Comentários
      </button>
    </div>
  );
}

function renderReader(initialRoute = '/documents/ti/POP-SEC-010') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialRoute]}>
          <ShellProvider>
            <DrawerTriggers />
            <VersionsDrawer />
            <CommentsDrawer />
            <Routes>
              <Route path="/documents/:deptSlug/:docSlug" element={<DocumentReaderPage />} />
            </Routes>
          </ShellProvider>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Etapa 3 — Leitor de Documentos e Drawers (Versões e Comentários)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sanitiza HTML perigoso bloqueando script, iframe, atributos on* e URLs javascript:/data:', () => {
    const dirty =
      '<p onclick="alert(1)">Texto <strong>seguro</strong></p>' +
      '<script>alert("xss")</script>' +
      '<iframe src="https://evil.test"></iframe>' +
      '<img src="x" onerror="alert(2)" alt="foto">' +
      '<a href="javascript:alert(3)">Clique</a>' +
      '<a href="https://empresa.com/doc">Manual</a>';

    const clean = sanitizeDocumentHtml(dirty);

    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('<iframe');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('onerror');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('<strong>seguro</strong>');
    expect(clean).toContain('href="https://empresa.com/doc"');
    expect(clean).toContain('rel="noopener noreferrer"');
  });

  it('desambigua IDs duplicados no Sumário (ToC), exibe status Arquivado e trata erro/retry de snapshot histórico', async () => {
    let failSnapshot = true;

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
        if (url.includes('/version/1')) {
          if (failSnapshot) {
            return Promise.resolve(
              new Response(JSON.stringify({ detail: 'Snapshot indisponível' }), {
                status: 500,
                headers: { 'content-type': 'application/json' },
              })
            );
          }
          return Promise.resolve(
            new Response(
              JSON.stringify({
                id: 'v1',
                version_number: 1,
                title_snapshot: 'POP-SEC-010 v1',
                content_markdown: '## Histórico\nConteúdo antigo da v1.',
                created_by: 'Carlos Silva',
                created_at: '10/11/2026 09:00',
              }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            )
          );
        }
        if (url.includes('/api/documents/ti/POP-SEC-010')) {
          return Promise.resolve(
            new Response(JSON.stringify(DOC_WITH_DUP_HEADINGS_AND_XSS), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        return Promise.resolve(new Response(JSON.stringify({}), { status: 200 }));
      })
    );

    renderReader();

    expect(await screen.findByText('Arquivado')).toBeInTheDocument();

    // Verifica que os dois headings "Observações" receberam IDs distintos no DOM
    await waitFor(() => {
      expect(document.getElementById('secao-observacoes')).toBeInTheDocument();
      expect(document.getElementById('secao-observacoes-2')).toBeInTheDocument();
    });

    // Abre Drawer de Versões e testa seleção de snapshot com falha + retry + Escape
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Versões' }));
    expect(screen.getByRole('dialog', { name: 'Histórico de Versões' })).toBeInTheDocument();

    const viewButtons = screen.getAllByRole('button', { name: /Visualizar/i });
    fireEvent.click(viewButtons[1]); // v1

    expect(
      await screen.findByText(/Não foi possível carregar o snapshot da/i)
    ).toBeInTheDocument();

    failSnapshot = false;
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText(/Conteúdo antigo da v1\./i)).toBeInTheDocument();

    // Testa fechamento do VersionsDrawer via Escape
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Versões' }));
    expect(screen.getByRole('dialog', { name: 'Histórico de Versões' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Histórico de Versões' })).toBeNull();
  });

  it('permite adicionar/resolver comentários no CommentsDrawer com erro inline sem alert() e fecha com Escape', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    let failComment = true;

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
        if (url.includes('/api/documents/doc-10/comments') && init?.method === 'POST') {
          if (failComment) {
            return Promise.resolve(
              new Response(JSON.stringify({ detail: 'Erro ao gravar comentário no banco.' }), {
                status: 500,
                headers: { 'content-type': 'application/json' },
              })
            );
          }
          if (url.includes('/resolve')) {
            return Promise.resolve(
              new Response(JSON.stringify({ message: 'Resolvido' }), {
                status: 200,
                headers: { 'content-type': 'application/json' },
              })
            );
          }
          return Promise.resolve(
            new Response(
              JSON.stringify({
                id: 'c2',
                body: 'Novo apontamento validado',
                author: 'Carlos Silva',
                is_resolved: false,
                created_at: '12/11/2026 11:00',
              }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            )
          );
        }
        if (url.includes('/api/documents/ti/POP-SEC-010')) {
          return Promise.resolve(
            new Response(JSON.stringify(DOC_WITH_DUP_HEADINGS_AND_XSS), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        return Promise.resolve(new Response(JSON.stringify({}), { status: 200 }));
      })
    );

    renderReader();
    await screen.findByText('POP-SEC-010: Segurança e Auditoria');

    fireEvent.click(screen.getByRole('button', { name: 'Abrir Comentários' }));
    const drawer = screen.getByRole('dialog', { name: 'Comentários e Discussões' });
    expect(drawer).toBeInTheDocument();

    const textarea = screen.getByPlaceholderText(/Escreva sua observação/i);
    fireEvent.change(textarea, { target: { value: 'Novo apontamento validado' } });
    fireEvent.click(screen.getByRole('button', { name: 'Publicar Comentário' }));

    // Deve exibir erro inline com role="alert" e NÃO chamar window.alert
    expect(await screen.findByRole('alert')).toHaveTextContent('Erro ao gravar comentário no banco.');
    expect(alertSpy).not.toHaveBeenCalled();

    // Agora com sucesso
    failComment = false;
    fireEvent.click(screen.getByRole('button', { name: 'Publicar Comentário' }));
    expect(await screen.findByText('Novo apontamento validado')).toBeInTheDocument();

    // Marca comentário existente como resolvido
    const resolveButtons = screen.getAllByRole('button', { name: 'Marcar como Resolvido' });
    fireEvent.click(resolveButtons[0]);
    await waitFor(() => {
      expect(screen.getByText('Resolvido')).toBeInTheDocument();
    });

    // Fecha via Escape
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Comentários e Discussões' })).toBeNull();
  });
});
