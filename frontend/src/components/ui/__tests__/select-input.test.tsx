import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Input } from '../input';
import { Select } from '../select';
import { Button } from '../button';
import { Badge } from '../badge';

describe('Primitivos Visuais do Design System DS Conhecimento', () => {
  it('renderiza Input com a classe oficial ds-control (padrão unificado de 42px e borda #E2E8F0)', () => {
    render(
      <Input
        placeholder="Ex: POP-TI-005: Procedimento de Backup e Restauração"
        aria-label="Título Oficial"
      />
    );

    const input = screen.getByLabelText('Título Oficial');
    expect(input).toBeInTheDocument();
    expect(input).toHaveClass('ds-control');
  });

  it('renderiza Select customizado unificado, abre o listbox ao clicar e seleciona opção com badge', () => {
    const handleChange = vi.fn();
    render(
      <Select
        ariaLabel="Papel Global"
        value="leitor"
        onChange={handleChange}
        options={[
          { value: 'leitor', label: 'Leitor', badge: 'Apenas Consulta' },
          { value: 'editor', label: 'Editor', badge: 'Cria e Edita Rascunhos' },
          { value: 'admin', label: 'Administrador Pleno' },
        ]}
      />
    );

    const combobox = screen.getByRole('combobox', { name: 'Papel Global' });
    expect(combobox).toHaveClass('ds-control');
    expect(combobox).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('Leitor')).toBeInTheDocument();
    expect(screen.getByText('Apenas Consulta')).toBeInTheDocument();

    // Abre o popover customizado
    fireEvent.click(combobox);
    expect(combobox).toHaveAttribute('aria-expanded', 'true');

    const listbox = screen.getByRole('listbox');
    expect(listbox).toBeInTheDocument();

    // Seleciona "Editor"
    const editorOption = screen.getByRole('option', { name: /Editor/i });
    fireEvent.click(editorOption);

    expect(handleChange).toHaveBeenCalledWith('editor');
    expect(combobox).toHaveAttribute('aria-expanded', 'false');
  });

  it('renderiza Button e Badge com variantes semânticas oficiais', () => {
    render(
      <div>
        <Button variant="primary">Criar Rascunho</Button>
        <Badge variant="published">Publicado</Badge>
      </div>
    );

    expect(screen.getByRole('button', { name: 'Criar Rascunho' })).toHaveClass('bg-brand');
    expect(screen.getByText('Publicado')).toHaveClass('bg-success-bg');
  });
});
