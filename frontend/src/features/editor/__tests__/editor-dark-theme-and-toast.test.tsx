import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/features/auth/context/auth-context';
import type { AuthUser } from '@/features/auth/types/auth.types';
import { ShellProvider } from '@/features/shell/context/shell-context';
import { ThemeProvider, THEME_STORAGE_KEY } from '@/features/theme/context/theme-context';
import { ToastProvider, ToastViewport } from '@/components/ui/toast';
import { TopBar } from '@/components/layout/topbar';
import { DocumentEditorPage } from '@/features/editor/pages/document-editor-page';
import { GovernancePage } from '@/features/governance/pages/governance-page';
import type { DocumentDetails } from '@/features/documents/api/documents-api';

const ADMIN_USER: AuthUser = {
  id: 1,
  username: 'admin',
  display_name: 'Carlos Silva',
  email: 'carlos.silva@empresa.com',
  is_admin: true,
  global_roles: ['Administrador'],
  departments: ['ti'],
  department_roles: {},
};

const EDITOR_NO_PUBLISH_DOC: DocumentDetails = {
  id: 'doc-42',
  title: 'Manual de Acessos',
  slug: 'manual-de-acessos',
  description: 'Manual técnico de acessos.',
  status: 'draft',
  department: { id: '1', name: 'Tecnologia da Informação', slug: 'ti' },
  category: { id: '11', name: 'Sistemas Web', slug: 'sistemas-web' },
  owner: 'Carlos Silva',
  current_version: {
    id: 'ver-3',
    version_number: 3,
    title_snapshot: 'Manual de Acessos',
    content_markdown: '# Manual de Acessos\n\nConteúdo inicial.',
    created_at: '2026-11-12T10:00:00Z',
    is_published: false,
  },
  versions: [],
  comments: [],
  tags: [],
  can_edit: true,
  can_publish: false,
};

