import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/features/auth/context/auth-context';
import { ShellProvider } from '@/features/shell/context/shell-context';
import { ToastProvider } from '@/components/ui/toast';
import { DocumentReaderPage } from '@/features/documents/pages/document-reader-page';

const ADMIN_USER = {
  id: 1,
  username: 'admin',
  display_name: 'Carlos Silva',
  email: 'carlos@empresa.com',
  is_admin: true,
  is_active: true,
  global_roles: ['Administrador'],
  departments: ['ti', 'rh'],
  department_roles: {},
};

const DOC_DETAILS = {
  id: 'doc-1',
  title: 'Importação de XML - NFE',
  slug: 'importacao-xml-nfe',
  description: 'Manual fiscal',
  status: 'published',
  department: { id: 'dept-ti', name: 'Tecnologia da Informação', slug: 'ti' },
  category: { id: 'cat-erp', name: 'ERP Corporativo', slug: 'erp-corporativo' },
  owner: 'Carlos Silva',
  current_version: {
    id: 'ver-2',
    version_number: 2,
    title_snapshot: 'Importação de XML - NFE',
    content_markdown: '# Instruções',
    change_summary: 'Versão 2',
    created_at: '16/11/2026 às 15:00',
    is_published: true,
  },
  versions: [],
  drafts: [],
  comments: [],
  tags: ['nfe'],
  can_edit: true,
  can_publish: true,
};

function LocationDisplay() {
  const loc = useLocation();
  return <div data-testid="current-location">{loc.pathname}</div>;
}

function renderReader() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={['/documents/ti/importacao-xml-nfe']}>
            <ShellProvider>
              <LocationDisplay />
              <Routes>
                <Route path="/documents/:deptSlug/:docSlug" element={<DocumentReaderPage />} />
              </Routes>
            </ShellProvider>
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

describe('Alteração de Departamento e Categoria (Setor) no Leitor', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('abre o modal, envia PATCH /classification e redireciona quando o departamento muda', async () => {
    let patchBody: unknown = null;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/auth/me') || url.includes('/api/auth/current-user')) {
        return new Response(JSON.stringify(ADMIN_USER), { status: 200 });
      }
      if (url.includes('/api/departments')) {
        return new Response(
          JSON.stringify([
            { id: 'dept-ti', name: 'Tecnologia da Informação', slug: 'ti', is_active: true },
            { id: 'dept-rh', name: 'Recursos Humanos', slug: 'rh', is_active: true },
          ]),
          { status: 200 }
        );
      }
      if (url.includes('/api/categories')) {
        if (url.includes('dept_slug=rh')) {
          return new Response(
            JSON.stringify([{ id: 'cat-onboard', name: 'Integração & Treinamento', slug: 'onboarding' }]),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify([{ id: 'cat-erp', name: 'ERP Corporativo', slug: 'erp-corporativo' }]),
          { status: 200 }
        );
      }
      if (url.includes('/api/documents/doc-1/classification') && init?.method === 'PATCH') {
        patchBody = JSON.parse(String(init.body || '{}'));
        return new Response(
          JSON.stringify({
            message: 'Atualizado',
            slug: 'importacao-xml-nfe',
            department: { id: 'dept-rh', name: 'Recursos Humanos', slug: 'rh' },
            category: { id: 'cat-onboard', name: 'Integração & Treinamento', slug: 'onboarding' },
          }),
          { status: 200 }
        );
      }
      if (url.includes('/api/documents/ti/importacao-xml-nfe')) {
        return new Response(JSON.stringify(DOC_DETAILS), { status: 200 });
      }
      if (url.includes('/api/documents/rh/importacao-xml-nfe')) {
        return new Response(
          JSON.stringify({
            ...DOC_DETAILS,
            department: { id: 'dept-rh', name: 'Recursos Humanos', slug: 'rh' },
            category: { id: 'cat-onboard', name: 'Integração & Treinamento', slug: 'onboarding' },
          }),
          { status: 200 }
        );
      }
      if (url.includes('/presence')) {
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    renderReader();

    const changeBtn = await screen.findByRole('button', {
      name: 'Alterar departamento e categoria',
    });
    fireEvent.click(changeBtn);

    expect(await screen.findByText('Alterar Departamento e Categoria')).toBeInTheDocument();

    const deptCombobox = screen.getByRole('combobox', { name: 'Departamento do procedimento' });
    await waitFor(() => {
      expect(deptCombobox).toBeEnabled();
    });
    fireEvent.click(deptCombobox);
    fireEvent.click(await screen.findByRole('option', { name: 'Recursos Humanos' }));

    const catCombobox = screen.getByRole('combobox', { name: 'Categoria ou setor do procedimento' });
    fireEvent.click(catCombobox);
    fireEvent.click(await screen.findByRole('option', { name: 'Integração & Treinamento' }));

    fireEvent.click(screen.getByRole('button', { name: 'Salvar Alterações' }));

    await waitFor(() => {
      expect(patchBody).toEqual({
        department_id: 'dept-rh',
        category_id: 'cat-onboard',
      });
      expect(screen.getByTestId('current-location')).toHaveTextContent(
        '/documents/rh/importacao-xml-nfe'
      );
    });
  });
});
