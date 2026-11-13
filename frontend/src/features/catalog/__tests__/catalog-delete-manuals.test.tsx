import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/features/auth/context/auth-context';
import { ShellProvider } from '@/features/shell/context/shell-context';
import { ToastProvider } from '@/components/ui/toast';
import { CatalogPage } from '@/features/catalog/pages/catalog-page';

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

const NAV_TREE = [
  {
    id: 1,
    name: 'Tecnologia da Informação',
    slug: 'ti',
    document_count: 2,
    categories: [
      {
        id: 11,
        name: 'CHB',
        slug: 'chb',
        is_global: false,
        document_count: 2,
        documents: [],
      },
    ],
  },
];

const API_DOCS = [
  {
    id: '10',
    slug: 'alterar-senha-chb-web',
    title: 'Alterar Senha Chb Web',
    description: 'Manual de alteração de senha',
    status: 'published',
    department_name: 'Tecnologia da Informação',
    department_slug: 'ti',
    category_name: 'CHB',
    published_version_number: 2,
    latest_version_number: 2,
    updated_at: '13/11/2026 10:00',
    tags: [],
    can_edit: true,
    can_publish: true,
    can_delete: true,
  },
  {
    id: '11',
    slug: 'logs-auditoria-chb-web',
    title: 'Logs Auditoria Chb Web',
    status: 'draft',
    department_name: 'Tecnologia da Informação',
    department_slug: 'ti',
    category_name: 'CHB',
    published_version_number: null,
    latest_version_number: 1,
    updated_at: '13/11/2026 10:05',
    tags: [],
    can_edit: false,
    can_publish: false,
    can_delete: false,
  },
];

function renderCatalog() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/']}>
            <ShellProvider>
              <Routes>
                <Route path="/" element={<CatalogPage enableStatePreviewControls={false} />} />
              </Routes>
            </ShellProvider>
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

describe('Exclusão de manuais no catálogo', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('entra em modo de seleção pela lixeira, seleciona manual e envia batch-delete ao confirmar', async () => {
    let deletedPayload: unknown = null;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/me')) {
        return new Response(JSON.stringify(ADMIN_USER), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/navigation/tree')) {
        return new Response(JSON.stringify(NAV_TREE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/documents/batch-delete') && init?.method === 'POST') {
        deletedPayload = JSON.parse(String(init.body || '{}'));
        return new Response(
          JSON.stringify({ deleted_ids: [10], failed: [] }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }
        );
      }
      if (url.includes('/api/documents')) {
        return new Response(JSON.stringify(API_DOCS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/health')) {
        return new Response(
          JSON.stringify({ status: 'ok', service: 'manuais', database: 'sqlite' }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }
        );
      }
      return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
    });

    renderCatalog();

    const trashButton = await screen.findByRole('button', {
      name: 'Selecionar manuais para excluir',
    });
    expect(trashButton).toBeInTheDocument();

    fireEvent.click(trashButton);

    expect(await screen.findByText('0 manual(is) selecionado(s)')).toBeInTheDocument();

    const selectableCard = screen.getByRole('button', {
      name: 'Selecionar manual Alterar Senha Chb Web',
    });
    const disabledCard = screen.getByRole('button', {
      name: 'Selecionar manual Logs Auditoria Chb Web',
    });
    expect(disabledCard).toBeDisabled();

    fireEvent.click(selectableCard);

    const deleteSelectedBtn = screen.getByRole('button', {
      name: /Excluir selecionados \(1\)/i,
    });
    expect(deleteSelectedBtn).toBeEnabled();
    fireEvent.click(deleteSelectedBtn);

    expect(await screen.findByText('Confirmar exclusão de manuais')).toBeInTheDocument();
    const confirmBtn = screen.getByRole('button', {
      name: /Confirmar Exclusão \(1\)/i,
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(deletedPayload).toEqual({ document_ids: ['10'] });
    });
  });
});