function renderWithProviders(
  ui: React.ReactNode,
  initialEntries: string[] = ['/documents/ti/manual-de-acessos/edit'],
  user: AuthUser = ADMIN_USER
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <ThemeProvider>
      <ToastProvider>
        <QueryClientProvider client={queryClient}>
          <AuthProvider initialUser={user}>
            <ShellProvider>
              <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
              <ToastViewport />
            </ShellProvider>
          </AuthProvider>
        </QueryClientProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

describe('Editor Contracts, RBAC, Dark Theme & Toast Notifications', () => {
  const alertSpy = vi.fn();

  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
    alertSpy.mockReset();
    vi.stubGlobal('alert', alertSpy);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.classList.remove('dark');
  });

  it('alterna tema dark no TopBar, atualiza html.dark e persiste em localStorage', () => {
    renderWithProviders(
      <Routes>
        <Route path="*" element={<TopBar />} />
      </Routes>,
      ['/']
    );

    const toggle = screen.getByTestId('theme-toggle-button');
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    fireEvent.click(toggle);
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    fireEvent.click(toggle);
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('oculta Publicar Versão no TopBar quando can_publish é false e envia /save-draft + /transition corretos', async () => {
    let savedDraftUrl = '';
    let savedDraftBody: Record<string, unknown> | null = null;
    let transitionUrl = '';
    let transitionBody: Record<string, unknown> | null = null;

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes('/api/documents/ti/manual-de-acessos')) {
          return new Response(JSON.stringify(EDITOR_NO_PUBLISH_DOC), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (
          (url.endsWith('/save-draft') && init?.method === 'PUT') ||
          (url.includes('/drafts') && (init?.method === 'POST' || init?.method === 'PUT'))
        ) {
          savedDraftUrl = url;
          savedDraftBody = JSON.parse(String(init.body));
          return new Response(
            JSON.stringify({ id: 'draft-1', message: 'Salvo', version_number: 4 }),
            {
              status: 200,
              headers: { 'content-type': 'application/json' },
            }
          );
        }
        if (url.endsWith('/transition') && init?.method === 'POST') {
          transitionUrl = url;
          transitionBody = JSON.parse(String(init.body));
          return new Response(JSON.stringify({ message: 'Em revisão', status: 'in_review' }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      })
    );

    renderWithProviders(
      <>
        <TopBar />
        <Routes>
          <Route path="/documents/:deptSlug/:docSlug/edit" element={<DocumentEditorPage />} />
          <Route
            path="/documents/:deptSlug/:docSlug"
            element={<div data-testid="reader-after-submit">Reader</div>}
          />
        </Routes>
      </>
    );

    // Aguarda carregamento do editor e aquisição do lock
    const submitReviewBtn = await screen.findByRole('button', { name: /Submeter p\/ Revisão/i });
    expect(submitReviewBtn).toBeInTheDocument();
    await waitFor(() => {
      expect(submitReviewBtn).not.toBeDisabled();
    });

    // Botão Publicar Versão ocultado no TopBar pois can_publish === false
    expect(screen.queryByTestId('topbar-publish-btn')).toBeNull();
    expect(screen.queryByRole('button', { name: /Publicar Versão/i })).toBeNull();

    // Salvar Rascunho do TopBar deve atingir POST /drafts com base_version_number
    const saveBtn = screen.getByRole('button', { name: /Salvar Rascunho/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(savedDraftUrl).toContain('/api/documents/doc-42/drafts');
    });
    expect(savedDraftBody).toMatchObject({
      base_version_number: 3,
    });

    // Toast institucional de sucesso em vez de alert()
    expect(await screen.findByText('Rascunho salvo')).toBeInTheDocument();

    // Submeter p/ Revisão no rodapé operacional deve atingir POST /transition com { target_status: 'in_review' }
    fireEvent.click(submitReviewBtn);

    await waitFor(() => {
      expect(transitionUrl).toContain('/api/documents/doc-42/transition');
    });
    expect(transitionBody).toEqual({ target_status: 'in_review' });
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('bloqueia editor com 403 quando can_edit é false', async () => {
    const readOnlyDoc: DocumentDetails = {
      ...EDITOR_NO_PUBLISH_DOC,
      can_edit: false,
      can_publish: false,
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).includes('/api/documents/ti/manual-de-acessos')) {
          return new Response(JSON.stringify(readOnlyDoc), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      })
    );

    renderWithProviders(
      <Routes>
        <Route path="/documents/:deptSlug/:docSlug/edit" element={<DocumentEditorPage />} />
      </Routes>
    );

    expect(
      await screen.findByText(/Edição não autorizada/i)
    ).toBeInTheDocument();
  });

  it('exibe Toast institucional (sem alert nativo) em falhas do Editor, TopBar PDF e Governança', async () => {
    let failSaveDraft = true;
    const publishDoc: DocumentDetails = {
      ...EDITOR_NO_PUBLISH_DOC,
      can_edit: true,
      can_publish: true,
    };

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes('/api/documents/ti/manual-de-acessos')) {
          return new Response(JSON.stringify(publishDoc), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (url.endsWith('/lock')) {
          return new Response(
            JSON.stringify({
              document_id: 'doc-42',
              locked: true,
              held_by_me: true,
              can_acquire: true,
              queue_count: 0,
              in_queue: false,
            }),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
        if (url.endsWith('/save-draft') || url.includes('/drafts')) {
          if (failSaveDraft) {
            return new Response(JSON.stringify({ detail: 'Conflito de versão detectado.' }), {
              status: 409,
              headers: { 'content-type': 'application/json' },
            });
          }
          return new Response(
            JSON.stringify({ id: 'draft-1', message: 'Salvo', version_number: 4 }),
            {
              status: 200,
              headers: { 'content-type': 'application/json' },
            }
          );
        }
        if (url.endsWith('/transition')) {
          return new Response(JSON.stringify({ detail: 'Transição editorial negada.' }), {
            status: 403,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (url.includes('/export-pdf')) {
          return new Response(JSON.stringify({ detail: 'Serviço PDF indisponível.' }), {
            status: 503,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (url.includes('/api/admin/users') && (!init?.method || init.method === 'GET')) {
          return new Response(
            JSON.stringify([
              {
                id: 9,
                username: 'joao',
                display_name: 'João Tester',
                email: 'joao@empresa.com',
                is_active: true,
                global_roles: ['Editor'],
                department_roles: [],
              },
            ]),
            { status: 200, headers: { 'content-type': 'application/json' } }
          );
        }
        if (url.includes('/api/admin/users/9/status')) {
          return new Response(JSON.stringify({ detail: 'Não é possível desativar usuário.' }), {
            status: 400,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (url.includes('/api/admin/audit-logs')) {
          return new Response(JSON.stringify({ items: [], total: 0 }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response(JSON.stringify([]), { status: 200 });
      })
    );

    const { unmount } = renderWithProviders(
      <>
        <TopBar />
        <Routes>
          <Route path="/documents/:deptSlug/:docSlug/edit" element={<DocumentEditorPage />} />
        </Routes>
      </>
    );

    const submitBtn = await screen.findByRole('button', { name: /Submeter p\/ Revisão/i });
    await waitFor(() => {
      expect(submitBtn).not.toBeDisabled();
    });

    // 1) Falha ao salvar rascunho no TopBar -> Toast alert
    fireEvent.click(screen.getByRole('button', { name: /Salvar Rascunho/i }));
    expect(await screen.findByText('Conflito de versão detectado.')).toBeInTheDocument();

    // 2) Falha ao submeter para revisão (após save-draft suceder) -> Toast alert
    failSaveDraft = false;
    fireEvent.click(screen.getByRole('button', { name: /Submeter p\/ Revisão/i }));
    expect(await screen.findByText('Transição editorial negada.')).toBeInTheDocument();

    unmount();

    // 3) Falha ao alterar status em Governança -> Toast alert
    renderWithProviders(
      <Routes>
        <Route path="/governance" element={<GovernancePage />} />
      </Routes>,
      ['/governance']
    );

    const deactivateBtn = await screen.findByRole('button', { name: /Desativar/i });
    fireEvent.click(deactivateBtn);

    expect(await screen.findByText('Não é possível desativar usuário.')).toBeInTheDocument();
    expect(alertSpy).not.toHaveBeenCalled();
  });
});
