// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { CardDate } from '@/components/ui/card-parts';
import { ProfileProvider } from './profile-context';
import { AuthorsProvider } from './authors-context';
import { profilesApi } from '@/lib/api';

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api')>()),
  profilesApi: { members: vi.fn() },
}));

const profile = { id: 'p', name: 'Abuela', role: 'owner' as const, alerts: false, reminders: false };
const members = (list: { userId: string; name: string | null; email: string | null }[]) =>
  vi.mocked(profilesApi.members).mockResolvedValue(list.map((m) => ({ ...m, role: 'editor' as const })));

const show = () =>
  renderWithIntl(
    <ProfileProvider profile={profile} profiles={[profile]}>
      <AuthorsProvider>
        <CardDate date={new Date('2026-12-01T10:00:00Z')} color="red" authorId="u2" />
      </AuthorsProvider>
    </ProfileProvider>,
  );

describe('quién apuntó el registro', () => {
  beforeEach(() => vi.clearAllMocks());

  it('con varias personas en el perfil dice quién lo apuntó', async () => {
    members([
      { userId: 'u1', name: 'Ana', email: null },
      { userId: 'u2', name: 'Pedro', email: null },
    ]);
    show();
    expect(await screen.findByText(/Apuntado por Pedro/)).toBeInTheDocument();
  });

  it('con una sola persona no lo dice', async () => {
    members([{ userId: 'u2', name: 'Pedro', email: null }]);
    show();
    await vi.waitFor(() => expect(profilesApi.members).toHaveBeenCalled());
    expect(screen.queryByText(/Apuntado por/)).toBeNull();
  });
});
