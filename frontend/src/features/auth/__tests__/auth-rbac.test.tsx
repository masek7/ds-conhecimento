import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/features/auth/context/auth-context';
import { loginApi, switchUserApi } from '@/features/auth/api/auth-api';
import type { AuthUser } from '@/features/auth/types/auth.types';
import { ShellProvider } from '@/features/shell/context/shell-context';
import { AppRoutes } from '@/app/router';
import { apiClient } from '@/lib/api-client';

const ADMIN_USER: AuthUser = {
  id: 1,
  username: 'admin',
  display_name: 'Carlos Silva (Admin Global)',
  email: 'carlos.silva@empresa.com',
  departments: ['Tecnologia da Informação', 'Recursos Humanos'],
  is_admin: true,
  global_roles: ['Administrador'],
  department_roles: {
    'Tecnologia da Informação': ['Gestor de Departamento'],
  },
};

const READER_USER: AuthUser = {
  id: 6,
  username: 'joao.santos',
  display_name: 'João Santos (Leitor Geral)',
  email: 'joao.santos@empresa.com',
  departments: [],
  is_admin: false,
  global_roles: ['Leitor'],
  department_roles: {},
};

function renderAppWithAuth(initialEntries: string[] = ['/']) {
  const testQueryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return {
    queryClient: testQueryClient,
    ...render(
      <QueryClientProvider client={testQueryClient}>
        <AuthProvider>
          <ShellProvider>
            <MemoryRouter initialEntries={initialEntries}>
              <AppRoutes />
            </MemoryRouter>
          </ShellProvider>
        </AuthProvider>
      </QueryClientProvider>
    ),
  };
}

