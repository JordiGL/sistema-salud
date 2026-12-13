// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Collapse } from './collapse';

afterEach(cleanup);

const view = (open: boolean) => (
  <Collapse open={open}>
    <input aria-label="Nota" />
  </Collapse>
);

describe('Collapse', () => {
  it('plegado, lo de dentro queda inerte; desplegado, no', () => {
    const { rerender } = render(view(false));
    const input = screen.getByLabelText('Nota');
    expect(input.closest('[inert]')).not.toBeNull();
    rerender(view(true));
    expect(input.closest('[inert]')).toBeNull();
  });

  it('conserva lo escrito al plegar y desplegar', () => {
    const { rerender } = render(view(true));
    const input = screen.getByLabelText<HTMLInputElement>('Nota');
    input.value = 'mareo';
    rerender(view(false));
    rerender(view(true));
    expect(screen.getByLabelText<HTMLInputElement>('Nota').value).toBe('mareo');
  });
});
