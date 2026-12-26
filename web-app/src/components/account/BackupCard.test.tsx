// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { adminApi } from '@/lib/api';
import { BackupCard } from './BackupCard';

const backup = vi.spyOn(adminApi, 'backup');

describe('BackupCard', () => {
  it('dice cuándo fue la última copia, sin aviso si es reciente', async () => {
    backup.mockResolvedValue({ lastAt: '2026-12-25T19:00:00Z', late: false });
    renderWithIntl(<BackupCard />);
    expect(await screen.findByText(/Última: 25 dic 2026, 20:00/)).toBeInTheDocument();
    expect(screen.queryByText(/más de 3 días/)).toBeNull();
  });

  it('avisa si han pasado más de 3 días', async () => {
    backup.mockResolvedValue({ lastAt: '2026-12-20T19:00:00Z', late: true });
    renderWithIntl(<BackupCard />);
    expect(await screen.findByText(/más de 3 días/)).toBeInTheDocument();
  });

  it('sin ninguna apuntada lo dice, y si la API falla no sale', async () => {
    backup.mockResolvedValue({ lastAt: null, late: true });
    const { unmount } = renderWithIntl(<BackupCard />);
    expect(await screen.findByText(/ninguna copia/)).toBeInTheDocument();
    unmount();
    backup.mockClear();
    backup.mockRejectedValue(new Error('fallo'));
    renderWithIntl(<BackupCard />);
    await waitFor(() => expect(backup).toHaveBeenCalled());
    expect(screen.queryByText('Copia de seguridad')).toBeNull();
  });
});
