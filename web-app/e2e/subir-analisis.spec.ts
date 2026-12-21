import { test, expect, type Page } from '@playwright/test';
import { PATIENT, labPdf } from './analisis-pdf';

const USER = { email: 'test@example.com', password: 'secreto' };
const API = 'http://localhost:4010';

async function openPicker(page: Page) {
  await page.goto('/es/login');
  await page.getByLabel('Correo electrónico...').fill(USER.email);
  await page.getByLabel(/contraseña/i).fill(USER.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/es(\?perfil=[^&]+)?$/);
  await page.getByRole('button', { name: 'Nuevo registro' }).filter({ visible: true }).first().click();
  await page.getByRole('button', { name: 'Subir un análisis' }).click();
}
const choose = (page: Page, file: Parameters<ReturnType<Page['locator']>['setInputFiles']>[0]) => page.locator('input[type=file]').setInputFiles(file);

// Los otros tests cambian las medidas del perfil: aquí se parte siempre de las mismas.
test.beforeEach(async ({ request }) => {
  await request.put(`${API}/profiles/p1/settings/measures`, { data: { measures: ['bloodPressure', 'pulse', 'ca125'] } });
});

test('subir un análisis: se repasa, se corrige, se añade una medida y sale en la tabla; el PDF no sale del dispositivo', async ({ page }) => {
  const sent: string[] = [];
  page.on('request', (request) => sent.push(`${request.url()} ${request.postData() ?? ''}`));
  await openPicker(page);
  await choose(page, labPdf());

  await expect(page.getByRole('heading', { name: 'Repasar el análisis' })).toBeVisible();
  await expect(page.getByText(PATIENT)).toBeVisible();
  await expect(page.getByLabel('Fecha de la muestra')).toHaveValue('2026-02-03');
  await expect(page.getByLabel('Hora', { exact: true }).filter({ visible: true })).toHaveValue('07:45');

  // Lo que ya se lleva, marcado; lo nuevo, no.
  await expect(page.getByRole('checkbox', { name: 'CA-125' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Leucocitos' })).not.toBeChecked();
  await expect(page.getByText('Bajo, mín. 12')).toBeVisible();
  await expect(page.getByText('¿Es 231 o 231.000? Compruébalo en el PDF.')).toBeVisible();
  await page.getByRole('button', { name: /No importado/ }).click();
  await expect(page.getByText('«<0.5» no es un número exacto.')).toBeVisible();

  await page.getByLabel('CA-125 (U/mL)').fill('15.5');
  await page.getByRole('checkbox', { name: 'Hemoglobina' }).check();
  await page.getByRole('button', { name: 'Cambiar los avisos de Hemoglobina' }).click();
  await page.getByLabel('Hemoglobina · Si es menor que').fill('11');
  await expect(page.getByText(/Avisará fuera de 11 – 18/)).toBeVisible();
  await page.getByRole('button', { name: 'Guardar 2 resultados' }).click();

  await expect(page.getByText('2 resultados guardados')).toBeVisible();
  await expect(page).toHaveURL(/^(?!.*seccion=)/);
  await page.getByRole('button', { name: 'Análisis', expanded: false }).click();
  const row = page.getByRole('row').filter({ hasText: '15.5' });
  await expect(row).toBeVisible();
  await expect(row).toContainText('11.4');

  // Ni el archivo, ni su nombre, ni el de la persona, ni las líneas del PDF han salido.
  expect(sent.some((request) => request.includes('/lab-results'))).toBe(true);
  for (const secret of ['%PDF', 'analisis-rosa', PATIENT, 'SERUM', 'LEUCOCITS']) {
    expect(sent.filter((request) => request.includes(secret))).toEqual([]);
  }
});

test('subir dos veces el mismo no lo duplica: sale como ya apuntado y sin marcar', async ({ page }) => {
  await openPicker(page);
  await choose(page, labPdf());
  await expect(page.getByText(/Ya apuntado ese día: 15,5/)).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'CA-125' })).not.toBeChecked();
  await expect(page.getByText(/Ese día ya tiene apuntado el evento/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardar', exact: true }).filter({ visible: true })).toBeDisabled();
});

test('salir a medio repasar pregunta antes: con «Cancelar» y con «atrás»', async ({ page }) => {
  await openPicker(page);
  await choose(page, labPdf());
  await page.getByRole('checkbox', { name: 'Leucocitos' }).check();

  await page.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Seguir' }).click();
  await expect(page.getByRole('checkbox', { name: 'Leucocitos' })).toBeChecked();

  await page.goBack();
  const dialog = page.getByRole('dialog', { name: '¿Salir sin guardar?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Seguir' }).click();
  await expect(page.getByRole('checkbox', { name: 'Leucocitos' })).toBeChecked();

  await page.getByRole('button', { name: 'Cancelar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Salir' }).click();
  await expect(page.getByRole('button', { name: 'Elegir PDF' })).toBeVisible();
});

test('un archivo que no se puede leer lo dice y deja elegir otro', async ({ page }) => {
  await openPicker(page);
  await choose(page, { name: 'foto.pdf', mimeType: 'application/pdf', buffer: Buffer.from('esto no es un PDF') });
  await expect(page.getByText(/No se ha podido abrir/)).toBeVisible();
  await choose(page, labPdf());
  await expect(page.getByRole('heading', { name: 'Repasar el análisis' })).toBeVisible();
});
