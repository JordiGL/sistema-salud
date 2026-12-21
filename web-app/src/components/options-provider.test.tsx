// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { useOptions } from './options-provider';

function Choices({ keep }: { keep?: string }) {
  const options = useOptions();
  return <p data-testid="out">{options.choices('event', keep).map((o) => o.key).join(',')}|{options.label('event', 'OTHER')}</p>;
}
const keys = (keep?: string) => {
  const { unmount } = renderWithIntl(<Choices keep={keep} />);
  const text = screen.getByTestId('out').textContent!;
  unmount();
  return text.split('|')[0].split(',');
};

describe('tipos de evento que se ofrecen', () => {
  it('«Otro» ya no se elige', () => {
    expect(keys()).not.toContain('OTHER');
    expect(keys()).toContain('CHEMOTHERAPY');
  });

  it('pero sigue saliendo si el registro ya lo lleva, o en los filtros, con su nombre', () => {
    expect(keys('OTHER')).toContain('OTHER');
    expect(keys('all')).toContain('OTHER');
    renderWithIntl(<Choices />);
    expect(screen.getByTestId('out').textContent).toContain('|Otro');
  });
});
