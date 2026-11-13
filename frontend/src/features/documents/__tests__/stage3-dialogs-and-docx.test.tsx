import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/features/auth/context/auth-context';
import { ShellProvider, useShell } from '@/features/shell/context/shell-context';
import { NewDocumentDialog } from '@/features/documents/components/new-document-dialog';
import { ImportDocxDialog } from '@/features/imports/components/import-docx-dialog';
import { PublishVersionDialog } from '@/features/documents/components/publish-version-dialog';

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

const DEPARTMENTS = [{ id: '1', name: 'Tecnologia da Informação', slug: 'ti' }];
const CATEGORIES = [{ id: '11', name: 'ERP Corporativo', slug: 'erp-corporativo', department_id: '1' }];

const ACTIVE_DOC = {
  id: 'doc-1',
  title: 'POP-ERP-001',
  slug: 'POP-ERP-001',
  status: 'in_review' as const,
  department: { id: '1', name: 'Tecnologia da Informação', slug: 'ti' },
  category: { id: '11', name: 'ERP Corporativo', slug: 'erp-corporativo' },
  owner: 'Carlos Silva',
  current_version: {
    id: 'v1',
    version_number: 1,
    title_snapshot: 'POP-ERP-001',
    content_markdown: '# Conteúdo',
    created_at: '12/11/2026',
    is_published: false,
  },
  versions: [],
  comments: [],
  tags: [],
  can_edit: true,
  can_publish: true,
};

function DialogTriggers() {
  const { openNewDoc, openImportDocx, openPublishDialog, setActiveDocument } = useShell();
  return (
    <div>
      <button type="button" onClick={openNewDoc}>
        Abrir Novo Manual
      </button>
      <button type="button" onClick={openImportDocx}>
        Abrir Importar DOCX
      </button>
      <button
        type="button"
        onClick={() => {
          setActiveDocument(ACTIVE_DOC);
          openPublishDialog();
        }}
      >
        Abrir Publicar Versão
      </button>
    </div>
  );
}

