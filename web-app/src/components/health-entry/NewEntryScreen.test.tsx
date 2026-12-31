// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { NewEntryScreen } from './NewEntryScreen';
import { MeasuresProvider } from '@/components/measures-provider';
import { ProfileProvider } from '@/components/profiles/profile-context';
import type { Profile } from '@/types/profile';

const profile = (id: string, name: string): Profile => ({ id, name, role: 'owner', alerts: false, reminders: false });

describe('NewEntryScreen', () => {
  it('con varios perfiles dice en cuál se apunta', () => {
    const abuela = profile('a', 'Abuela');
    renderWithIntl(
      <ProfileProvider profile={abuela} profiles={[abuela, profile('b', 'Tío')]}>
        <NewEntryScreen onSaved={() => {}} />
      </ProfileProvider>,
    );
    expect(screen.getByText(/· Abuela/)).toBeTruthy();
  });

  it('solo salen los campos de lo elegido', () => {
    localStorage.clear();
    renderWithIntl(
      <MeasuresProvider measures={['bloodPressure', 'pulse', 'glucose']}>
        <NewEntryScreen onSaved={() => {}} />
      </MeasuresProvider>,
    );
    expect(screen.queryByRole('spinbutton', { name: /^Glucosa/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Añadir medida' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Glucosa' }));
    // La lista flotante tapa lo de detrás mientras está abierta (`hidden`).
    expect(screen.getByRole('spinbutton', { name: /^Glucosa/, hidden: true })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Glucosa' }));
    expect(screen.queryByRole('spinbutton', { name: /^Glucosa/ })).toBeNull();
  });
});
