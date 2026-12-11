// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { HealthDataForm } from './HealthDataForm';
import { ProfileProvider } from '@/components/profiles/profile-context';
import type { Profile } from '@/types/profile';

const profile = (id: string, name: string): Profile => ({ id, name, role: 'owner', alerts: false, reminders: false });

describe('HealthDataForm', () => {
  it('con varios perfiles dice en cuál se apunta', () => {
    const abuela = profile('a', 'Abuela');
    renderWithIntl(
      <ProfileProvider profile={abuela} profiles={[abuela, profile('b', 'Tío')]}>
        <HealthDataForm onSuccess={() => {}} />
      </ProfileProvider>,
    );
    expect(screen.getByText(/· Abuela/)).toBeTruthy();
  });

  it('con un solo perfil no pone nombre', () => {
    const principal = profile('a', 'Principal');
    renderWithIntl(
      <ProfileProvider profile={principal} profiles={[principal]}>
        <HealthDataForm onSuccess={() => {}} />
      </ProfileProvider>,
    );
    expect(screen.queryByText(/Principal/)).toBeNull();
  });
});
