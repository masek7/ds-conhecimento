import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DocumentLockDialog } from '@/features/documents/components/document-lock-dialog';
import type { DocumentLockStatus } from '@/features/documents/api/documents-api';

const baseStatus: DocumentLockStatus = {
  document_id: 'doc-1',
  locked: true,
  held_by_me: false,
  locked_by: {
    user_id: 'user-a',
    display_name: 'Mariana Costa',
    email: 'mariana.costa@disantinni.com.br',
  },
  locked_at: '2026-11-13T12:00:00Z',
  expires_at: '2026-11-13T12:05:00Z',
  queue_count: 0,
  in_queue: false,
  queue_position: null,
  can_acquire: false,
  message: 'Este documento está sendo editado no momento por Mariana Costa.',
};

describe('DocumentLockDialog', () => {
  it('displays lock holder info and lets user join the edit queue', () => {
    const onJoinQueue = vi.fn();
    const onReturnToReader = vi.fn();

    render(
      <DocumentLockDialog
        open={true}
        documentTitle="POP-TI-001 Gestão de Senhas"
        lockStatus={baseStatus}
        onJoinQueue={onJoinQueue}
        onLeaveQueue={vi.fn()}
        onAcquireNow={vi.fn()}
        onReturnToReader={onReturnToReader}
      />
    );

    expect(screen.getByText('Documento em edição')).toBeInTheDocument();
    expect(screen.getByText('Mariana Costa')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Entrar na Fila de Espera' }));
    expect(onJoinQueue).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Voltar à Leitura' }));
    expect(onReturnToReader).toHaveBeenCalledTimes(1);
  });

  it('shows queue position and leave button when user is in queue', () => {
    const onLeaveQueue = vi.fn();

    render(
      <DocumentLockDialog
        open={true}
        documentTitle="POP-TI-001 Gestão de Senhas"
        lockStatus={{
          ...baseStatus,
          queue_count: 2,
          in_queue: true,
          queue_position: 2,
        }}
        onJoinQueue={vi.fn()}
        onLeaveQueue={onLeaveQueue}
        onAcquireNow={vi.fn()}
        onReturnToReader={vi.fn()}
      />
    );

    expect(
      screen.getByText('Você está na fila de espera (posição #2)')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Sair da Fila' }));
    expect(onLeaveQueue).toHaveBeenCalledTimes(1);
  });

  it('shows Assumir Edição action when lock is released and user can acquire', () => {
    const onAcquireNow = vi.fn();

    render(
      <DocumentLockDialog
        open={true}
        documentTitle="POP-TI-001 Gestão de Senhas"
        lockStatus={{
          ...baseStatus,
          locked: false,
          locked_by: null,
          can_acquire: true,
        }}
        onJoinQueue={vi.fn()}
        onLeaveQueue={vi.fn()}
        onAcquireNow={onAcquireNow}
        onReturnToReader={vi.fn()}
      />
    );

    expect(
      screen.getByText('Documento disponível para edição')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Assumir Edição' }));
    expect(onAcquireNow).toHaveBeenCalledTimes(1);
  });
});
