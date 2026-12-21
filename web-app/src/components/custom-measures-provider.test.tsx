// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { ProfileProvider } from '@/components/profiles/profile-context';
import { customMeasuresApi } from '@/lib/api';
import type { CustomMeasure } from '@/lib/custom-measures';
import type { Profile } from '@/types/profile';
import { CustomMeasuresProvider, useCustomMeasures } from './custom-measures-provider';

afterEach(() => vi.restoreAllMocks());

it('las medidas de un análisis salen en el idioma de la pantalla; las que tienen otro nombre, tal cual', async () => {
  const own = (key: string, name: string) => ({ key, name }) as CustomMeasure;
  vi.spyOn(customMeasuresApi, 'list').mockResolvedValue([own('custom:1', 'Hematòcrit'), own('custom:2', 'Neutròfils (%)'), own('custom:3', 'Dolor de genoll')]);
  const Names = () => <p>{useCustomMeasures().custom.map((m) => m.name).join(' · ')}</p>;
  const rosa: Profile = { id: 'p1', name: 'Rosa', role: 'owner', alerts: false, reminders: false };
  renderWithIntl(
    <ProfileProvider profile={rosa} profiles={[rosa]}>
      <CustomMeasuresProvider><Names /></CustomMeasuresProvider>
    </ProfileProvider>,
  );
  expect(await screen.findByText('Hematocrito · Neutrófilos (%) · Dolor de genoll')).toBeTruthy();
});