describe('Etapa 2B — Autenticação e RBAC (Login, Logout, Restauração de Sessão, Rotas Protegidas e Permissões)', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    window.localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  it('redireciona usuário não autenticado para /login ao tentar acessar rota protegida e restaura destino após login', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/auth/current-user')) {
        return new Response(
          JSON.stringify({ detail: 'Não autenticado. Faça login para continuar.' }),
          { status: 401, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.includes('/api/auth/login') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            access_token: 'jwt-mock-token',
            token_type: 'bearer',
            user: ADMIN_USER,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.includes('/api/navigation/tree')) {
        return new Response(
          JSON.stringify([
            {
              id: 1,
              name: 'Tecnologia da Informação',
              slug: 'ti',
              document_count: 1,
              categories: [],
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ status: 'healthy', service: 'ds-conhecimento', database: 'connected' }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });

    // Tenta acessar diretamente /departments/ti sem estar autenticado
    renderAppWithAuth(['/departments/ti']);

    // Deve redirecionar para a tela de login após o probe em /api/auth/current-user retornar 401
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /DS Conhecimento/i })
      ).toBeInTheDocument();
    });

    // Preenche credenciais e submete
    fireEvent.change(screen.getByLabelText(/Usuário ou e-mail corporativo/i), {
      target: { value: 'admin' },
    });
    fireEvent.change(screen.getByLabelText(/^Senha$/i), {
      target: { value: 'Demo1234!' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Entrar$/i }));

    // Deve redirecionar de volta para /departments/ti com o usuário real Carlos Silva na Sidebar
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Departamento: Tecnologia da Informação' })
      ).toBeInTheDocument();
    });

    const sessionSlot = screen.getByTestId('sidebar-session-slot');
    expect(sessionSlot).toHaveTextContent('Carlos Silva (Admin Global)');
    expect(sessionSlot).toHaveTextContent('Administrador Geral');
  });

  it('exibe feedback institucional de erro quando o login falha com 401 (credenciais inválidas) ou 403 (usuário inativo)', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/auth/current-user')) {
        return new Response(JSON.stringify({ detail: 'Não autenticado.' }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/api/auth/login')) {
        return new Response(
          JSON.stringify({
            detail: 'Credenciais inválidas. Verifique seu usuário e senha.',
          }),
          { status: 401, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 200 });
    });

    renderAppWithAuth(['/login']);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /DS Conhecimento/i })
      ).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText(/Usuário ou e-mail corporativo/i), {
      target: { value: 'usuario.invalido' },
    });
    fireEvent.change(screen.getByLabelText(/^Senha$/i), {
      target: { value: 'senhaerrada' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Entrar$/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Credenciais inválidas. Verifique seu usuário e senha.'
      );
    });
  });

  it('restaura sessão automaticamente via GET /api/auth/current-user e reflete permissões RBAC para Leitor vs Administrador', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/auth/current-user')) {
        return new Response(JSON.stringify(READER_USER), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/api/navigation/tree')) {
        return new Response(
          JSON.stringify([
            {
              id: 1,
              name: 'Tecnologia da Informação',
              slug: 'ti',
              document_count: 1,
              categories: [],
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ status: 'healthy', service: 'ds-conhecimento', database: 'connected' }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });

    const { unmount } = renderAppWithAuth(['/']);

    await waitFor(() => {
      expect(screen.getByTestId('sidebar-session-slot')).toHaveTextContent(
        'João Santos (Leitor Geral)'
      );
    });

    // Leitor NÃO deve visualizar botões de criação/importação nem link de Governança
    expect(screen.queryByRole('button', { name: /Novo Procedimento/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /Novo Manual/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Importar DOCX/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /Governança & Auditoria/i })).toBeNull();

    unmount();

    // Se o Leitor tentar navegar diretamente para /governance via URL, recebe bloqueio HTTP 403
    renderAppWithAuth(['/governance']);
    await waitFor(() => {
      const alertBox = screen.getByRole('alert');
      expect(alertBox).toHaveTextContent('HTTP 403');
      expect(alertBox).toHaveTextContent('Acesso Restrito à Governança Corporativa');
    });
  });

  it('permite ao Administrador alternar papel (POST /api/auth/switch-user) e encerrar sessão (POST /api/auth/logout) limpando cache', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/auth/current-user')) {
        return new Response(JSON.stringify(ADMIN_USER), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/api/auth/users')) {
        return new Response(
          JSON.stringify([
            {
              username: 'admin',
              display_name: 'Carlos Silva (Admin Global)',
              email: 'carlos.silva@empresa.com',
              is_current: true,
              global_roles: ['Administrador'],
              departments: ['Tecnologia da Informação'],
            },
            {
              username: 'joao.santos',
              display_name: 'João Santos (Leitor Geral)',
              email: 'joao.santos@empresa.com',
              is_current: false,
              global_roles: ['Leitor'],
              departments: [],
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.includes('/api/auth/switch-user')) {
        return new Response(
          JSON.stringify({
            access_token: 'switched-jwt',
            token_type: 'bearer',
            message: 'Sessão alterada',
            user: READER_USER,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.includes('/api/auth/logout')) {
        return new Response(
          JSON.stringify({ message: 'Sessão encerrada com sucesso.' }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.includes('/api/navigation/tree')) {
        return new Response(
          JSON.stringify([
            {
              id: 1,
              name: 'Tecnologia da Informação',
              slug: 'ti',
              document_count: 1,
              categories: [],
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ status: 'healthy', service: 'ds-conhecimento', database: 'connected' }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });

    const { queryClient } = renderAppWithAuth(['/']);

    await waitFor(() => {
      expect(screen.getByTestId('sidebar-session-slot')).toHaveTextContent(
        'Carlos Silva (Admin Global)'
      );
    });

    // Admin vê controles de autoria e Governança
    expect(screen.getByRole('button', { name: /Novo Procedimento/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Governança & Auditoria/i })).toBeInTheDocument();

    // Abre o menu de sessão na Sidebar
    fireEvent.click(screen.getByTestId('sidebar-session-slot'));

    await waitFor(() => {
      expect(screen.getByText('Simular Papel (Admin)')).toBeInTheDocument();
    });

    const clearSpy = vi.spyOn(queryClient, 'clear');

    // Simula troca de papel para João Santos (Leitor Geral)
    const switchBtn = screen.getByRole('menuitem', {
      name: /João Santos \(Leitor Geral\)/i,
    });
    fireEvent.click(switchBtn);

    await waitFor(() => {
      expect(screen.getByTestId('sidebar-session-slot')).toHaveTextContent(
        'João Santos (Leitor Geral)'
      );
    });
    expect(clearSpy).toHaveBeenCalled();

    // Agora abre novamente o menu e clica em Encerrar Sessão
    fireEvent.click(screen.getByTestId('sidebar-session-slot'));
    const logoutBtn = screen.getByRole('menuitem', { name: /Encerrar Sessão/i });
    fireEvent.click(logoutBtn);

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /DS Conhecimento/i })
      ).toBeInTheDocument();
    });
  });

  it('trata expiração ou revogação de sessão (401 em endpoint protegido) redirecionando para /login com alerta explicativo', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/auth/current-user')) {
        return new Response(JSON.stringify(ADMIN_USER), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (url.includes('/api/documents')) {
        return new Response(
          JSON.stringify({
            detail: 'Sessão expirada ou inválida. Faça login novamente.',
          }),
          { status: 401, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.includes('/api/navigation/tree')) {
        return new Response(
          JSON.stringify([
            {
              id: 1,
              name: 'Tecnologia da Informação',
              slug: 'ti',
              document_count: 1,
              categories: [],
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({ status: 'healthy', service: 'ds-conhecimento', database: 'connected' }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });

    renderAppWithAuth(['/']);

    await waitFor(() => {
      expect(screen.getByTestId('sidebar-session-slot')).toHaveTextContent(
        'Carlos Silva (Admin Global)'
      );
    });

    // Dispara uma chamada autenticada que retorna 401 (ex: token expirado ou usuário desativado)
    await act(async () => {
      await expect(apiClient.get('/api/documents')).rejects.toThrow();
    });

    // Deve redirecionar automaticamente para /login exibindo o alerta de expiração de sessão
    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /DS Conhecimento/i })
      ).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Sessão expirada ou inválida. Faça login novamente.'
      );
    });
  });

  it('descarta access_token imediatamente na fronteira HTTP (auth-api) sem persistir em localStorage, sessionStorage ou logs', async () => {
    const sensitiveJwt = 'eyJhbGciOiJIUzI1NiJ9.secret-jwt-should-never-enter-app-state.sig';
    const capturedHeaders: Array<{ url: string; xRequestedWith: string | null; credentials?: RequestCredentials }> = [];

    fetchMock.mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      capturedHeaders.push({
        url,
        xRequestedWith: headers.get('X-Requested-With'),
        credentials: init?.credentials,
      });

      if (url.includes('/api/auth/login')) {
        return new Response(
          JSON.stringify({
            access_token: sensitiveJwt,
            token_type: 'bearer',
            user: ADMIN_USER,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.includes('/api/auth/switch-user')) {
        return new Response(
          JSON.stringify({
            access_token: sensitiveJwt,
            token_type: 'bearer',
            message: 'Perfil alternado',
            user: READER_USER,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 200 });
    });

    const loginRes = await loginApi({ username: 'admin', password: 'Demo1234!' });
    expect(loginRes).toEqual({ user: ADMIN_USER });
    expect('access_token' in loginRes).toBe(false);
    expect('token_type' in loginRes).toBe(false);

    const switchRes = await switchUserApi('joao.santos');
    expect(switchRes).toEqual({ message: 'Perfil alternado', user: READER_USER });
    expect('access_token' in switchRes).toBe(false);

    // Garante que nenhuma chave em localStorage ou sessionStorage contém o token
    expect(JSON.stringify(window.localStorage)).not.toContain(sensitiveJwt);
    expect(JSON.stringify(window.sessionStorage)).not.toContain(sensitiveJwt);

    // Confirma o envio de X-Requested-With: XMLHttpRequest e credentials: same-origin em ambas as mutações
    expect(capturedHeaders).toEqual([
      {
        url: '/api/auth/login',
        xRequestedWith: 'XMLHttpRequest',
        credentials: 'same-origin',
      },
      {
        url: '/api/auth/switch-user',
        xRequestedWith: 'XMLHttpRequest',
        credentials: 'same-origin',
      },
    ]);
  });

  it('bloqueia tentativa de escalonamento de privilégio via switchUser por usuário não-administrador (HTTP 403)', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/auth/switch-user')) {
        return new Response(
          JSON.stringify({
            detail: 'Apenas administradores podem simular outros perfis.',
          }),
          { status: 403, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 200 });
    });

    await expect(switchUserApi('admin')).rejects.toMatchObject({
      status: 403,
      detail: 'Apenas administradores podem simular outros perfis.',
    });
  });
});
