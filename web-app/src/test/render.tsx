import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import messages from '../../messages/es.json';

/** Renderiza un componente con las traducciones reales en castellano. */
export function renderWithIntl(ui: React.ReactElement) {
  const user = userEvent.setup();
  const result = render(
    <NextIntlClientProvider locale="es" messages={messages} timeZone="Europe/Madrid">
      {ui}
    </NextIntlClientProvider>,
  );
  return { user, ...result };
}

export { messages };
