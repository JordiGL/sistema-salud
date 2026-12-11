// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { CardActions } from './card-parts';
import { ProfileProvider } from '@/components/profiles/profile-context';
import type { ProfileRole } from '@/types/profile';

const renderAs = (role: ProfileRole) =>
  renderWithIntl(
    <ProfileProvider profile={{ id: 'p', name: 'P', role, alerts: false, reminders: false }} profiles={[]}>
      <CardActions onEdit={() => {}} onDelete={() => {}} />
    </ProfileProvider>,
  );

describe('CardActions', () => {
  it('quien puede editar ve editar y borrar', () => {
    renderAs('editor');
    expect(screen.getAllByRole('button')).toHaveLength(2);
  });

  it('un lector no ve ningún botón', () => {
    renderAs('viewer');
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});
