import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/features/auth/context/auth-context';
import type { AuthUser } from '@/features/auth/types/auth.types';
import {
  CascadeTree,
  NAV_TREE_STORAGE_PREFIX,
  type PersistedNavigationExpansion,
} from '@/features/navigation/components/cascade-tree';

const USER_ADMIN: AuthUser = {
  id: 101,
  username: 'admin',
  display_name: 'Carlos Silva',
  email: 'carlos.silva@empresa.com',
  departments: ['ti', 'rh'],
  is_admin: true,
  global_roles: ['Administrador'],
  department_roles: {},
};

const USER_READER: AuthUser = {
  id: 202,
  username: 'joao.santos',
  display_name: 'João Santos',
  email: 'joao.santos@empresa.com',
  departments: ['rh'],
  is_admin: false,
  global_roles: ['Leitor'],
  department_roles: {},
};

const SAMPLE_TREE = [
  {
    id: 'ti',
    slug: 'ti',
    name: 'Tecnologia da Informação',
    document_count: 3,
    categories: [
      {
        id: 'erp',
        slug: 'erp-corporativo',
        name: 'ERP Corporativo',
        is_global: false,
        document_count: 3,
        documents: [
          {
            id: 'doc-pub',
            slug: 'POP-ERP-001',
            title: 'POP-ERP-001: Fechamento de Estoque',
            status: 'published' as const,
            version: 'v2',
            department_slug: 'ti',
          },
          {
            id: 'doc-draft',
            slug: 'POP-ERP-002',
            title: 'POP-ERP-002: Rascunho Fiscal',
            status: 'draft' as const,
            version: 'v1',
            department_slug: 'ti',
          },
          {
            id: 'doc-review',
            slug: 'POP-ERP-003',
            title: 'POP-ERP-003: Revisão Contábil',
            status: 'in_review' as const,
            version: 'v1',
            department_slug: 'ti',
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
        is_global: false,
        document_count: 1,
        documents: [
          {
            id: 'doc-nostatus',
            slug: 'PRO-RH-001',
            title: 'PRO-RH-001: Integração Sem Status',
            version: 'v1',
            department_slug: 'rh',
          },
        ],
      },
    ],
  },
];

function RouteNavigatorHelper({ target }: { target: string }) {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(target)}>
      Ir para {target}
    </button>
  );
}

function renderCascadeTree({
  user = USER_ADMIN,
  initialEntries = ['/'],
  extraNavTarget,
}: {
  user?: AuthUser | null;
  initialEntries?: string[];
  extraNavTarget?: string;
} = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  const utils = render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider initialUser={user}>
        <MemoryRouter initialEntries={initialEntries}>
          <CascadeTree />
          {extraNavTarget ? <RouteNavigatorHelper target={extraNavTarget} /> : null}
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );

  return { ...utils, queryClient };
}

