import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { GovernancePage } from '../pages/governance-page';
import * as governanceApi from '../api/governance-api';

const MOCK_ADMIN_USERS: governanceApi.AdminUserItem[] = [
  {
    id: 1,
    username: 'carlos.silva',
    display_name: 'Carlos Silva (Administrador)',
    email: 'carlos.silva@empresa.com',
    is_active: true,
    is_admin: true,
    global_roles: ['Administrador'],
    departments: ['Tecnologia da Informação'],
    department_roles: { 'Tecnologia da Informação': ['Gestor'] },
  },
  {
    id: 2,
    username: 'joao.santos',
    display_name: 'João Santos (Leitor Geral)',
    email: 'joao.santos@empresa.com',
    is_active: true,
    is_admin: false,
    global_roles: ['Leitor'],
    departments: ['Operações & Logística'],
    department_roles: { 'Operações & Logística': ['Leitor'] },
  },
];

describe('Governança Corporativa — Gestão de Usuários (Criação, Edição e Status)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(governanceApi, 'fetchAdminUsersApi').mockResolvedValue(MOCK_ADMIN_USERS);
    vi.spyOn(governanceApi, 'fetchAuditLogsApi').mockResolvedValue({ total: 0, logs: [] });
  });

  function renderPage() {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    return render(
      <QueryClientProvider client={queryClient}>
        <GovernancePage />
      </QueryClientProvider>
    );
  }

  it('exibe o botão "Novo Colaborador" e o botão "Editar" em cada linha de usuário', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Carlos Silva (Administrador)')).toBeInTheDocument();
    });

    // Botão Novo Colaborador presente
    const btnNewUser = screen.getByRole('button', { name: /novo colaborador/i });
    expect(btnNewUser).toBeInTheDocument();

    // Botões Editar presentes
    const editButtons = screen.getAllByRole('button', { name: /editar/i });
    expect(editButtons.length).toBe(2);
  });

  it('abre o modal "Novo Colaborador" e submete a criação via API', async () => {
    const createSpy = vi.spyOn(governanceApi, 'createAdminUserApi').mockResolvedValue({
      id: 3,
      username: 'mariana.costa',
      display_name: 'Mariana Costa',
      email: 'mariana.costa@empresa.com',
      is_active: true,
      is_admin: false,
      global_roles: ['Editor'],
      departments: ['Tecnologia da Informação'],
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Carlos Silva (Administrador)')).toBeInTheDocument();
    });

    // Abre o modal de cadastro
    fireEvent.click(screen.getByRole('button', { name: /novo colaborador/i }));

    expect(screen.getByRole('heading', { name: 'Novo Colaborador' })).toBeInTheDocument();

    // Preenche o formulário
    fireEvent.change(screen.getByPlaceholderText('ex: rodrigo.silva'), {
      target: { value: 'mariana.costa' },
    });
    fireEvent.change(screen.getByPlaceholderText('ex: Rodrigo Silva'), {
      target: { value: 'Mariana Costa' },
    });
    fireEvent.change(screen.getByPlaceholderText('ex: rodrigo.silva@disantinni.com.br'), {
      target: { value: 'mariana.costa@empresa.com' },
    });
    fireEvent.change(screen.getByPlaceholderText('Mínimo de 6 caracteres'), {
      target: { value: 'SenhaForte123!' },
    });

    // Submete o formulário
    fireEvent.click(screen.getByRole('button', { name: /cadastrar colaborador/i }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          username: 'mariana.costa',
          display_name: 'Mariana Costa',
          email: 'mariana.costa@empresa.com',
          password: 'SenhaForte123!',
        })
      );
    });
  });

  it('abre o modal "Editar Colaborador" preenchido com dados existentes e submete alteração via API', async () => {
    const updateSpy = vi.spyOn(governanceApi, 'updateAdminUserApi').mockResolvedValue({
      ...MOCK_ADMIN_USERS[1],
      display_name: 'João Santos Silva (Promovido)',
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('João Santos (Leitor Geral)')).toBeInTheDocument();
    });

    // Clica no botão Editar do segundo usuário
    const editButtons = screen.getAllByRole('button', { name: /editar/i });
    fireEvent.click(editButtons[1]);

    expect(screen.getByRole('heading', { name: 'Editar Colaborador' })).toBeInTheDocument();

    // Campo de username desabilitado para edição
    const usernameInput = screen.getByPlaceholderText('ex: rodrigo.silva');
    expect(usernameInput).toBeDisabled();
    expect(usernameInput).toHaveValue('joao.santos');

    // Modifica o nome
    const nameInput = screen.getByPlaceholderText('ex: Rodrigo Silva');
    expect(nameInput).toHaveValue('João Santos (Leitor Geral)');
    fireEvent.change(nameInput, {
      target: { value: 'João Santos Silva (Promovido)' },
    });

    // Submete a atualização
    fireEvent.click(screen.getByRole('button', { name: /atualizar colaborador/i }));

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith(
        2,
        expect.objectContaining({
          display_name: 'João Santos Silva (Promovido)',
        })
      );
    });
  });

  it('permite alternar papel global usando o Select customizado e vincular departamentos com Checkbox oficial', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Carlos Silva (Administrador)')).toBeInTheDocument();
    });

    // Abre o modal de cadastro
    fireEvent.click(screen.getByRole('button', { name: /novo colaborador/i }));

    // Verifica que o Select customizado unificado está presente
    const globalRoleCombobox = screen.getByRole('combobox', { name: /papel global/i });
    expect(globalRoleCombobox).toBeInTheDocument();

    // Abre o Select
    fireEvent.click(globalRoleCombobox);

    // Seleciona a opção "Editor" no listbox customizado
    const editorOption = screen.getByRole('option', { name: /editor/i });
    fireEvent.click(editorOption);

    // Verifica que o combobox agora reflete "Editor"
    expect(globalRoleCombobox).toHaveTextContent(/editor/i);

    // Localiza e clica no checkbox customizado de Tecnologia da Informação
    const tiCheckbox = screen.getByRole('checkbox', { name: /vincular ao departamento tecnologia da informação/i });
    expect(tiCheckbox).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(tiCheckbox);
    expect(tiCheckbox).toHaveAttribute('aria-checked', 'true');
  });
});
