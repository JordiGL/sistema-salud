// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithIntl } from '@/test/render';
import { ExportButtons } from './ExportButtons';
import { OlderMetricsProvider } from './older-metrics';
import { ThresholdsProvider } from '@/components/thresholds/ThresholdsContext';
import { ModulesProvider, MODULES, type AppModule } from '@/components/modules-provider';
import { DEFAULT_THRESHOLDS } from '@/types/thresholds';

// El diálogo del informe usa el router de Next.
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

const renderWith = (modules: readonly AppModule[]) =>
  renderWithIntl(
    <ModulesProvider modules={modules}>
      <ThresholdsProvider initialThresholds={DEFAULT_THRESHOLDS} metrics={[]}>
        <ExportButtons metrics={[]} events={[]} report />
      </ThresholdsProvider>
    </ModulesProvider>,
  );

describe('ExportButtons según los módulos de la cuenta', () => {
  it('con todos, descargas e informe', () => {
    renderWith(MODULES);
    expect(screen.getByText('CSV')).toBeInTheDocument();
    expect(screen.getByText('Informe')).toBeInTheDocument();
  });

  it('sin descargas, solo el informe', () => {
    renderWith(MODULES.filter((m) => m !== 'exports'));
    expect(screen.queryByText('CSV')).toBeNull();
    expect(screen.queryByText('JSON')).toBeNull();
    expect(screen.getByText('Informe')).toBeInTheDocument();
  });

  it('sin informe, solo las descargas; sin ninguno, nada', () => {
    const { unmount } = renderWith(MODULES.filter((m) => m !== 'report'));
    expect(screen.getByText('CSV')).toBeInTheDocument();
    expect(screen.queryByText('Informe')).toBeNull();
    unmount();
    const { container } = renderWith(['alerts']);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ExportButtons con mediciones de la base sin cargar', () => {
  it('antes de descargar el historial entero, las pide', async () => {
    const loadAll = vi.fn().mockResolvedValue(null);
    renderWithIntl(
      <ModulesProvider modules={MODULES}>
        <ThresholdsProvider initialThresholds={DEFAULT_THRESHOLDS} metrics={[]}>
          <OlderMetricsProvider value={{ count: 3, loading: false, loadAll }}>
            <ExportButtons metrics={[]} events={[]} wholeHistory />
          </OlderMetricsProvider>
        </ThresholdsProvider>
      </ModulesProvider>,
    );
    fireEvent.click(screen.getByText('CSV'));
    await waitFor(() => expect(loadAll).toHaveBeenCalled());
  });
});