describe('Etapa 2C — Consolidação da Árvore de Navegação em Cascata', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    window.localStorage.clear();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  describe('Estados da API (Loading, Error/Retry, Empty, Success)', () => {
    it('exibe skeleton compatível durante o estado de carregamento (Loading)', () => {
      fetchMock.mockImplementation(() => new Promise(() => {}));

      renderCascadeTree();

      const loading = screen.getByTestId('navigation-tree-loading');
      expect(loading).toBeInTheDocument();
      expect(loading).toHaveAttribute('aria-busy', 'true');
      expect(screen.queryByText('Tecnologia da Informação')).toBeNull();
    });

    it('exibe mensagem discreta de erro e permite tentar novamente (Error e Retry)', async () => {
      let attempt = 0;
      fetchMock.mockImplementation(async () => {
        attempt += 1;
        if (attempt === 1) {
          return new Response(JSON.stringify({ detail: 'Erro interno' }), {
            status: 500,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response(JSON.stringify(SAMPLE_TREE), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      });

      renderCascadeTree();

      const errorBox = await screen.findByTestId('navigation-tree-error');
      expect(errorBox).toHaveAttribute('role', 'alert');
      expect(errorBox).toHaveTextContent('Não foi possível carregar os departamentos.');

      const retryBtn = within(errorBox).getByRole('button', { name: /Tentar novamente/i });
      fireEvent.click(retryBtn);

      await waitFor(() => {
        expect(screen.getByText('Tecnologia da Informação')).toBeInTheDocument();
      });
      expect(attempt).toBe(2);
    });

    it('exibe estado vazio legítimo sem dados fictícios quando a API retorna lista vazia (Empty)', async () => {
      fetchMock.mockResolvedValue(
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );

      renderCascadeTree();

      const emptyBox = await screen.findByTestId('navigation-tree-empty');
      expect(emptyBox).toHaveTextContent('Nenhum departamento disponível para o seu usuário.');
      expect(screen.queryByText('Tecnologia da Informação')).toBeNull();
    });

    it('renderiza exclusivamente os dados retornados pela API (Success)', async () => {
      fetchMock.mockResolvedValue(
        new Response(
          JSON.stringify([
            {
              id: 'juridico',
              slug: 'juridico',
              name: 'Jurídico Corporativo',
              document_count: 1,
              categories: [],
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        )
      );

      renderCascadeTree();

      expect(await screen.findByText('Jurídico Corporativo')).toBeInTheDocument();
      expect(screen.queryByText('Tecnologia da Informação')).toBeNull();
    });
  });

  describe('Persistência, Validação e Isolamento por Usuário', () => {
    it('salva expansão no localStorage com chave versionada por usuário e restaura após remontagem', async () => {
      fetchMock.mockImplementation(
        async () =>
          new Response(JSON.stringify(SAMPLE_TREE), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
      );

      const { unmount } = renderCascadeTree({ user: USER_ADMIN });

      await screen.findByText('ERP Corporativo');

      // Recolhe o departamento TI manualmente
      fireEvent.click(
        screen.getByRole('button', { name: /Recolher Tecnologia da Informação/i })
      );
      expect(screen.queryByText('ERP Corporativo')).toBeNull();

      const key = `${NAV_TREE_STORAGE_PREFIX}${USER_ADMIN.id}`;
      const storedRaw = window.localStorage.getItem(key);
      expect(storedRaw).not.toBeNull();
      const stored = JSON.parse(storedRaw!) as PersistedNavigationExpansion;
      expect(stored.expandedDepts).not.toContain('ti');
      expect(stored.expandedDepts).toContain('rh');

      // Remonta simulando recarregamento da página
      unmount();
      renderCascadeTree({ user: USER_ADMIN });

      await screen.findByText('Tecnologia da Informação');
      // TI deve permanecer recolhido e RH expandido
      expect(screen.queryByText('ERP Corporativo')).toBeNull();
      expect(screen.getByText('Integração & Treinamento')).toBeInTheDocument();
    });

    it('descarta identificadores inexistentes armazenados e recupera-se de JSON corrompido', async () => {
      const key = `${NAV_TREE_STORAGE_PREFIX}${USER_ADMIN.id}`;
      window.localStorage.setItem(
        key,
        JSON.stringify({
          expandedDepts: ['ti', 'dept-fantasma'],
          expandedCats: ['ti:erp-corporativo', 'ti:cat-inexistente'],
        })
      );

      fetchMock.mockImplementation(
        async () =>
          new Response(JSON.stringify(SAMPLE_TREE), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
      );

      const { unmount } = renderCascadeTree({ user: USER_ADMIN });

      await screen.findByText('ERP Corporativo');
      const cleaned = JSON.parse(window.localStorage.getItem(key)!) as PersistedNavigationExpansion;
      expect(cleaned.expandedDepts).toEqual(['ti']);
      expect(cleaned.expandedCats).toEqual(['ti:erp-corporativo']);

      // Agora testa JSON inválido/corrompido
      unmount();
      window.localStorage.setItem(key, '{json-corrompido!!!');

      renderCascadeTree({ user: USER_ADMIN });
      await screen.findByText('ERP Corporativo');
      expect(screen.getByText('Integração & Treinamento')).toBeInTheDocument();
    });

    it('isola preferências entre usuários distintos e na troca de usuário', async () => {
      const adminKey = `${NAV_TREE_STORAGE_PREFIX}${USER_ADMIN.id}`;
      const readerKey = `${NAV_TREE_STORAGE_PREFIX}${USER_READER.id}`;

      window.localStorage.setItem(
        adminKey,
        JSON.stringify({ expandedDepts: [], expandedCats: [] })
      );
      window.localStorage.setItem(
        readerKey,
        JSON.stringify({ expandedDepts: ['rh'], expandedCats: ['rh:onboarding'] })
      );

      fetchMock.mockImplementation(
        async () =>
          new Response(JSON.stringify(SAMPLE_TREE), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
      );

      // Renderiza como Admin (tudo recolhido conforme sua preferência)
      const { unmount } = renderCascadeTree({ user: USER_ADMIN });
      await screen.findByText('Tecnologia da Informação');
      expect(screen.queryByText('Integração & Treinamento')).toBeNull();
      unmount();

      // Troca para Leitor (RH e onboarding devem abrir conforme preferência do Leitor)
      renderCascadeTree({ user: USER_READER });
      await screen.findByText('Integração & Treinamento');
      expect(screen.getByText('PRO-RH-001: Integração Sem Status')).toBeInTheDocument();
      expect(screen.queryByText('ERP Corporativo')).toBeNull();
    });
  });

  describe('Expansão, Navegação Reativa e Controle Expandir / Recolher Tudo', () => {
    it('expande reativamente ao navegar de rota e suporta Expandir tudo / Recolher tudo', async () => {
      const key = `${NAV_TREE_STORAGE_PREFIX}${USER_ADMIN.id}`;
      window.localStorage.setItem(
        key,
        JSON.stringify({ expandedDepts: [], expandedCats: [] })
      );

      fetchMock.mockImplementation(
        async () =>
          new Response(JSON.stringify(SAMPLE_TREE), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
      );

      renderCascadeTree({
        user: USER_ADMIN,
        initialEntries: ['/'],
        extraNavTarget: '/documents/ti/POP-ERP-001',
      });

      await screen.findByText('Tecnologia da Informação');
      expect(screen.queryByText('ERP Corporativo')).toBeNull();

      // Navega para um documento de TI -> ramo TI e ERP Corporativo devem expandir reativamente
      fireEvent.click(screen.getByRole('button', { name: 'Ir para /documents/ti/POP-ERP-001' }));

      await waitFor(() => {
        expect(screen.getByText('POP-ERP-001: Fechamento de Estoque')).toBeInTheDocument();
      });

      // Estado parcialmente expandido (TI aberto, RH fechado) -> botão deve oferecer "Expandir tudo"
      const expandAllBtn = screen.getByRole('button', { name: 'Expandir tudo' });
      fireEvent.click(expandAllBtn);

      expect(screen.getByText('Integração & Treinamento')).toBeInTheDocument();
      expect(screen.getByText('PRO-RH-001: Integração Sem Status')).toBeInTheDocument();

      // Agora todos expandidos -> botão muda para "Recolher tudo"
      const collapseAllBtn = screen.getByRole('button', { name: 'Recolher tudo' });
      fireEvent.click(collapseAllBtn);

      expect(screen.queryByText('ERP Corporativo')).toBeNull();
      expect(screen.queryByText('Integração & Treinamento')).toBeNull();

      const persisted = JSON.parse(window.localStorage.getItem(key)!) as PersistedNavigationExpansion;
      expect(persisted.expandedDepts).toEqual([]);
      expect(persisted.expandedCats).toEqual([]);
    });
  });

  describe('Indicadores de Status Editorial e Acessibilidade', () => {
    it('exibe indicadores apenas para draft e in_review com tooltip e descrição acessível', async () => {
      fetchMock.mockImplementation(
        async () =>
          new Response(JSON.stringify(SAMPLE_TREE), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
      );

      renderCascadeTree({ user: USER_ADMIN });

      await screen.findByText('POP-ERP-001: Fechamento de Estoque');

      // Published: sem indicador adicional
      const pubLink = screen.getByRole('link', { name: /POP-ERP-001: Fechamento de Estoque/i });
      expect(within(pubLink).queryByTestId(/doc-status-indicator/i)).toBeNull();

      // Draft: ponto cinza com tooltip e texto acessível
      const draftLink = screen.getByRole('link', { name: /POP-ERP-002: Rascunho Fiscal/i });
      const draftIndicator = within(draftLink).getByTestId('doc-status-indicator-draft');
      expect(draftIndicator).toHaveAttribute('title', 'Status: Rascunho');
      expect(draftLink).toHaveTextContent('(Rascunho)');

      // In Review: ponto âmbar com tooltip e texto acessível
      const reviewLink = screen.getByRole('link', { name: /POP-ERP-003: Revisão Contábil/i });
      const reviewIndicator = within(reviewLink).getByTestId('doc-status-indicator-in_review');
      expect(reviewIndicator).toHaveAttribute('title', 'Status: Em revisão');
      expect(reviewLink).toHaveTextContent('(Em revisão)');

      // Sem status: nenhum indicador inferido
      const noStatusLink = screen.getByRole('link', { name: /PRO-RH-001: Integração Sem Status/i });
      expect(within(noStatusLink).queryByTestId(/doc-status-indicator/i)).toBeNull();
    });

    it('mantém aria-expanded, aria-controls e semântica de listas aninhadas sem role="tree"', async () => {
      fetchMock.mockImplementation(
        async () =>
          new Response(JSON.stringify(SAMPLE_TREE), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
      );

      renderCascadeTree({ user: USER_ADMIN });

      await screen.findByText('Tecnologia da Informação');

      expect(screen.queryByRole('tree')).toBeNull();
      expect(screen.queryByRole('treeitem')).toBeNull();

      const tiToggle = screen.getByRole('button', { name: /Recolher Tecnologia da Informação/i });
      expect(tiToggle).toHaveAttribute('aria-expanded', 'true');
      const controlledId = tiToggle.getAttribute('aria-controls');
      expect(controlledId).toBe('nav-dept-ti');
      expect(document.getElementById(controlledId!)).toBeInTheDocument();

      fireEvent.click(tiToggle);
      const tiExpand = screen.getByRole('button', { name: /Expandir Tecnologia da Informação/i });
      expect(tiExpand).toHaveAttribute('aria-expanded', 'false');
      expect(tiExpand).not.toHaveAttribute('aria-controls');
    });
  });
});
