// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Segmented } from './segmented';

afterEach(cleanup);

const options = [
  { value: 'a', label: 'Uno' },
  { value: 'b', label: 'Dos' },
];

describe('Segmented', () => {
  it('marca la opción elegida y pone el indicador en ella', () => {
    const onChange = vi.fn();
    render(<Segmented label="Número" options={options} value="b" onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Dos' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Uno' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('segmented-indicator').style.transform).toBe('translateX(100%)');
    fireEvent.click(screen.getByRole('button', { name: 'Uno' }));
    expect(onChange).toHaveBeenCalledWith('a');
  });

  it('sin ninguna elegida no hay indicador', () => {
    render(<Segmented label="Número" options={options} value="z" onChange={() => {}} />);
    expect(screen.queryByTestId('segmented-indicator')).toBeNull();
  });
});
