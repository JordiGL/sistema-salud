import { test, expect, type Page } from '@playwright/test';

const USER = { email: 'test@example.com', password: 'secreto' };

async function login(page: Page) {
  await page.goto('/es/login');
  await page.getByLabel('Correo electrónico...').fill(USER.email);
  await page.getByLabel(/contraseña/i).fill(USER.password);
  await page.getByRole('button', { name: /Entrar/ }).click();
  await expect(page).toHaveURL(/\/es$/);
}

test('sin sesión no se ven datos: cualquier página lleva al login', async ({ page }) => {
  for (const path of ['/es', '/ca', '/']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/(es|ca)\/login$/);
  }
  await expect(page.getByRole('cell', { name: /118.*76/ })).toHaveCount(0);
});

test('credenciales incorrectas muestran un error', async ({ page }) => {
  await page.goto('/es/login');
  await page.getByLabel('Correo electrónico...').fill(USER.email);
  await page.getByLabel(/contraseña/i).fill('incorrecta');
  await page.getByRole('button', { name: /Entrar/ }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/es\/login$/);
});

test('iniciar sesión, añadir un registro y verlo en la tabla con su estado', async ({ page }) => {
  await login(page);

  // "Atrás" ya no vuelve al login, y /login con sesión redirige a la principal.
  await page.goto('/es/login');
  await expect(page).toHaveURL(/\/es$/);

  // Abre el formulario y guarda un registro con el pulso en alerta (> 120).
  await page.getByTitle('Desplegar para añadir datos').click();
  await page.getByPlaceholder('120/80').fill('121/79');
  await page.getByPlaceholder('80', { exact: true }).fill('130');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();

  await expect(page.getByText('Registro guardado correctamente')).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: '130' });
  await expect(row).toBeVisible();
  await expect(row.getByText('121')).toBeVisible();
  // El pulso está en alerta: lleva el texto de estado para lectores de pantalla.
  await expect(row.getByText('Alerta:')).toBeAttached();
});

test('la pantalla de ajustes se abre y se cierra desde la barra lateral', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await expect(page.getByLabel('Pulso · Aviso · Si es mayor que')).toHaveValue('100');

  // Pulsar otra vez vuelve a la pantalla anterior (el historial).
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await expect(page.getByLabel('Pulso · Aviso · Si es mayor que')).toHaveCount(0);
  await expect(page.getByRole('cell', { name: /118.*76/ })).toBeVisible();
});

test('al cambiar de idioma desde Ajustes se sigue en Ajustes', async ({ page }) => {
  // La primera vez sí se ve el splash.
  await page.goto('/es');
  await expect(page.getByTestId('splash')).toBeVisible();
  await login(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Apariencia' }).click();
  await page.getByRole('button', { name: 'Català' }).click();

  // Solo cambian los textos: misma pantalla y pestaña, dirección en /ca.
  await expect(page).toHaveURL(/\/ca$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ca');
  await expect(page.getByRole('tab', { name: 'Aparença' })).toHaveAttribute('aria-selected', 'true');
  // El splash ya se vio al entrar: no vuelve a salir al cambiar de idioma.
  await expect(page.getByTestId('splash')).toBeHidden({ timeout: 300 });
});

test('las gráficas se dibujan y responden a los filtros', async ({ page }) => {
  await login(page);
  // Tensión: dos líneas (sistólica y diastólica) con los datos de la carga inicial.
  await page.getByRole('button', { name: 'Tensión' }).first().click();
  await expect(page.locator('.recharts-line-curve')).toHaveCount(2);

  await page.getByRole('button', { name: 'Pulso' }).first().click();
  await expect(page.locator('.recharts-line-curve')).toBeVisible();
  await expect(page.locator('.recharts-line-dots circle')).not.toHaveCount(0);
  // El filtro por fechas pide los datos a la API y la gráfica se vuelve a dibujar.
  await page.getByRole('tab', { name: '7 días' }).click();
  await expect(page.locator('.recharts-line-curve')).toBeVisible();
  // Cada gráfica recuerda su periodo: elegirlo en Pulso no cambia el de Tensión.
  await page.reload();
  await page.getByRole('button', { name: 'Tensión', exact: true }).first().click();
  await expect(page.getByRole('tab', { name: 'Todo' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Pulso', exact: true }).first().click();
  await expect(page.getByRole('tab', { name: '7 días' })).toHaveAttribute('aria-selected', 'true');
});

test('las páginas se cargan sin errores de hidratación (fechas en la zona de la app)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await login(page);
  // Carga completa con sesión: el servidor pinta las fechas y el navegador las hidrata.
  await page.reload();
  await expect(page.getByRole('cell', { name: /118.*76/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test('el informe para el médico se genera con sus secciones', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await login(page);
  await page.getByTitle('Informe para el médico (PDF)').click();
  await page.getByRole('button', { name: /Completo/ }).click();
  await page.getByRole('button', { name: 'Último año' }).click();
  await page.getByRole('button', { name: 'Generar informe' }).click();
  await expect(page.getByRole('heading', { name: 'Informe de salud' })).toBeVisible();
  for (const section of ['Resumen', 'Evolución']) {
    await expect(page.getByRole('heading', { name: section })).toBeVisible();
  }
  // Hay un pulso de 130 (test anterior): sale lo fuera de rango. Sin eventos, ese apartado no sale.
  await expect(page.getByRole('heading', { name: 'Mediciones fuera de rango' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Eventos' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Imprimir o guardar PDF' })).toBeVisible();
  await page.getByRole('link', { name: 'Volver' }).click();
  await expect(page.getByTitle('Vista Tarjetas')).toBeVisible();
  expect(errors).toEqual([]);
});
