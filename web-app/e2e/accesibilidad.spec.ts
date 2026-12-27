import { test, expect, type Page } from '@playwright/test';
import { labPdf } from './analisis-pdf';

const USER = { email: 'test@example.com', password: 'secreto' };
const AXE = 'node_modules/axe-core/axe.min.js';
const RULES = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

type Violation = { id: string; help: string; nodes: { target: string[] }[] };

async function login(page: Page) {
  await page.goto('/es/login');
  await page.getByLabel('Correo electrónico...').fill(USER.email);
  await page.getByLabel(/contraseña/i).fill(USER.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/es(\?perfil=[^&]+)?$/);
}

/** Pasa axe-core (WCAG 2.1 AA) por la página abierta y devuelve lo que falla. */
async function violations(page: Page): Promise<string[]> {
  await page.waitForTimeout(700);
  if (!(await page.evaluate(() => 'axe' in window))) await page.addScriptTag({ path: AXE });
  const found = await page.evaluate(
    (tags) =>
      // @ts-expect-error axe lo añade la propia librería
      window.axe.run(document, { runOnly: { type: 'tag', values: tags } }).then((r: { violations: Violation[] }) => r.violations),
    RULES,
  );
  return (found as Violation[]).map((v) => `${v.id}: ${v.help} (${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')})`);
}

const SCREENS = [
  ['registros', '/es'],
  ['nuevo registro', '/es?nuevo=1'],
  ['gráfica de tensión', '/es?seccion=tension'],
  ['gráfica de pulso', '/es?seccion=pulso'],
  ['gráfica de oxígeno', '/es?seccion=spo2'],
  ['gráfica de peso', '/es?seccion=peso'],
  ['gráfica de CA-125', '/es?seccion=ca125'],
  ['ajustes: umbrales', '/es?seccion=ajustes&pestana=umbrales'],
  ['ajustes: informe', '/es?seccion=ajustes&pestana=informe'],
  ['ajustes: notificaciones', '/es?seccion=ajustes&pestana=notificaciones'],
  ['ajustes: perfiles', '/es?seccion=ajustes&pestana=perfiles'],
  ['ajustes: bases', '/es?seccion=ajustes&pestana=base'],
  ['ajustes: apariencia', '/es?seccion=ajustes&pestana=apariencia'],
  ['ajustes: cuenta', '/es?seccion=ajustes&pestana=cuenta'],
  ['informe', '/es/informe'],
  ['cambiar contraseña', '/es/cambiar-contrasena'],
] as const;

// Claro en escritorio y oscuro en móvil: los dos extremos (contraste y desplazamiento de lado).
for (const [theme, viewport] of [
  ['light', { width: 1280, height: 900 }],
  ['dark', { width: 390, height: 844 }],
] as const) {
  test(`accesibilidad (WCAG 2.1 AA): todas las pantallas, tema ${theme}, ${viewport.width} px`, async ({ page, context }) => {
    test.setTimeout(240_000);
    await page.setViewportSize(viewport);
    await context.addCookies([{ name: 'theme', value: theme, url: 'http://localhost:3100' }]);
    const failures: string[] = [];

    await page.goto('/es/login');
    for (const message of await violations(page)) failures.push(`login: ${message}`);
    await login(page);
    for (const [name, url] of SCREENS) {
      await page.goto(url);
      for (const message of await violations(page)) failures.push(`${name}: ${message}`);
      // La página de error es accesible: sin esto, una pantalla rota pasaría por buena.
      if (await page.getByRole('heading', { name: 'Algo ha fallado' }).count()) failures.push(`${name}: no se ha podido mostrar`);
    }

    // El formulario de una plantilla, con todos sus grupos abiertos.
    await page.goto('/es?seccion=ajustes&pestana=informe');
    await page.getByRole('button', { name: 'Nueva plantilla' }).click();
    for (const group of ['Composición', 'Análisis']) await page.getByRole('button', { name: new RegExp(`^${group}`) }).click();
    for (const message of await violations(page)) failures.push(`plantilla de informe: ${message}`);

    // El informe con plantilla, que tiene su propia tabla. Se borra al acabar.
    await page.getByLabel('Nombre', { exact: true }).fill('Prueba');
    for (const name of ['Pulso', 'Peso']) await page.getByRole('checkbox', { name }).check();
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await page.goto('/es');
    await page.getByTitle('Informe para el médico (PDF)').click();
    await page.getByRole('combobox', { name: 'Plantilla' }).click();
    await page.getByRole('option', { name: 'Prueba' }).click();
    await expect(page.getByRole('button', { name: 'Quitar la plantilla' })).toBeVisible();
    for (const message of await violations(page)) failures.push(`ventana del informe con plantilla: ${message}`);
    await page.getByRole('button', { name: 'Generar', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: /^Prueba/ })).toBeVisible();
    for (const message of await violations(page)) failures.push(`informe de plantilla: ${message}`);
    await page.goto('/es?seccion=ajustes&pestana=informe');
    await page.getByRole('button', { name: 'Borrar Prueba' }).click();
    await page.getByRole('button', { name: 'Borrar', exact: true }).click();
    await expect(page.getByText('Aún no hay ninguna plantilla.')).toBeVisible();

    // El repaso de un análisis no tiene dirección propia: se llega eligiendo un PDF.
    await page.goto('/es');
    // El campo del archivo ya viene en la página: si se elige antes de que responda, no pasa nada.
    await expect(async () => {
      await page.locator('input[type=file]').setInputFiles(labPdf());
      await expect(page.getByRole('checkbox', { name: 'Hemoglobina' })).toBeVisible({ timeout: 3000 });
    }).toPass();
    await page.getByRole('checkbox', { name: 'Hemoglobina' }).check();
    await page.getByRole('button', { name: 'Cambiar los avisos de Hemoglobina' }).click();
    await page.getByRole('button', { name: /No importado/ }).click();
    await page.getByLabel('Hemoglobina (g/dL)').fill('900');
    for (const message of await violations(page)) failures.push(`repasar un análisis: ${message}`);
    // Nada se sale de la pantalla.
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    expect(failures).toEqual([]);
  });
}

test('la gráfica tiene nombre y se ve cuándo tiene el foco', async ({ page }) => {
  await login(page);
  await page.goto('/es?seccion=pulso');
  const chart = page.getByRole('application', { name: 'Gráfica: Pulso' });
  await expect(chart).toBeVisible();
  // Con el tabulador (no con el ratón) se ve el foco.
  await page.getByRole('main').first().click({ position: { x: 1, y: 1 } }).catch(() => {});
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    if (await chart.evaluate((el) => el === document.activeElement)) break;
  }
  expect(await chart.evaluate((el) => el === document.activeElement)).toBe(true);
  expect(await chart.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
});

test('las zonas que se desplazan de lado se alcanzan con el teclado', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.goto('/es');
  await expect(page.getByRole('region', { name: 'Tabla de registros' })).toHaveAttribute('tabindex', '0');
});

test('los botones de idioma llevan en su nombre lo que se ve', async ({ page }) => {
  await login(page);
  await page.goto('/es?seccion=ajustes&pestana=apariencia');
  await expect(page.getByRole('button', { name: 'ES, Castellano' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'CA, Català' })).toBeVisible();
});