function renderDialogs() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={['/']}>
          <ShellProvider>
            <DialogTriggers />
            <NewDocumentDialog />
            <ImportDocxDialog />
            <PublishVersionDialog />
            <Routes>
              <Route path="/" element={<div data-testid="catalog-route" />} />
              <Route
                path="/documents/:deptSlug/:docSlug/edit"
                element={<div data-testid="editor-route" />}
              />
              <Route
                path="/documents/:deptSlug/:docSlug"
                element={<div data-testid="reader-route" />}
              />
            </Routes>
          </ShellProvider>
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('Etapa 3 — Modais (Novo Procedimento, Importação DOCX e Publicação)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('NewDocumentDialog preserva slug editado manualmente, exibe ApiError do servidor e redireciona ao criar', async () => {
    let failCreate = true;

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
        if (url.includes('/api/categories')) {
          return Promise.resolve(
            new Response(JSON.stringify(CATEGORIES), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        if (url.includes('/api/documents') && init?.method === 'POST') {
          if (failCreate) {
            return Promise.resolve(
              new Response(JSON.stringify({ detail: 'Código/slug já cadastrado neste setor.' }), {
                status: 409,
                headers: { 'content-type': 'application/json' },
              })
            );
          }
          return Promise.resolve(
            new Response(
              JSON.stringify({ id: '99', slug: 'POP-FIN-999', dept_slug: 'ti' }),
              { status: 201, headers: { 'content-type': 'application/json' } }
            )
          );
        }
        return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      })
    );

    renderDialogs();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Novo Manual' }));

    await screen.findByRole('dialog', { name: 'Criar Novo Procedimento' });

    const titleInput = screen.getByPlaceholderText(/Manual de Fechamento/i);
    const slugInput = screen.getByPlaceholderText(/POP-TI-005/i) as HTMLInputElement;

    // Auto-sugestão inicial funcionando
    fireEvent.change(titleInput, { target: { value: 'Manual Teste' } });
    expect(slugInput.value).toContain('MAN-');

    // Usuário edita o slug manualmente com hífen: alterações posteriores no título NÃO podem sobrescrevê-lo
    fireEvent.change(slugInput, { target: { value: 'POP-FIN-999' } });
    fireEvent.change(titleInput, { target: { value: 'Manual Alterado Novamente' } });
    expect(slugInput.value).toBe('POP-FIN-999');

    // Submete com falha 409 -> exibe mensagem real do backend
    fireEvent.click(screen.getByRole('button', { name: /Criar e Abrir no Editor/i }));
    expect(
      await screen.findByText('Código/slug já cadastrado neste setor.')
    ).toBeInTheDocument();

    // Reenvia com sucesso -> navega ao editor
    failCreate = false;
    fireEvent.click(screen.getByRole('button', { name: /Criar e Abrir no Editor/i }));
    expect(await screen.findByTestId('editor-route')).toBeInTheDocument();
  });

  it('ImportDocxDialog valida extensão .docx, executa pipeline upload -> prévia -> confirmação e fecha com Escape', async () => {
    let confirmedBody: Record<string, unknown> | null = null;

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
        if (url.includes('/api/categories')) {
          return Promise.resolve(
            new Response(JSON.stringify(CATEGORIES), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        if (url.includes('/api/imports/docx-upload') && init?.method === 'POST') {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                file_token: 'tok-123',
                original_filename: 'procedimento.docx',
                sha256: 'abc123',
                size_bytes: 2048,
                suggested_title: 'Procedimento Extraído',
                suggested_slug: 'POP-TI-DOCX-01',
                markdown: '# Procedimento Extraído\n\nTexto convertido.',
                warnings: [],
                extracted_images: [
                  {
                    id: 'img-1',
                    filename: 'img-1.png',
                    mime_type: 'image/png',
                    size_bytes: 512,
                    sha256: 'h1',
                  },
                  {
                    id: 'img-2',
                    filename: 'img-2.png',
                    mime_type: 'image/png',
                    size_bytes: 512,
                    sha256: 'h2',
                  },
                ],
              }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            )
          );
        }
        if (url.includes('/api/imports/docx-confirm') && init?.method === 'POST') {
          confirmedBody = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
          return Promise.resolve(
            new Response(
              JSON.stringify({
                message: 'Manual importado com sucesso como rascunho!',
                document_id: '55',
                title: 'Procedimento Extraído',
                slug: 'POP-TI-DOCX-01',
                department_slug: 'ti',
              }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            )
          );
        }
        return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      })
    );

    renderDialogs();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Importar DOCX' }));

    const dialog = await screen.findByRole('dialog', {
      name: 'Importar Procedimento via DOCX',
    });
    const fileInput = dialog.querySelector('input[type="file"]') as HTMLInputElement;

    // Arquivo inválido (.pdf)
    const badFile = new File(['abc'], 'manual.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(
      await screen.findByText(/Apenas arquivos no formato Microsoft Word \(\.docx\)/i)
    ).toBeInTheDocument();

    // Arquivo válido (.docx)
    const validFile = new File(['docx-bytes'], 'procedimento.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    expect(await screen.findByText(/2 imagens extraídas/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue('Procedimento Extraído')).toBeInTheDocument();
    expect(screen.getByDisplayValue('POP-TI-DOCX-01')).toBeInTheDocument();
    expect(screen.getByText(/Texto convertido\./i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Criar Rascunho para Revisão/i }));
    expect(await screen.findByTestId('editor-route')).toBeInTheDocument();
    expect(confirmedBody).toEqual({
      file_token: 'tok-123',
      title: 'Procedimento Extraído',
      slug: 'POP-TI-DOCX-01',
      department_id: '1',
      category_id: null,
      content_markdown: '# Procedimento Extraído\n\nTexto convertido.',
    });

    // Reabre e testa Escape
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Importar DOCX' }));
    expect(
      await screen.findByRole('dialog', { name: 'Importar Procedimento via DOCX' })
    ).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Importar Procedimento via DOCX' })
      ).toBeNull();
    });
  });

  it('PublishVersionDialog exibe erro da API inline, publica versão e fecha com Escape', async () => {
    let failPublish = true;
    let transitionBody: unknown = null;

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
        if (url.includes('/transition') && init?.method === 'POST') {
          transitionBody = init.body ? JSON.parse(String(init.body)) : null;
          if (failPublish) {
            return Promise.resolve(
              new Response(JSON.stringify({ detail: 'Permissão insuficiente para homologação.' }), {
                status: 403,
                headers: { 'content-type': 'application/json' },
              })
            );
          }
          return Promise.resolve(
            new Response(
              JSON.stringify({ message: 'Publicado', status: 'published', version_number: 2 }),
              { status: 200, headers: { 'content-type': 'application/json' } }
            )
          );
        }
        return Promise.resolve(new Response(JSON.stringify(DEPARTMENTS), { status: 200 }));
      })
    );

    renderDialogs();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Publicar Versão' }));

    await screen.findByRole('dialog', { name: 'Publicar Versão Oficial' });
    const note = screen.getByPlaceholderText(/Atualização das regras/i);
    fireEvent.change(note, { target: { value: 'Homologação Q4' } });

    fireEvent.click(screen.getByRole('button', { name: /Confirmar e Publicar/i }));
    expect(
      await screen.findByText('Permissão insuficiente para homologação.')
    ).toBeInTheDocument();

    // Testa Escape
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Publicar Versão Oficial' })).toBeNull();

    // Reabre e publica com sucesso
    failPublish = false;
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Publicar Versão' }));
    const note2 = await screen.findByPlaceholderText(/Atualização das regras/i);
    fireEvent.change(note2, { target: { value: 'Homologação Q4' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar e Publicar/i }));

    expect(await screen.findByTestId('reader-route')).toBeInTheDocument();
    expect(transitionBody).toEqual({ target_status: 'published' });
  });

  it('ImportDocxDialog executa importação em lote (.zip/.docx) e exibe links para revisar rascunhos', async () => {
    let batchCalled = false;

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
        if (url.includes('/api/categories')) {
          return Promise.resolve(
            new Response(JSON.stringify(CATEGORIES), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          );
        }
        if (url.includes('/api/imports/docx-batch') && init?.method === 'POST') {
          batchCalled = true;
          return Promise.resolve(
            new Response(
              JSON.stringify({
                message: 'Lote processado: 1 importado(s), 1 falha(s).',
                department_slug: 'ti',
                imported_count: 1,
                failed_count: 1,
                items: [
                  {
                    filename: 'Manual-1.docx',
                    status: 'imported',
                    document_id: 'doc-b1',
                    title: 'Manual 1',
                    slug: 'manual-1',
                    department_slug: 'ti',
                    warnings: [],
                  },
                  {
                    filename: 'Corrompido.docx',
                    status: 'error',
                    error: 'Arquivo DOCX inválido ou corrompido.',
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

    renderDialogs();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Importar DOCX' }));

    await screen.findByRole('dialog', { name: 'Importar Procedimento via DOCX' });
    fireEvent.click(screen.getByRole('button', { name: /Em Lote/i }));

    const fileInput = document.querySelector('input[type="file"][multiple]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const zipFile = new File(['zip-bytes'], 'dropbox-ti.zip', { type: 'application/zip' });
    fireEvent.change(fileInput, { target: { files: [zipFile] } });

    expect(await screen.findByText('dropbox-ti.zip')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Importar Lote como Rascunhos/i }));

    expect(
      await screen.findByText('Lote processado: 1 importado(s), 1 falha(s).')
    ).toBeInTheDocument();
    expect(batchCalled).toBe(true);
    expect(screen.getByText('Manual 1')).toBeInTheDocument();
    expect(screen.getByText(/Corrompido\.docx: Arquivo DOCX inválido/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Revisar/i }));
    expect(await screen.findByTestId('editor-route')).toBeInTheDocument();
  });
});
