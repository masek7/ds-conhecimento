import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { ShellProvider } from '@/features/shell/context/shell-context';
import { ToastProvider } from '@/components/ui/toast';
import { CommentsDrawer } from '@/features/documents/components/comments-drawer';
import { GovernancePage } from '@/features/governance/pages/governance-page';
import type { DocumentDetails } from '@/features/documents/api/documents-api';
import { useShell } from '@/features/shell/context/shell-context';
import * as React from 'react';

const DOC_WITH_ANCHORED_COMMENT: DocumentDetails = {
  id: 'doc-10',
  title: 'POP-TI-010 Backup',
  slug: 'pop-ti-010-backup',
  status: 'published',
  department: { id: 'd1', name: 'TI', slug: 'ti' },
  category: { id: 'c1', name: 'Operações', slug: 'operacoes' },
  owner: 'Admin',
  current_version: {
    id: 'v2',
    version_number: 2,
    title_snapshot: 'POP-TI-010 Backup',
    content_markdown: '# Backup',
    created_at: '13/11/2026 10:00',
    is_published: true,
  },
  versions: [],
  comments: [
    {
      id: 'c-1',
      body: 'Ajustar janela de retenção.',
      author: 'Mariana Costa',
      is_resolved: false,
      version_number: 1,
      anchor_data: {
        quote: 'retenção mínima de 30 dias',
        version_number: 1,
      },
      is_anchor_outdated: true,
      created_at: '13/11/2026 09:30',
    },
  ],
  tags: [],
  can_edit: true,
  can_publish: true,
};

function CommentsDrawerHarness() {
  const { setActiveDocument, openCommentsDrawer, setPendingCommentAnchor } = useShell();
  React.useEffect(() => {
    setActiveDocument(DOC_WITH_ANCHORED_COMMENT);
    setPendingCommentAnchor({
      quote: 'rotina diária às 02h',
      version_number: 2,
    });
    openCommentsDrawer();
  }, [setActiveDocument, openCommentsDrawer, setPendingCommentAnchor]);
  return <CommentsDrawer />;
}

describe('Trilha 2 — Frontend Features', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('CommentsDrawer displays anchored quote, version badge, and Trecho alterado indicator', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <ShellProvider>
          <CommentsDrawerHarness />
        </ShellProvider>
      </QueryClientProvider>
    );

    expect(await screen.findByText(/Trecho citado \(v1\)/)).toBeInTheDocument();
    expect(screen.getByText('Trecho alterado')).toBeInTheDocument();
    expect(screen.getByText(/retenção mínima de 30 dias/)).toBeInTheDocument();
    expect(screen.getByText(/Ancorado no trecho \(v2\):/)).toBeInTheDocument();
  });

  it('GovernancePage renders Departamentos & Categorias tab and opens Novo Departamento dialog', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('/api/admin/users')) {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        if (url.includes('/api/admin/audit/logs')) {
          return new Response(JSON.stringify({ total: 0, logs: [] }), { status: 200 });
        }
        if (url.includes('/api/admin/departments')) {
          return new Response(
            JSON.stringify([
              {
                id: 'dept-1',
                name: 'Tecnologia da Informação',
                slug: 'ti',
                is_active: true,
                document_count: 4,
                category_count: 2,
              },
            ]),
            { status: 200 }
          );
        }
        if (url.includes('/api/admin/categories')) {
          return new Response(
            JSON.stringify([
              {
                id: 'cat-1',
                name: 'Segurança',
                slug: 'seguranca',
                department_id: 'dept-1',
                department_name: 'Tecnologia da Informação',
                document_count: 2,
              },
            ]),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify([]), { status: 200 });
      })
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <MemoryRouter>
            <GovernancePage />
          </MemoryRouter>
        </ToastProvider>
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Departamentos & Categorias/i }));
    expect(await screen.findByText('Tecnologia da Informação')).toBeInTheDocument();
    expect(await screen.findByText('Segurança')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Novo Departamento/i }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });
});
