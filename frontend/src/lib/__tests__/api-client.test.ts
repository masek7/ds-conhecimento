import { describe, it, expect, vi, beforeEach } from 'vitest';
import { apiRequest, downloadAuthenticatedBlob, ApiError } from '../api-client';

describe('Cliente HTTP Seguro (api-client.ts)', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('envia credentials: "same-origin" em GET e adiciona X-Requested-With: XMLHttpRequest em mutações', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ id: 1, title: 'POP-ERP-001' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      })
    );

    const data = await apiRequest<{ id: number; title: string }>('/api/documents', {
      method: 'POST',
      body: { title: 'POP-ERP-001' },
    });
    expect(data).toEqual({ id: 1, title: 'POP-ERP-001' });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/documents');
    expect(options.credentials).toBe('same-origin');

    const headers = options.headers as Headers;
    expect(headers.get('X-Requested-With')).toBe('XMLHttpRequest');
    expect(headers.get('Content-Type')).toBe('application/json');
  });

  it('não define Content-Type manual em uploads multipart (FormData), preservando o boundary do navegador e o header X-Requested-With', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ url: '/api/media/anexo.png' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );

    const formData = new FormData();
    formData.append('file', new Blob(['conteudo'], { type: 'image/png' }), 'anexo.png');

    await apiRequest<{ url: string }>('/api/media/upload', {
      method: 'POST',
      body: formData,
    });

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = options.headers as Headers;
    expect(headers.get('X-Requested-With')).toBe('XMLHttpRequest');
    expect(headers.get('Content-Type')).toBeNull();
  });

  it('bloqueia tentativa de trafegar token ou access_token na query string (CWE-598)', async () => {
    await expect(
      apiRequest('/api/documents/1/export/pdf', {
        params: { token: 'jwt-secreto' },
      })
    ).rejects.toThrow(/Violação de segurança: tokens não podem ser transmitidos via query parameters/);
  });

  it('realiza download autenticado de PDF via Blob sem expor token na URL', async () => {
    const fakePdfBlob = new Blob(['%PDF-1.4 fake pdf'], { type: 'application/pdf' });
    fetchMock.mockResolvedValueOnce(
      new Response(fakePdfBlob, {
        status: 200,
        headers: { 'content-type': 'application/pdf' },
      })
    );

    const blob = await downloadAuthenticatedBlob('/api/documents/1/export/pdf', {
      version: 2,
    });

    expect(blob).toBeInstanceOf(Blob);
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/documents/1/export/pdf?version=2');
    expect(url).not.toContain('token=');
    expect(options.credentials).toBe('same-origin');
    expect((options.headers as Headers).get('X-Requested-With')).toBe('XMLHttpRequest');
  });

  it('propaga ApiError com status e detail estruturado quando o FastAPI retorna erro', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ detail: 'Permissão insuficiente (RBAC).' }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      })
    );

    await expect(apiRequest('/api/admin/users')).rejects.toMatchObject({
      name: 'ApiError',
      status: 403,
      detail: 'Permissão insuficiente (RBAC).',
    } satisfies Partial<ApiError>);
  });

  it('formata lista de erros de validação (HTTP 422 Pydantic) no detail de ApiError', async () => {
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          detail: [
            { loc: ['body', 'file_token'], msg: 'Field required' },
            { loc: ['body', 'content_markdown'], msg: 'Field required' },
          ],
        }),
        {
          status: 422,
          headers: { 'content-type': 'application/json' },
        }
      )
    );

    await expect(apiRequest('/api/imports/docx-confirm', { method: 'POST', body: {} })).rejects.toMatchObject({
      name: 'ApiError',
      status: 422,
      detail: 'file_token: Field required; content_markdown: Field required',
    } satisfies Partial<ApiError>);
  });
});
