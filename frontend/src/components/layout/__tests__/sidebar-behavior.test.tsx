import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/features/auth/context/auth-context';
import type { AuthUser } from '@/features/auth/types/auth.types';
import { ShellProvider } from '@/features/shell/context/shell-context';
import { AppRoutes } from '@/app/router';

const TEST_ADMIN_USER: AuthUser = {
  id: 1,
  username: 'admin',
  display_name: 'Carlos Silva (Administrador)',
  email: 'carlos.silva@empresa.com',
  departments: ['Tecnologia da Informação', 'Recursos Humanos'],
  is_admin: true,
  global_roles: ['Administrador'],
  department_roles: {},
};

function renderSidebarTest(initialEntries: string[] = ['/']) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider initialUser={TEST_ADMIN_USER}>
        <ShellProvider>
          <MemoryRouter initialEntries={initialEntries}>
            <AppRoutes />
          </MemoryRouter>
        </ShellProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Barra Lateral (Sidebar) — Revisão de Comportamento e Interações', () => {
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
              slug: 'ti',
              name: 'Tecnologia da Informação',
              document_count: 2,
              categories: [
                {
                  id: 'erp',
                  slug: 'erp-corporativo',
                  name: 'ERP Corporativo (SAP / Protheus)',
                  document_count: 1,
                  documents: [
                    {
                      id: 'pop-1',
                      slug: 'POP-ERP-001',
                      title: 'POP-ERP-001: Fechamento de Estoque',
                      version: 'v2',
                      status: 'published',
                    },
                  ],
                },
              ],
            },
            {
              id: 'rh',
              slug: 'rh',
              name: 'Recursos Humanos',
              document_count: 1,
              categories: [
                {
                  id: 'onb',
                  slug: 'onboarding',
                  name: 'Integração & Treinamento',
                  document_count: 1,
                  documents: [],
                },
              ],
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }

      if (url.includes('/api/health')) {
        return new Response(
          JSON.stringify({ status: 'healthy', database: 'connected', version: '2.0.0' }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }

      if (url.includes('/api/documents/')) {
        return new Response(
          JSON.stringify({
            id: 'pop-1',
            slug: 'POP-ERP-001',
            title: 'POP-ERP-001: Fechamento de Estoque',
            description: 'Rotina mensal de estoque.',
            status: 'published',
            department: { id: 'ti', name: 'Tecnologia da Informação', slug: 'ti' },
            category: { id: 'erp', name: 'ERP Corporativo (SAP / Protheus)', slug: 'erp-corporativo' },
            owner: 'Carlos Silva',
            current_version: {
              id: 'ver-2',
              version_number: 2,
              title_snapshot: 'POP-ERP-001: Fechamento de Estoque',
              content_markdown: '# 1. Objetivo\n\nProcedimento.',
              created_at: '11/11/2026',
              is_published: true,
            },
            versions: [],
            comments: [],
            tags: [],
            can_edit: true,
            can_publish: true,
          }),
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

  it('permite recolher todos os departamentos sem reabri-los em loop', async () => {
    renderSidebarTest(['/']);

    const deptList = await screen.findByRole('list', { name: 'Departamentos Corporativos' });
    expect(deptList).toBeInTheDocument();

    // ERP Corporativo está visível inicialmente
    expect(within(deptList).getByText('ERP Corporativo (SAP / Protheus)')).toBeInTheDocument();

    // Recolhe TI
    const collapseTIBtn = within(deptList).getByRole('button', {
      name: /Recolher Tecnologia da Informação/i,
    });
    fireEvent.click(collapseTIBtn);

    // ERP Corporativo não deve mais estar visível
    expect(within(deptList).queryByText('ERP Corporativo (SAP / Protheus)')).toBeNull();

    // Recolhe RH
    const collapseRHBtn = within(deptList).getByRole('button', {
      name: /Recolher Recursos Humanos/i,
    });
    fireEvent.click(collapseRHBtn);

    // Integração & Treinamento não deve mais estar visível
    expect(within(deptList).queryByText('Integração & Treinamento')).toBeNull();

    // Ambos os departamentos continuam recolhidos (o bug do useEffect re-expandindo não ocorre)
    expect(within(deptList).queryByText('ERP Corporativo (SAP / Protheus)')).toBeNull();
    expect(within(deptList).queryByText('Integração & Treinamento')).toBeNull();
  });

  it('auto-expande o departamento e categoria correspondente ao navegar para uma rota de documento', async () => {
    renderSidebarTest(['/documents/ti/POP-ERP-001']);

    const deptList = await screen.findByRole('list', { name: 'Departamentos Corporativos' });
    await waitFor(() => {
      expect(within(deptList).getByText('POP-ERP-001: Fechamento de Estoque')).toBeInTheDocument();
    });
  });

  it('exibe botões chevron com áreas de clique acessíveis e títulos explicativos', async () => {
    renderSidebarTest(['/']);

    const deptList = await screen.findByRole('list', { name: 'Departamentos Corporativos' });
    const chevronBtn = within(deptList).getByRole('button', {
      name: /Recolher Tecnologia da Informação/i,
    });
    expect(chevronBtn).toHaveAttribute('title', 'Recolher departamento');
    expect(chevronBtn.className).toContain('h-6');
    expect(chevronBtn.className).toContain('w-6');
  });

  it('apresenta contadores de documentos isolados em badges e títulos completos nos nós', async () => {
    renderSidebarTest(['/']);

    const deptList = await screen.findByRole('list', { name: 'Departamentos Corporativos' });
    await waitFor(() => {
      expect(within(deptList).getByText('ERP Corporativo (SAP / Protheus)')).toBeInTheDocument();
    });

    const catLink = within(deptList).getByRole('link', {
      name: /ERP Corporativo \(SAP \/ Protheus\)/i,
    });
    expect(catLink).toHaveAttribute('title', 'ERP Corporativo (SAP / Protheus)');

    // Os contadores de documentos com valor 1 devem ter título acessível
    const catBadges = within(deptList).getAllByTitle('1 procedimento');
    expect(catBadges.length).toBeGreaterThan(0);
    expect(catBadges[0].textContent).toBe('1');
  });

  it('botão "+ Novo Procedimento" é um botão semântico com tipo "button" que aciona o modal', async () => {
    renderSidebarTest(['/']);

    const newDocBtn = screen.getByRole('button', { name: /Novo Procedimento/i });
    expect(newDocBtn).toHaveAttribute('type', 'button');
    fireEvent.click(newDocBtn);

    const dialog = await screen.findByRole('dialog', { name: 'Criar Novo Procedimento' });
    expect(dialog).toBeInTheDocument();
  });
});
