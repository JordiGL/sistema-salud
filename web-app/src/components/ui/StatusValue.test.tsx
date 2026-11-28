// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { StatusValue, BloodPressureValue } from './StatusValue';

describe('StatusValue', () => {
  it('normal: solo el valor, sin icono ni texto de estado', () => {
    const { container } = renderWithIntl(<StatusValue value={72} status="normal" />);
    expect(screen.getByText('72')).toBeInTheDocument();
    expect(container.querySelector('svg')).toBeNull();
    expect(screen.queryByText(/Aviso|Alerta/)).toBeNull();
  });

  it('aviso y alerta: icono y texto para lectores de pantalla', () => {
    renderWithIntl(
      <>
        <StatusValue value={105} status="warning" />
        <StatusValue value={130} status="danger" />
      </>,
    );
    expect(screen.getByText('Aviso:')).toHaveClass('sr-only');
    expect(screen.getByText('Alerta:')).toHaveClass('sr-only');
  });
});

describe('BloodPressureValue', () => {
  it('un solo icono, con el peor de los dos estados', () => {
    const { container } = renderWithIntl(
      <BloodPressureValue sys={145} dia={86} sysStatus="danger" diaStatus="warning" />,
    );
    expect(container.querySelectorAll('svg')).toHaveLength(1);
    expect(screen.getByText('Alerta:')).toBeInTheDocument();
    expect(screen.queryByText('Aviso:')).toBeNull();
  });

  it('sin icono si los dos valores son normales', () => {
    const { container } = renderWithIntl(
      <BloodPressureValue sys={118} dia={76} sysStatus="normal" diaStatus="normal" />,
    );
    expect(container.querySelector('svg')).toBeNull();
  });
});
