import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/features/auth/context/auth-context';
import { ShellProvider } from '@/features/shell/context/shell-context';
import { ToastProvider } from '@/components/ui/toast';
import { DocumentReaderPage } from '@/features/documents/pages/document-reader-page';
import { VersionsDrawer } from '@/features/documents/components/versions-drawer';
import { TopBar } from '@/components/layout/topbar';

const ADMIN_USER = {
  id: 1,
  username: 'admin',
  display_name: 'Carlos Silva',
  email: 'carlos@empresa.com',
  is_admin: true,
  is_active: true,
  global_roles: ['Administrador'],
  departments: ['ti'],
  department_roles: {},
};

const DOC_DETAILS = {
  id: 'doc-1',
  title: 'POP ERP 001',
  slug: 'pop-erp-001',
  description: 'Manual oficial',
  status: 'published',
  department: { id: 'dept-1', name: 'TI', slug: 'ti' },
  category: { id: 'cat-1', name: 'ERP', slug: 'erp' },
  owner: 'Carlos Silva',
  current_version: {
    id: 'ver-2',
    version_number: 2,
    title_snapshot: 'POP ERP 001',
    content_markdown: '# Versão v2 Publicada',
    change_summary: 'Versão 2',
    created_at: '13/11/2026 às 15:00',
    is_published: true,
  },
  versions: [
    {
      id: 'ver-2',
      version_number: 2,
      change_summary: 'Versão 2',
      created_by: 'Carlos Silva',
      created_at: '13/11/2026 15:00',
      is_published: true,
    },
    {
      id: 'ver-1',
      version_number: 1,
      change_summary: 'Versão 1',
      created_by: 'Carlos Silva',
      created_at: '12/11/2026 10:00',
      is_published: false,
    },
  ],
  drafts: [
    {
      id: 'draft-1',
      title: 'POP ERP 001 (Rascunho)',
      status: 'draft',
      author_user_id: '1',
      author_name: 'Carlos Silva',
      base_version_id: 'ver-1',
      base_version_number: 1,
      latest_published_version_number: 2,
      is_stale: true,
      change_summary: 'Rascunho antigo',
      updated_at: '13/11/2026 14:00',
    },
  ],
  comments: [],
  tags: [],
  can_edit: true,
  can_publish: true,
};

function LocationDisplay() {
  const loc = useLocation();
  return <div data-testid="current-location">{loc.pathname + loc.search}</div>;
}

function renderReader(initialUrl: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[initialUrl]}>
            <ShellProvider>
              <TopBar />
              <VersionsDrawer />
              <LocationDisplay />
              <Routes>
                <Route path="/documents/:deptSlug/:docSlug" element={<DocumentReaderPage />} />
                <Route path="/documents/:deptSlug/:docSlug/edit" element={<div>Editor</div>} />
              </Routes>
            </ShellProvider>
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

describe('Separação de Rascunhos, Edição por Versão e Rascunho Desatualizado', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('separa Rascunhos de Versões Publicadas na gaveta e navega para /edit?version=1 ao editar versão histórica', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/me')) {
        return new Response(JSON.stringify(ADMIN_USER), { status: 200 });
      }
      if (url.includes('/api/documents/ti/pop-erp-001')) {
        return new Response(JSON.stringify(DOC_DETAILS), { status: 200 });
      }
      if (url.includes('/presence')) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    renderReader('/documents/ti/pop-erp-001');

    expect(await screen.findByText('Versão v2 Publicada')).toBeInTheDocument();

    const historyBtn = screen.getByRole('button', { name: /Histórico/i });
    fireEvent.click(historyBtn);

    expect(await screen.findByText('Rascunhos em andamento (1)')).toBeInTheDocument();
    expect(screen.getByText('Versões Publicadas (2)')).toBeInTheDocument();

    const editV1Btn = screen.getByTitle('Criar rascunho a partir da v1');
    fireEvent.click(editV1Btn);

    await waitFor(() => {
      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/documents/ti/pop-erp-001/edit?version=1'
      );
    });
  });

  it('exibe alerta de rascunho desatualizado e permite atualizar para v2 ou excluir rascunho', async () => {
    let rebased = false;
    let deleted = false;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/me')) {
        return new Response(JSON.stringify(ADMIN_USER), { status: 200 });
      }
      if (url.includes('/api/documents/doc-1/drafts/draft-1/rebase') && init?.method === 'POST') {
        rebased = true;
        return new Response(
          JSON.stringify({
            id: 'draft-1',
            document_id: 'doc-1',
            title: 'POP ERP 001',
            content_markdown: '# Versão v2 Publicada',
            base_version_number: 2,
            latest_published_version_number: 2,
            is_stale: false,
            status: 'draft',
            author_user_id: '1',
            author_name: 'Carlos Silva',
            created_at: '13/11/2026 14:00',
            updated_at: '13/11/2026 16:00',
          }),
          { status: 200 }
        );
      }
      if (url.includes('/api/documents/doc-1/drafts/draft-1') && init?.method === 'DELETE') {
        deleted = true;
        return new Response(JSON.stringify({ message: 'Excluído', draft_id: 'draft-1' }), {
          status: 200,
        });
      }
      if (url.includes('/api/documents/doc-1/drafts/draft-1')) {
        return new Response(
          JSON.stringify({
            id: 'draft-1',
            document_id: 'doc-1',
            title: 'POP ERP 001 (Rascunho)',
            content_markdown: '# Conteúdo do rascunho antigo',
            base_version_number: 1,
            latest_published_version_number: 2,
            is_stale: true,
            status: 'draft',
            author_user_id: '1',
            author_name: 'Carlos Silva',
            created_at: '13/11/2026 14:00',
            updated_at: '13/11/2026 14:00',
          }),
          { status: 200 }
        );
      }
      if (url.includes('/api/documents/ti/pop-erp-001')) {
        return new Response(JSON.stringify(DOC_DETAILS), { status: 200 });
      }
      if (url.includes('/presence')) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    renderReader('/documents/ti/pop-erp-001?draftId=draft-1');

    expect(await screen.findByText(/Rascunho Desatualizado/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Publicar rascunho/i }));

    expect(await screen.findByText('Versão mais recente disponível')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Atualizar rascunho para v2/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Excluir rascunho/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Atualizar rascunho para v2/i }));

    await waitFor(() => {
      expect(rebased).toBe(true);
      expect(deleted).toBe(false);
    });
  });
});
