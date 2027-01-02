import { test, expect, type Page } from '@playwright/test';

const USER = { email: 'test@example.com', password: 'secreto' };

async function login(page: Page) {
  await page.goto('/es/login');
  await page.getByLabel('Correo electrónico...').fill(USER.email);
  await page.getByLabel(/contraseña/i).fill(USER.password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(page).toHaveURL(/\/es(\?perfil=[^&]+)?$/);
}

/** Añade una medida desde «Añadir medida» (bloque lateral en pantallas anchas), buscándola si la lista es larga. */
async function addMeasure(page: Page, name: string) {
  await expect(page.getByRole('region', { name: 'Añadir medida' })).toBeVisible();
  const search = page.getByRole('searchbox', { name: 'Buscar una medida…' });
  if (await search.count()) await search.fill(name);
  await page.getByRole('checkbox', { name, exact: true }).check({ force: true });
  if (await search.count()) await search.fill('');
}

/** Abre la pantalla «Nuevo registro» con el botón de la cabecera de «Registros», yendo antes si hace falta. */
async function openNew(page: Page) {
  const button = page.getByRole('button', { name: 'Nuevo registro' }).filter({ visible: true });
  if ((await button.count()) === 0) await page.getByRole('button', { name: 'Registros' }).filter({ visible: true }).first().click();
  await button.first().click();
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
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  // El anunciador de rutas de Next también es un "alert" (vacío).
  await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toBeVisible();
  await expect(page).toHaveURL(/\/es\/login$/);
});

test('iniciar sesión, añadir un registro y verlo en la tabla con su estado', async ({ page }) => {
  await login(page);

  // "Atrás" ya no vuelve al login, y /login con sesión redirige a la principal.
  await page.goto('/es/login');
  await expect(page).toHaveURL(/\/es(\?perfil=[^&]+)?$/);

  // Abre el formulario y guarda un registro con el pulso en alerta (> 120).
  await openNew(page);
  await page.getByPlaceholder('120/80').fill('121/79');
  await page.getByPlaceholder('80', { exact: true }).fill('130');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();

  await expect(page.getByText('Registro guardado correctamente')).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: '130' });
  await expect(row).toBeVisible();
  await expect(row.getByText('121')).toBeVisible();
  // Recién añadido: sale resaltado.
  await expect(row).toHaveClass(/item-added/);
  // El pulso está en alerta: lleva el texto de estado para lectores de pantalla.
  await expect(row.getByText('Alerta:')).toBeAttached();
});

test('la pantalla abierta va en la dirección: recargar y «atrás» la respetan', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Pulso', exact: true }).first().click();
  await expect(page).toHaveURL(/seccion=pulso/);
  await expect(page.locator('.recharts-line-curve')).toBeVisible();

  // Recargar se queda en la misma gráfica.
  await page.reload();
  await expect(page).toHaveURL(/seccion=pulso/);
  await expect(page.locator('.recharts-line-curve')).toBeVisible();

  // «Atrás» vuelve a Registros, que no lleva parámetro.
  await page.goBack();
  await expect(page).not.toHaveURL(/seccion=/);
  await expect(page.getByRole('cell', { name: /118.*76/ })).toBeVisible();

  // Un enlace directo a Ajustes abre Ajustes; uno desconocido, Registros.
  await page.goto('/es?seccion=ajustes');
  await expect(page.getByLabel('Pulso · Aviso · Si es mayor que')).toHaveValue('100');
  await page.goto('/es?seccion=nada');
  await expect(page.getByRole('cell', { name: /118.*76/ })).toBeVisible();
});

test('el historial no se llena de entradas repetidas', async ({ page }) => {
  await login(page);
  const pulso = page.getByRole('button', { name: 'Pulso', exact: true }).first();
  await pulso.click();
  await pulso.click();
  await expect(page).toHaveURL(/seccion=pulso/);
  // Pulsar la misma pantalla no añadió nada: un «atrás» vuelve a Registros.
  await page.goBack();
  await expect(page).not.toHaveURL(/seccion=/);

  // Abrir y cerrar Ajustes con su botón deja el historial como estaba.
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await expect(page).toHaveURL(/seccion=ajustes/);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await expect(page).not.toHaveURL(/seccion=/);
  await expect(page.getByRole('cell', { name: /118.*76/ })).toBeVisible();

  // Ajustes abierto por un enlace directo: cerrarlo sustituye la entrada, sin salir de la app.
  await page.goto('/es?seccion=ajustes');
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await expect(page).not.toHaveURL(/seccion=/);
  await expect(page.getByRole('cell', { name: /118.*76/ })).toBeVisible();
});

test('la pestaña de Ajustes va en la dirección', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Perfiles' }).click();
  await expect(page).toHaveURL(/seccion=ajustes&pestana=perfiles/);

  // Recargar se queda en la pestaña; cambiar de pestaña no añade entradas al historial.
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Perfiles' })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: 'Apariencia' }).click();
  await page.goBack();
  await expect(page).not.toHaveURL(/seccion=/);

  // Un enlace antiguo (?ajustes=account) pasa a la dirección actual.
  await page.goto('/es?ajustes=account');
  await expect(page).toHaveURL(/seccion=ajustes&pestana=cuenta/);
  await expect(page.getByRole('tab', { name: 'Cuenta' })).toHaveAttribute('aria-selected', 'true');
  // Una pestaña desconocida abre la primera.
  await page.goto('/es?seccion=ajustes&pestana=nada');
  await expect(page.getByLabel('Pulso · Aviso · Si es mayor que')).toHaveValue('100');
});

test('«atrás» cierra primero el menú y las ventanas, sin cambiar de pantalla', async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/es');
  const menu = page.getByRole('dialog', { name: 'Menú Principal' });

  await page.getByRole('button', { name: 'Alternar Menú' }).click();
  await expect(menu).toBeVisible();
  await page.goBack();
  await expect(menu).toBeHidden();
  await expect(page).not.toHaveURL(/seccion=/);

  // Elegir una pantalla desde el menú no deja entradas de más: un «atrás» vuelve a Registros.
  await page.getByRole('button', { name: 'Alternar Menú' }).click();
  await menu.getByRole('button', { name: 'Pulso', exact: true }).click();
  await expect(page).toHaveURL(/seccion=pulso/);
  await expect(menu).toBeHidden();
  await page.goBack();
  await expect(page).not.toHaveURL(/seccion=/);

  // Cerrarlo de otra forma (Escape, tocar fuera) tampoco las deja.
  await page.getByRole('button', { name: 'Alternar Menú' }).click();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  // La entrada del menú se quitó: la actual es de la pantalla, no del menú.
  await expect.poll(() => page.evaluate(() => history.state?.vitalaiLayer ?? null)).toBeNull();
});

test('salir de Ajustes con «atrás» y umbrales sin guardar pregunta antes', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Umbrales' }).click();
  await page.getByRole('button', { name: /^Pulso bpm/ }).click();
  const high = page.getByLabel('Pulso · Aviso · Si es mayor que');
  await high.fill('105');

  await page.goBack();
  const ask = page.getByRole('dialog', { name: '¿Salir sin guardar?' });
  await expect(ask).toBeVisible();
  await expect(page).toHaveURL(/seccion=ajustes/);
  await ask.getByRole('button', { name: 'Seguir' }).click();
  await expect(high).toHaveValue('105');

  await page.goBack();
  await page.getByRole('dialog', { name: '¿Salir sin guardar?' }).getByRole('button', { name: 'Salir' }).click();
  await expect(page).not.toHaveURL(/seccion=/);
  await expect(page.getByRole('cell', { name: /118.*76/ })).toBeVisible();
});

test('sin conexión, recargar en una gráfica abre la app en esa gráfica', async ({ page, context }) => {
  await login(page);
  // El service worker toma el control y guarda la página.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  await page.getByRole('button', { name: 'Pulso', exact: true }).first().click();
  await expect(page).toHaveURL(/seccion=pulso/);
  await expect(page.locator('.recharts-line-curve')).toBeVisible();

  // Esa dirección nunca se pidió al servidor (solo cambió con pushState): no está guardada.
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page).toHaveURL(/seccion=pulso/);
    await expect(page.locator('.recharts-line-curve')).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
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

  // Solo cambian los textos: misma pantalla y pestaña, dirección en /ca (con su pantalla).
  await expect(page).toHaveURL(/\/ca\?seccion=ajustes&pestana=apariencia$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'ca');
  await expect(page.getByRole('tab', { name: 'Aparença' })).toHaveAttribute('aria-selected', 'true');
  // El splash ya se vio al entrar: no vuelve a salir al cambiar de idioma.
  await expect(page.getByTestId('splash')).toBeHidden({ timeout: 300 });
});

test('la pantalla de inicio: sin scroll mientras se ve, y una recarga tardía no se la salta', async ({ page }) => {
  await login(page);
  const splash = page.getByTestId('splash');
  await expect(splash).toHaveCount(0);
  const html = page.locator('html');
  await expect(html).not.toHaveCSS('overflow', 'hidden');

  // Recarga con la animación empezada hace más de lo que dura (como al abrir la app instalada,
  // que redirige al perfil): aún se ve el final, sin scroll, y después se va.
  await page.evaluate(() => sessionStorage.setItem('vitalai-splash', String(Date.now() - 3000)));
  await page.reload();
  await expect(splash).toBeVisible();
  await expect(html).toHaveCSS('overflow', 'hidden');
  await expect(splash).toHaveCount(0);
  await expect(html).not.toHaveCSS('overflow', 'hidden');
  expect(await page.evaluate(() => sessionStorage.getItem('vitalai-splash'))).toBe('done');
});

test('las gráficas se dibujan y responden a los filtros', async ({ page }) => {
  await login(page);
  // Tensión: dos series (sistólica y diastólica) con los datos de la carga inicial.
  await page.getByRole('button', { name: 'Tensión' }).first().click();
  await expect(page.locator('.recharts-line-curve')).toHaveCount(2);
  // Una barra por medición, sin línea entre ellas ni franja.
  await expect(page.locator('.pressure-bar')).not.toHaveCount(0);
  await expect(page.locator('.metric-line')).toHaveCount(0);
  await expect(page.locator('.limit-zone')).toHaveCount(0);

  await page.getByRole('button', { name: 'Pulso' }).first().click();
  await expect(page.locator('.recharts-line-curve')).toBeVisible();
  await expect(page.locator('.recharts-line-dots circle')).not.toHaveCount(0);
  // Pulso: puntos sobre la franja de los límites del perfil, con su leyenda.
  await expect(page.locator('.limit-zone')).toBeVisible();
  await expect(page.getByText('Dentro de tus límites')).toBeVisible();
  // El filtro por fechas pide los datos a la API y la gráfica se vuelve a dibujar.
  await page.getByRole('button', { name: '7 días' }).click();
  await expect(page.locator('.recharts-line-curve')).toBeVisible();
  // Cada gráfica recuerda su periodo: elegirlo en Pulso no cambia el de Tensión.
  await page.reload();
  await page.getByRole('button', { name: 'Tensión', exact: true }).first().click();
  await expect(page.getByRole('button', { name: 'Todo' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Pulso', exact: true }).first().click();
  await expect(page.getByRole('button', { name: '7 días' })).toHaveAttribute('aria-pressed', 'true');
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
  await page.getByRole('button', { name: 'Generar', exact: true }).click();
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

test('plantillas de informe: se crea en Ajustes, se elige en la ventana y se borra', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Informe' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Corazón');
  await page.getByRole('tabpanel', { name: 'Informe' }).getByRole('button', { name: 'Constantes' }).click();
  await page.getByRole('checkbox', { name: 'Pulso' }).check();
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('1 medida · Constantes')).toBeVisible();

  // Con cambios a medias, salir pregunta antes.
  await page.getByRole('button', { name: 'Editar Corazón' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Corazón y peso');
  await page.goBack();
  await page.getByRole('button', { name: 'Seguir' }).click();
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Editar Corazón y peso' })).toBeVisible();

  await page.goto('/es');
  await page.getByTitle('Informe para el médico (PDF)').click();
  await page.getByRole('combobox', { name: 'Plantilla' }).click();
  await page.getByRole('option', { name: 'Corazón y peso' }).click();
  await expect(page.getByRole('checkbox', { name: 'Pulso' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Peso' })).not.toBeChecked();
  await page.getByRole('button', { name: 'Último año' }).click();
  await page.getByRole('button', { name: 'Generar', exact: true }).click();
  // El nombre es el título, pero no va en la dirección.
  await expect(page.getByRole('heading', { level: 1, name: /^Corazón y peso/ })).toBeVisible();
  expect(page.url()).toContain('plantilla=');
  expect(decodeURIComponent(page.url())).not.toContain('Corazón');
  await expect(page.getByRole('cell', { name: 'Pulso (bpm)' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Peso (kg)' })).toHaveCount(0);
  // Por grupos, con el valor anterior y el aviso de que no es un diagnóstico.
  for (const name of ['Anterior', 'Cambio', 'Rango']) await expect(page.getByRole('columnheader', { name })).toBeVisible();
  await expect(page.getByRole('rowheader', { name: 'Constantes' })).toBeVisible();
  await expect(page.getByText(/No es un diagnóstico/)).toBeVisible();

  await page.goto('/es?seccion=ajustes&pestana=informe');
  await page.getByRole('button', { name: 'Borrar Corazón y peso' }).click();
  await page.getByRole('button', { name: 'Borrar', exact: true }).click();
  await expect(page.getByText('Aún no hay ninguna plantilla.')).toBeVisible();
});

test('en un móvil pequeño, la ventana del informe cabe y sus botones quedan al final, a la derecha', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await login(page);
  await page.getByTitle('Informe para el médico (PDF)').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const box = (await dialog.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height).toBeLessThanOrEqual(640);
  // Los botones van después del contenido: se llega a ellos desplazando.
  const generate = dialog.getByRole('button', { name: 'Generar', exact: true });
  const cancel = dialog.getByRole('button', { name: 'Cancelar' });
  await generate.scrollIntoViewIfNeeded();
  await expect(generate).toBeInViewport();
  await expect(cancel).toBeInViewport();
  const last = (await dialog.getByRole('radio', { name: 'Últimos' }).boundingBox())!;
  const g = (await generate.boundingBox())!;
  const c = (await cancel.boundingBox())!;
  expect(g.y).toBeGreaterThan(last.y);
  // Uno al lado del otro y a la derecha.
  expect(Math.abs(g.y - c.y)).toBeLessThan(2);
  expect(c.x).toBeLessThan(g.x);
  expect(box.x + box.width - (g.x + g.width)).toBeLessThan(32);
});

test('la administradora crea una cuenta y ve su contraseña temporal una sola vez', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Cuenta' }).click();

  await expect(page.getByText('Hace más de 3 días. Enciende el ordenador que las hace.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Cambiar contraseña' })).toHaveAttribute('href', '/es/cambiar-contrasena');
  // «Volver» de la página de contraseña vuelve a Ajustes → Cuenta, no a Registros.
  await page.getByRole('link', { name: 'Cambiar contraseña' }).click();
  await page.getByRole('button', { name: 'Volver' }).click();
  await expect(page.getByRole('heading', { name: 'Cuentas' })).toBeVisible();
  await expect(page).toHaveURL(/seccion=ajustes&pestana=cuenta/);

  await page.getByLabel('Correo', { exact: true }).fill('Abuela@Example.com');
  await page.getByLabel('Nombre (opcional)').fill('Abuela');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();

  const notice = page.getByRole('status').filter({ hasText: 'abuela@example.com' });
  await expect(notice.getByText('abcd-efgh-jkmn')).toBeVisible();
  await expect(page.getByText('Pendiente de cambiar la contraseña')).toBeVisible();
  await notice.getByRole('button', { name: 'Hecho' }).click();

  // Módulos de la cuenta nueva: se despliegan y se desactiva uno.
  await page.getByRole('button', { name: 'Módulos' }).click();
  const exportsSwitch = page.getByRole('switch', { name: 'Descargas' });
  await expect(exportsSwitch).toHaveAttribute('aria-checked', 'true');
  await exportsSwitch.click();
  await expect(exportsSwitch).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByText('abcd-efgh-jkmn')).toHaveCount(0);
  await page.getByRole('button', { name: 'Hecho' }).click();

  // Restablecer la contraseña pide confirmación (solo hay una llave: la propia fila no la tiene).
  await page.getByRole('button', { name: 'Nueva contraseña' }).click();
  const reset = page.getByRole('dialog', { name: '¿Restablecer la contraseña de abuela@example.com?' });
  await expect(reset).toBeVisible();
  await reset.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByText('abcd-efgh-jkmn')).toHaveCount(0);
  await page.getByRole('button', { name: 'Nueva contraseña' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Restablecer' }).click();
  await expect(page.getByText('abcd-efgh-jkmn')).toBeVisible();
  await page.getByRole('button', { name: 'Hecho' }).click();

  // Desactivar avisa de los perfiles de los que es la única propietaria.
  await page.getByRole('button', { name: 'Desactivar', exact: true }).click();
  const disable = page.getByRole('dialog', { name: '¿Desactivar la cuenta de abuela@example.com?' });
  await expect(disable.getByText('única propietaria de 2 perfiles')).toBeVisible();
  await disable.getByRole('button', { name: 'Cancelar' }).click();

  // Hacer administrador pide confirmación: cancelar no cambia nada, confirmar sí.
  await page.getByRole('button', { name: 'Hacer administrador' }).click();
  const confirm = page.getByRole('dialog', { name: '¿Hacer administrador a abuela@example.com?' });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('button', { name: 'Hacer administrador' })).toBeVisible();
  await page.getByRole('button', { name: 'Hacer administrador' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Nombrar' }).click();
  await expect(page.getByRole('button', { name: 'Quitar administrador' })).toHaveCount(1);
});

test('perfiles: crear un perfil y darle acceso a otra cuenta', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();

  // La cuenta tiene que existir: la crea la administradora.
  await page.getByRole('tab', { name: 'Cuenta' }).click();
  await page.getByLabel('Correo', { exact: true }).fill('tia@example.com');
  await page.getByRole('button', { name: 'Crear cuenta' }).click();
  await page.getByRole('button', { name: 'Hecho' }).click();

  await page.getByRole('tab', { name: 'Perfiles' }).click();
  await page.getByLabel('Nuevo perfil').fill('Abuela');
  await page.getByRole('button', { name: 'Crear perfil' }).click();
  const row = page.getByRole('listitem').filter({ hasText: 'Abuela' });
  await expect(row.getByText('Propietario')).toBeVisible();

  await row.getByRole('button', { name: 'Personas con acceso' }).click();
  const dialog = page.getByRole('dialog', { name: 'Personas con acceso a Abuela' });
  await dialog.getByLabel('Dar acceso a alguien').fill('nadie@example.com');
  await dialog.getByRole('button', { name: 'Dar acceso' }).click();
  await expect(page.getByText('No hay ninguna cuenta con ese correo')).toBeVisible();

  await dialog.getByLabel('Dar acceso a alguien').fill('tia@example.com');
  await dialog.getByRole('button', { name: 'Dar acceso' }).click();
  const permission = dialog.getByLabel('Permiso de tia@example.com');
  await expect(permission).toHaveValue('viewer');
  await permission.selectOption('editor');
  await expect(permission).toHaveValue('editor');
  await page.keyboard.press('Escape');

  // Borrar un perfil: hay que escribir su nombre.
  await page.getByLabel('Nuevo perfil').fill('Temporal');
  await page.getByRole('button', { name: 'Crear perfil' }).click();
  const temp = page.getByRole('listitem').filter({ hasText: 'Temporal' });
  await temp.getByRole('button', { name: 'Borrar el perfil' }).click();
  const drop = page.getByRole('dialog', { name: '¿Borrar el perfil Temporal?' });
  await expect(drop.getByText('3 mediciones y 1 evento')).toBeVisible();
  const confirmDrop = drop.getByRole('button', { name: 'Borrar', exact: true });
  await expect(confirmDrop).toBeDisabled();
  await drop.getByLabel('Escribe «Temporal» para confirmar').fill('Temporal');
  await confirmDrop.click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Temporal' })).toHaveCount(0);
});

test('medidas: lo que el perfil no lleva desaparece de la pantalla', async ({ page }) => {
  await login(page);
  // Sin ningún registro de una medida, no tiene pantalla en el menú: se pone uno de CA-125.
  await expect(page.getByRole('button', { name: 'CA125' })).toHaveCount(0);
  const ca125Id = await page.evaluate(async () => {
    const response = await fetch('/api/backend/profiles/p1/metrics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ createdAt: new Date().toISOString(), ca125: 20 }),
    });
    return ((await response.json()) as { id: string }).id;
  });
  await page.reload();
  await expect(page.getByRole('button', { name: 'CA125' }).first()).toBeAttached();
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Perfiles' }).click();
  const row = page.getByRole('listitem').filter({ hasText: 'Principal' });
  await row.getByRole('button', { name: 'Medidas' }).click();
  const dialog = page.getByRole('dialog', { name: 'Medidas de Principal' });
  const ca125 = dialog.getByRole('switch', { name: 'CA-125' });
  await ca125.click();
  await expect(ca125).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Hecho' }).click();

  // Sin la pestaña de su gráfica ni su campo al apuntar.
  await expect(page.getByRole('button', { name: 'CA125' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await expect(page.getByLabel(/^CA-?125/)).toHaveCount(0);

  // Se deja como estaba para las demás pruebas.
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Perfiles' }).click();
  await row.getByRole('button', { name: 'Medidas' }).click();
  // Apagada, ahora está entre las otras, plegadas.
  await expect(dialog.getByRole('switch', { name: 'CA-125' })).toHaveCount(0);
  await dialog.getByRole('button', { name: /^Otras medidas/ }).click();
  await dialog.getByRole('switch', { name: 'CA-125' }).click();
  await expect(dialog.getByRole('switch', { name: 'CA-125' })).toBeChecked();
  await page.evaluate((id) => fetch(`/api/backend/profiles/p1/metrics/${id}`, { method: 'DELETE' }), ca125Id);
});

test('el menú solo lleva las gráficas de las medidas con registros', async ({ page }) => {
  await login(page);
  const menu = page.locator('aside');
  // El registro de prueba tiene tensión, pulso y oxígeno; no tiene peso ni CA-125.
  for (const name of ['Tensión', 'Pulso', 'Oxígeno']) await expect(menu.getByRole('button', { name })).toBeVisible();
  for (const name of ['Peso', 'CA125']) await expect(menu.getByRole('button', { name })).toHaveCount(0);

  // Una dirección a una gráfica sin registros abre Registros y se corrige.
  await page.goto('/es?seccion=peso');
  await expect(page).toHaveTitle(/^Registros/);
  await expect(page).not.toHaveURL(/seccion=/);
});

test('con varios perfiles se elige cuál se ve y el informe lleva su nombre', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Perfiles' }).click();
  await page.getByLabel('Nuevo perfil').fill('Tío');
  await page.getByRole('button', { name: 'Crear perfil' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Tío' })).toBeVisible();

  // Avisos de cada perfil: los nuevos empiezan desactivados.
  await page.getByRole('tab', { name: 'Notificaciones' }).click();
  const alerts = page.getByRole('switch', { name: 'Alertas de Tío' });
  await expect(alerts).not.toBeChecked();
  await alerts.click();
  await expect(alerts).toBeChecked();

  // Selector: al cambiar, la dirección lleva el perfil y se ven sus datos (ninguno).
  await page.goto('/es');
  await expect(page).toHaveURL(/perfil=p1/);
  await page.getByRole('combobox', { name: 'Perfil abierto' }).click();
  await page.getByRole('option', { name: 'Tío' }).click();
  await expect(page).toHaveURL(/perfil=(?!p1(?:&|$))/);
  await expect(page.getByRole('cell', { name: /118.*76/ })).toHaveCount(0);

  // Se recuerda el último abierto.
  await page.goto('/es');
  await expect(page.getByRole('combobox', { name: 'Perfil abierto' })).toHaveText(/Tío/);
  const id = new URL(page.url()).searchParams.get('perfil');
  await page.goto(`/es/informe?perfil=${id}`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Tío');

  // Se deja abierto el principal para las demás pruebas.
  await page.goto('/es?perfil=p1');
  await expect(page.getByRole('cell', { name: /118.*76/ }).first()).toBeVisible();
});

test('el título de la pestaña dice la pantalla y cambiar de perfil la mantiene', async ({ page }) => {
  await login(page);
  await expect(page).toHaveTitle(/^Registros( · .+)? · Vitalai$/);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Perfiles' }).click();
  await page.getByLabel('Nuevo perfil').fill('Sobrino');
  await page.getByRole('button', { name: 'Crear perfil' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Sobrino' })).toBeVisible();

  // Con varios perfiles el título lleva el nombre del abierto.
  await page.goto('/es?perfil=p1&seccion=pulso');
  await expect(page).toHaveTitle('Pulso (bpm) · Principal · Vitalai');

  // Cambiar de perfil mantiene la gráfica.
  await page.getByRole('combobox', { name: 'Perfil abierto' }).click();
  await page.getByRole('option', { name: 'Sobrino' }).click();
  // Un perfil nuevo no tiene registros de pulso: sin su gráfica, se abre Registros.
  await expect(page).toHaveTitle('Registros · Sobrino · Vitalai');
  await expect(page).not.toHaveURL(/seccion=pulso/);

  // Una pantalla que no existe se corrige en la dirección.
  await page.goto('/es?perfil=p1&seccion=nada');
  await expect(page).not.toHaveURL(/seccion=/);
  await expect(page).toHaveTitle('Registros · Principal · Vitalai');

  await page.goto('/es?perfil=p1');
});

test('?nuevo=1 abre «Nuevo registro» y su dirección; guardar vuelve a Registros', async ({ page }) => {
  await login(page);
  // Registros no tiene el formulario.
  await expect(page.getByPlaceholder('120/80')).toHaveCount(0);
  await page.goto('/es?perfil=p1&nuevo=1');
  await expect(page.getByPlaceholder('120/80')).toBeVisible();
  // `nuevo` se cambia por la pantalla: recargar se queda en ella, sin repetir el parámetro.
  await expect(page).toHaveURL(/seccion=nuevo/);
  await expect(page).not.toHaveURL(/nuevo=1/);
  await page.reload();
  await expect(page.getByPlaceholder('120/80')).toBeVisible();

  // Solo salen los campos de lo elegido, y se recuerda para la próxima vez.
  await addMeasure(page, 'Peso');
  await expect(page.getByLabel('kg')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Tensión arterial', exact: true }).uncheck({ force: true });
  await expect(page.getByPlaceholder('120/80')).toHaveCount(0);

  // «Atrás» no vuelve al formulario tras guardar.
  await page.getByLabel('kg').fill('71.5');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Registro guardado correctamente')).toBeVisible();
  await expect(page).not.toHaveURL(/seccion=nuevo/);
});

test('en el móvil, con varios perfiles, se ve cuál está abierto sin abrir el menú', async ({ page }) => {
  await login(page);
  // Un segundo perfil (con uno solo no se muestra el nombre).
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Perfiles' }).click();
  await page.getByLabel('Nuevo perfil').fill('Primo');
  await page.getByRole('button', { name: 'Crear perfil' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Primo' })).toBeVisible();

  // Abrir la app de cero redirige al perfil: la pantalla de inicio no se corta a medias.
  const fresh = await page.context().newPage();
  await fresh.goto('/es');
  await expect(fresh).toHaveURL(/perfil=/);
  await expect(fresh.getByTestId('splash')).toBeVisible();
  await expect(fresh.getByTestId('splash')).toHaveCount(0);
  await fresh.close();

  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/es?perfil=p1');
  const header = page.locator('header');
  await expect(header.getByRole('button', { name: 'Perfil abierto' })).toContainText('Principal');
  // Y en «Nuevo registro».
  await page.getByRole('button', { name: 'Nuevo registro' }).filter({ visible: true }).first().click();
  await expect(page.getByText('· Principal', { exact: true })).toBeVisible();
  await page.goBack();
  // Al tocarlo sube la hoja de perfiles; «atrás» la cierra sin cambiar.
  const sheet = page.getByRole('dialog', { name: 'Elegir perfil' });
  await header.getByRole('button', { name: 'Perfil abierto' }).click();
  await expect(sheet.getByRole('button', { name: /Principal/ })).toHaveAttribute('aria-current', 'true');
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/perfil=p1/);

  // Elegir el otro cierra la hoja y cambia de perfil, sin abrir el menú.
  await header.getByRole('button', { name: 'Perfil abierto' }).click();
  await sheet.getByRole('button', { name: /Primo/ }).click();
  await expect(page).toHaveURL(/perfil=(?!p1(?:&|$))/);
  await expect(header.getByRole('button', { name: 'Perfil abierto' })).toContainText('Primo');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // El menú del móvil es solo para navegar.
  await header.locator('button').first().click();
  await expect(page.getByRole('dialog', { name: 'Menú Principal' })).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('combobox')).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // «Atrás» vuelve al perfil anterior.
  await page.goBack();
  await expect(page).toHaveURL(/perfil=p1/);
  await expect(header.getByRole('button', { name: 'Perfil abierto' })).toContainText('Principal');
});

test('con varios perfiles, la app se abre en el último perfil con una sola carga, también sin conexión', async ({ page, context }) => {
  await login(page);
  await expect(page).toHaveURL(/perfil=/);
  const last = new URL(page.url()).searchParams.get('perfil');
  // El panel recuerda el perfil abierto.
  await expect
    .poll(async () => (await context.cookies()).find((c) => c.name === 'vitalai-profile')?.value)
    .toBe(last);

  // Abrir la app (/es, sin perfil): directo al último perfil, sin cargar la página dos veces.
  // Páginas descargadas (la redirección del servidor no cuenta: no trae página).
  let loads = 0;
  page.on('response', (r) => r.request().isNavigationRequest() && r.status() < 300 && loads++);
  const response = await page.goto('/es');
  await expect(page).toHaveURL(new RegExp(`/es\\?perfil=${last}$`));
  expect(response!.request().redirectedFrom()?.url()).toMatch(/\/es$/);
  await expect(page.getByTestId('splash')).toHaveCount(0);
  expect(loads).toBe(1);

  // Sin conexión, /es abre la última página guardada.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  try {
    await page.goto('/es');
    await expect(page.getByRole('button', { name: 'Ajustes' })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});

test('huella: activarla, entrar con ella y quitarla', async ({ page }) => {
  // Sensor de huella virtual de Chromium.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  // Sin haberla activado en este dispositivo, el login no la ofrece.
  await page.goto('/es/login');
  await expect(page.getByRole('button', { name: 'Entrar', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Entrar con huella' })).toHaveCount(0);

  await login(page);
  await page.goto('/es?seccion=ajustes&pestana=cuenta');
  await page.getByRole('button', { name: 'Activar en este dispositivo' }).click();
  await page.getByLabel('Contraseña', { exact: true }).fill(USER.password);
  await page.getByRole('button', { name: 'Continuar' }).click();
  const devices = page.getByRole('list', { name: 'Dispositivos con huella' });
  await expect(devices.getByText('(este dispositivo)')).toBeVisible();

  // Sin sesión, se entra sin escribir nada.
  await page.context().clearCookies();
  await page.goto('/es/login');
  await page.getByRole('button', { name: 'Entrar con huella' }).click();
  await expect(page.getByRole('cell', { name: /118.*76/ })).toBeVisible();
  // La dirección final (con varios perfiles, `/es` recarga hacia el perfil): así cada
  // reapertura es una sola carga y el sensor no cambia a mitad.
  const home = page.url();

  // Al abrir la app (pestaña nueva: nada desbloqueado) se pide la huella y no se ve nada.
  const reopen = async () => {
    await page.evaluate(() => sessionStorage.removeItem('vital:unlocked'));
    await page.goto(home);
  };
  // La huella se pide sola: con el sensor fallando se ve el bloqueo.
  const sensor = (isUserVerified: boolean) => cdp.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified });
  await sensor(false);
  await reopen();
  const lock = page.getByRole('dialog', { name: 'Vitalai está bloqueada' });
  await expect(lock).toBeVisible();
  await expect(page.getByRole('cell', { name: /118.*76/ })).toBeHidden();
  await sensor(true);
  await lock.getByRole('button', { name: 'Desbloquear con huella' }).click();
  await expect(lock).toHaveCount(0);
  await expect(page.getByRole('cell', { name: /118.*76/ })).toBeVisible();

  // Al abrir de cero: primero la pantalla de inicio entera y después la huella.
  await expect(page.getByTestId('splash')).toHaveCount(0);
  await page.evaluate(() => {
    sessionStorage.removeItem('vital:unlocked');
    sessionStorage.removeItem('vitalai-splash');
  });
  await page.goto(home);
  await expect(page.getByTestId('splash')).toBeVisible();
  await expect(lock).toHaveCount(1); // sigue bloqueada debajo: la huella espera
  await expect(page.getByTestId('splash')).toHaveCount(0);
  await expect(lock).toHaveCount(0);

  // Con el sensor bien, se desbloquea sin tocar nada.
  await reopen();
  await expect(page.getByRole('cell', { name: /118.*76/ })).toBeVisible();
  await expect(lock).toHaveCount(0);

  // La huella es de cada cuenta: si la activada es de otra, no hay bloqueo.
  const marks = await page.evaluate(() => localStorage.getItem('vital:passkey')!);
  await page.evaluate(() => localStorage.setItem('vital:passkey', JSON.stringify({ otra: 'abc' })));
  await reopen();
  await expect(page.getByRole('cell', { name: /118.*76/ })).toBeVisible();
  await expect(lock).toHaveCount(0);
  await page.evaluate((value) => localStorage.setItem('vital:passkey', value), marks);

  // Si el sensor falla, se entra con la contraseña, sin cerrar la sesión de otros dispositivos.
  const logouts = async () => (await (await page.request.get('http://localhost:4010/__logouts')).json()).count;
  const before = await logouts();
  await sensor(false);
  await reopen();
  await lock.getByRole('button', { name: 'Entrar con contraseña' }).click();
  await expect(page).toHaveURL(/\/es\/login$/);
  expect(await logouts()).toBe(before);
  await sensor(true);
  await login(page);

  await page.goto('/es?seccion=ajustes&pestana=cuenta');
  await expect(page.getByRole('switch', { name: 'Pedir la huella al abrir la app' })).toBeChecked();
  await devices.getByRole('button', { name: /Quitar/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Quitar', exact: true }).click();
  await expect(devices).toHaveCount(0);

  // Quitada desde otro dispositivo: al abrir, este cierra su sesión en vez de desbloquearse.
  await page.getByRole('button', { name: 'Activar en este dispositivo' }).click();
  await page.getByLabel('Contraseña', { exact: true }).fill(USER.password);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(devices.getByText('(este dispositivo)')).toBeVisible();
  const [passkey] = await (await page.request.get('http://localhost:4010/auth/passkeys')).json();
  await page.request.delete(`http://localhost:4010/auth/passkeys/${passkey.id}`);
  await reopen();
  await expect(page).toHaveURL(/\/es\/login$/);
  await expect(page.getByRole('button', { name: 'Entrar con huella' })).toHaveCount(0);
  // En el login la marca de «quitada» ya ha cumplido.
  expect(await page.evaluate(() => localStorage.getItem('vital:passkey-revoked'))).toBeNull();

  // Si algo corta el salto al login (otra navegación), la marca se queda y la próxima vez
  // la app sigue bloqueada y vuelve a cerrar la sesión, en vez de abrirse.
  await login(page);
  await page.evaluate(() => localStorage.setItem('vital:passkey-revoked', 'test'));
  await page.goto('/es');
  await expect(page).toHaveURL(/\/es\/login$/);
  await expect(page.getByRole('cell', { name: /118.*76/ })).toHaveCount(0);
});

// Con animaciones: la fila se funde antes de irse y la ventana se cierra con su salida.
test.describe('con animaciones', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('borrar un registro: su fila se funde y desaparece', async ({ page }) => {
    await login(page);
    await openNew(page);
    await page.getByPlaceholder('80', { exact: true }).fill('144');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    const row = page.getByRole('row').filter({ hasText: '144' });
    await expect(row).toBeVisible();

    await row.getByRole('button', { name: /Borrar|Eliminar/ }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Eliminar' }).click();
    await expect(page.locator('tr.item-leaving')).toHaveCount(1);
    await expect(row).toHaveCount(0);
    await expect(dialog).toHaveCount(0);
  });
});

test.describe('idioma', () => {
  test.use({ locale: 'es-ES' });

  test('catalán por defecto, aunque el navegador esté en castellano; se respeta el elegido', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/ca\/login$/);
    await expect(page.getByTestId('splash')).toHaveCount(0);
    await page.getByRole('button', { name: 'ES', exact: true }).click();
    await expect(page).toHaveURL(/\/es\/login$/);
    await page.goto('/');
    await expect(page).toHaveURL(/\/es\/login$/);
  });
});

test('medir el pulso con una banda Bluetooth rellena el formulario y guarda su origen', async ({ page }) => {
  // Banda de pulso de mentira: envía 72 cada medio segundo, con contacto.
  await page.addInitScript(() => {
    const characteristic = Object.assign(new EventTarget(), {
      value: new DataView(new Uint8Array([0x06, 72]).buffer),
      async startNotifications() {
        setInterval(() => characteristic.dispatchEvent(new Event('characteristicvaluechanged')), 500);
      },
    });
    const device = Object.assign(new EventTarget(), {
      name: 'H6M 123',
      gatt: {
        connect: async () => ({ getPrimaryService: async () => ({ getCharacteristic: async () => characteristic }) }),
        disconnect: () => {},
      },
    });
    Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async () => device } });
  });
  await page.clock.install();
  await login(page);
  await openNew(page);
  await page.getByRole('button', { name: 'Medir con Bluetooth' }).click();
  const dialog = page.getByRole('dialog', { name: 'Medir el pulso' });
  await expect(dialog).toBeVisible();
  await page.clock.runFor(32_000);
  await expect(dialog).toBeHidden();
  await expect(page.getByPlaceholder('80', { exact: true })).toHaveValue('72');
  await expect(page.getByText('Bluetooth · H6M 123')).toBeVisible();

  const sent = page.waitForRequest((r) => r.method() === 'POST' && r.url().includes('/metrics'));
  await page.getByRole('button', { name: 'Guardar' }).click();
  expect((await sent).postDataJSON()).toMatchObject({ pulse: 72, source: 'bluetooth', sourceName: 'H6M 123', sources: { pulse: 'H6M 123' } });
  await expect(page.getByText('Bluetooth · H6M 123')).toHaveCount(0);

  // La fila lleva la marca del aparato y el informe lo dice al pie.
  const mark = page.getByRole('row').getByRole('button', { name: 'Bluetooth · H6M 123' }).first();
  await mark.click();
  const about = page.getByRole('dialog', { name: 'Pulso' });
  await expect(about).toContainText('72bpm');
  await expect(about).toContainText('Bluetooth · H6M 123');
  await about.getByRole('button', { name: 'Cerrar' }).click();
  await expect(about).toBeHidden();
  await page.getByTitle('Informe para el médico (PDF)').click();
  await page.getByRole('button', { name: 'Generar', exact: true }).click();
  await expect(page.getByText(/con un dispositivo \(H6M 123\)/)).toBeVisible();
});

test('base en casa: añadirla muestra el token una vez, se le añaden aparatos, se ajusta y se revoca', async ({ page }) => {
  await login(page);
  await page.goto('/es?seccion=ajustes&pestana=base');
  await page.getByRole('button', { name: 'Nueva base' }).click();
  const add = page.getByRole('dialog', { name: 'Nueva base' });
  await add.getByLabel('Nombre de la base').fill('Salón');
  // En el ordenador sale elegida la placa.
  await expect(add.getByRole('button', { name: 'Placa' })).toHaveAttribute('aria-pressed', 'true');
  await add.getByRole('button', { name: 'Crear código' }).click();
  // En la misma ventana, con lo elegido ya fijo. La orden de instalación lleva el código (no el token, que no se ve nunca) y la dirección de la API.
  const orden = add.getByTestId('pairing-command');
  await expect(add.getByLabel('Nombre de la base')).toHaveCount(0);
  await expect(add).toContainText(/Nombre\s*Salón\s*Tipo\s*Placa/);
  await expect(orden).toContainText('instalar.sh | sh -s -- K7MQ-3XPD http');
  await expect(page.getByText('Esperando a que la base se empareje')).toBeVisible();
  await expect(page.getByText('vtl_')).toHaveCount(0);
  await expect(page.getByTestId('pairing-code')).toHaveText('K7MQ-3XPD');
  await expect(add.getByRole('region', { name: 'Raspberry' }).getByRole('button', { name: 'Copiar orden de la Raspberry' })).toBeVisible();
  // Una ESP32 se prepara desde aquí, por el cable: sin órdenes que copiar.
  await expect(add.getByRole('region', { name: 'ESP32' }).getByRole('button', { name: 'Instalar' })).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Copiar código' })).toBeVisible();
  // Al emparejarse la base, la ventana se cierra sola y sale en la lista.
  await expect(page.getByRole('list', { name: 'Mis bases' })).toContainText('Salón', { timeout: 15_000 });
  await expect(page.getByTestId('pairing-command')).toHaveCount(0);
  // Otra con el mismo nombre, no: se avisa al escribirlo.
  await page.getByRole('button', { name: 'Nueva base' }).click();
  await add.getByLabel('Nombre de la base').fill('salón');
  await expect(add.getByRole('alert')).toHaveText('Ya hay una base con ese nombre.');
  await expect(add.getByRole('button', { name: 'Crear código' })).toBeDisabled();
  await add.getByRole('button', { name: 'Cancelar' }).click();
  // La app es solo de las bases de móvil.
  await expect(page.getByRole('link', { name: 'Descargar la app' })).toHaveCount(0);

  const aparatos = page.getByRole('list', { name: 'Dispositivos de Salón' });
  await expect(page.getByText('La base no lee nada: añade un dispositivo.')).toBeVisible();
  const addPeripheral = page.getByRole('button', { name: 'Añadir dispositivo' });
  await addPeripheral.click();
  await page.getByRole('dialog').getByRole('button', { name: /BP 7.*Tensiómetro/ }).click();
  await expect(aparatos).toContainText('BP 7');
  // Sin banda no hay nada que vigilar del pulso; el aviso de desconexión, de la base, sí está.
  await expect(page.getByText('Vigilancia del pulso')).toHaveCount(0);
  await expect(page.getByText('Avisar si la base se desconecta')).toBeVisible();
  await addPeripheral.click();
  await page.getByRole('dialog').getByRole('button', { name: /TICKR 1/ }).click();
  await expect(aparatos).toContainText('TICKR 1');
  await expect(page.getByText('Vigilancia del pulso')).toBeVisible();
  // La batería va con la banda, no con la base ni con el tensiómetro.
  await expect(aparatos.getByRole('listitem').filter({ hasText: 'TICKR 1' })).toContainText('batería 36 %');
  await expect(aparatos.getByRole('listitem').filter({ hasText: 'BP 7' })).not.toContainText('batería');
  await expect(page.getByRole('list', { name: 'Mis bases' }).locator('> li > div').first()).not.toContainText('batería');

  await addPeripheral.click();
  await page.getByRole('button', { name: 'Escribir nombre o código' }).click();
  await page.getByLabel('Nombre o código del dispositivo').fill('5581');
  await page.getByRole('dialog').getByRole('button', { name: 'Añadir' }).click();
  await expect(aparatos).toContainText('Tipo por detectar');

  // La lista de aparatos del navegador, imitada: se elige uno.
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'bluetooth', { configurable: true, value: { requestDevice: async () => ({ name: 'Omron M7' }) } });
  });
  await addPeripheral.click();
  await page.getByRole('button', { name: 'Buscar desde aquí' }).click();
  await expect(aparatos).toContainText('Omron M7');

  await page.getByRole('button', { name: 'Quitar Omron M7' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Quitar' }).click();
  await expect(aparatos).not.toContainText('Omron M7');

  // El programa de la base: qué versión lleva, y actualizarla o reiniciarla se pide desde aquí.
  const fila = page.getByRole('list', { name: 'Mis bases' }).getByRole('listitem').first();
  await expect(fila).toContainText('Raspberry · Versión abc1234 · Hay una versión nueva (def5678)');
  await page.getByRole('button', { name: 'Actualizar Salón' }).click();
  const programa = page.getByRole('dialog', { name: 'Actualizar Salón' });
  // Actualizar sola: apagado de entrada, y se enciende desde aquí.
  await expect(programa.getByRole('switch', { name: 'Actualizar sola' })).not.toBeChecked();
  await programa.getByRole('switch', { name: 'Actualizar sola' }).click();
  await expect(programa.getByRole('switch', { name: 'Actualizar sola' })).toBeChecked();
  await programa.getByRole('button', { name: 'Actualizar', exact: true }).click();
  await expect(fila).toContainText('Actualización pedida: la base la hará en unos minutos.');
  // Con una orden pendiente no se pide otra.
  await page.getByRole('button', { name: 'Actualizar Salón' }).click();
  await expect(programa.getByRole('button', { name: 'Actualizar' })).toBeDisabled();
  await programa.getByRole('button', { name: 'Cancelar' }).click();
  // Reiniciar tampoco con una orden pendiente.
  await page.getByRole('button', { name: 'Reiniciar Salón' }).click();
  await expect(page.getByRole('dialog', { name: 'Reiniciar Salón' }).getByRole('button', { name: 'Reiniciar', exact: true })).toBeDisabled();
  await page.getByRole('dialog', { name: 'Reiniciar Salón' }).getByRole('button', { name: 'Cancelar' }).click();

  // El engranaje enseña la contraseña de la red de la base y le pide que abra su red, en la misma ventana.
  await page.getByRole('button', { name: 'Opciones de Salón' }).click();
  const wifi = page.getByRole('dialog', { name: 'Opciones de Salón' });
  await expect(wifi.getByTestId('options-code')).toHaveText('psfauebtzqcx');
  await expect(wifi.getByRole('link', { name: 'http://10.42.0.1' })).toHaveAttribute('href', 'http://10.42.0.1');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await wifi.getByRole('button', { name: 'Copiar contraseña' }).click();
  await expect(wifi.getByRole('status').filter({ hasText: 'Copiado' })).toHaveCount(1);
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('psfauebtzqcx');
  // Se puede volver a pedir cuando haga falta: la base la cierra al usarla.
  await wifi.getByRole('button', { name: 'Abrir de nuevo' }).click();
  await expect(page.getByText('Pedido. La red puede tardar hasta 2 minutos.')).toBeVisible();
  await wifi.getByRole('button', { name: 'Cerrar' }).last().click();
  // Mientras está abierta, la base lo dice y se puede volver a ver sin pedirla otra vez.
  let repeated = 0;
  page.on('request', (request) => { if (request.method() === 'POST' && request.url().endsWith('/wifi')) repeated++; });
  await page.getByRole('region', { name: 'Opciones abiertas' }).getByRole('button', { name: 'Ver la contraseña' }).click();
  await expect(wifi.getByTestId('options-code')).toHaveText('psfauebtzqcx');
  await wifi.getByRole('button', { name: 'Cerrar' }).last().click();
  await expect(wifi).toHaveCount(0);
  expect(repeated).toBe(0);

  await page.getByRole('button', { name: 'Más: Avisar tras estar fuera de rango' }).click();
  await expect(page.getByRole('group', { name: 'Avisar tras estar fuera de rango' })).toContainText('6 min');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Opciones guardadas')).toBeVisible();
  const pause = page.getByRole('switch', { name: 'Pausar avisos: BP 7' });
  await pause.click();
  await expect(pause).toBeChecked();
  await pause.click();
  await expect(pause).not.toBeChecked();
  // Al volver a enlazarla ya se sabe qué es: el código sale sin preguntar nada y solo con sus pasos.
  await page.getByRole('button', { name: 'Volver a enlazar Salón' }).click();
  const enlazar = page.getByRole('dialog', { name: 'Volver a enlazar Salón' });
  await expect(enlazar.getByRole('region', { name: 'Raspberry' })).toBeVisible();
  await expect(enlazar.getByRole('button', { name: 'Placa' })).toHaveCount(0);
  await expect(enlazar.getByRole('button', { name: 'Crear código' })).toHaveCount(0);
  await expect(enlazar.getByRole('region', { name: 'ESP32' })).toHaveCount(0);
  await enlazar.getByRole('button', { name: 'Cerrar' }).last().click();
  await expect(enlazar).toHaveCount(0);

  await page.getByRole('button', { name: 'Revocar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Revocar' }).click();
  await expect(page.getByText('Todavía no hay ninguna base.')).toBeVisible();
});

/** Una ESP32 de mentira en el USB. `null`: aún no lleva el programa. La wifi solo va con la clave «buena». */
const conPlaca = (page: Page, placa: { online: boolean } | null) =>
  page.addInitScript((status) => {
    let out: ReadableStreamDefaultController<Uint8Array>;
    const answer = (line: string) => {
      if (!status) return;
      if (line === '@estado') return { version: '0.1.2', known: status.online, ...status };
      if (line.startsWith('@wifi ')) return { joined: JSON.parse(line.slice(6)).password === 'buena' };
      if (line.startsWith('@enlazar ')) return { paired: true, password: 'psfauebtzqcx' };
    };
    const port = {
      readable: null as unknown,
      writable: null as unknown,
      open: async () => {
        port.readable = new ReadableStream<Uint8Array>({ start: (controller) => void (out = controller) });
        port.writable = new WritableStream<Uint8Array>({
          write: (chunk) => {
            const text = answer(new TextDecoder().decode(chunk).trim());
            if (text) out.enqueue(new TextEncoder().encode(`[  1.0] Hola\n@${JSON.stringify(text)}\n`));
          },
        });
      },
      close: async () => {},
      setSignals: async () => {},
      getInfo: () => ({}),
    };
    Object.defineProperty(navigator, 'serial', { configurable: true, value: { requestPort: async () => port } });
  }, placa);

test('una ESP32 se prepara por el cable: la wifi, corregirla si no va, y se enlaza sola', async ({ page }) => {
  await conPlaca(page, { online: false });
  await login(page);
  await page.goto('/es?seccion=ajustes&pestana=base');
  await page.getByRole('button', { name: 'Nueva base' }).click();
  await page.getByLabel('Nombre de la base').fill('ESP32 de prueba');
  let enlazada = false;
  // La placa de verdad tarda: que no se enlace sola la del servidor de pruebas mientras se escribe la wifi.
  await page.route('**/api/backend/**/devices', async (route) => {
    if (!enlazada) return route.fulfill({ json: [] });
    return route.continue();
  });
  await page.getByRole('button', { name: 'Crear código' }).click();
  const ventana = page.getByRole('dialog');
  const placa = ventana.getByRole('region', { name: 'ESP32' });
  await placa.getByRole('button', { name: 'Instalar' }).click();
  // Ya lleva el programa: va directa a la wifi, y lo que no es de la ESP32 desaparece.
  await expect(placa.getByText('Programa instalado')).toBeVisible();
  await expect(ventana.getByTestId('pairing-code')).toHaveCount(0);
  await expect(ventana.getByRole('region', { name: 'Raspberry' })).toHaveCount(0);
  await expect(ventana).toContainText(/Nombre\s*ESP32 de prueba\s*Tipo\s*ESP32/);
  await placa.getByLabel('Nombre de la red').fill('Casa');
  await placa.getByLabel('Contraseña').fill('mala');
  await placa.getByLabel('Contraseña').press('Enter');
  await expect(placa.getByRole('alert')).toHaveText('No se ha podido conectar. Revisa el nombre y la contraseña.');
  await placa.getByLabel('Contraseña').fill('buena');
  await placa.getByRole('button', { name: 'Conectar' }).click();
  await expect(placa.getByText('Wifi conectada')).toBeVisible();
  await expect(placa.getByText('Esperando a que la base se empareje…')).toBeVisible();
  enlazada = true;
  // Al terminar, la contraseña de su red, para la etiqueta de la caja: se cierra a mano.
  const etiqueta = ventana.getByRole('region', { name: 'Contraseña de la placa' });
  await expect(etiqueta).toContainText('psfauebtzqcx', { timeout: 15_000 });
  await expect(placa).toContainText('Ya puedes desconectarla');
  await expect(placa.getByText('Enlazada')).toBeVisible();
  await expect(ventana.getByText('Esperando a que la base se empareje…')).toHaveCount(0);
  await ventana.getByRole('button', { name: 'Cerrar' }).last().click();
  await expect(ventana).toHaveCount(0);
  const base = page.getByRole('list', { name: 'Mis bases' }).getByRole('listitem').filter({ hasText: 'ESP32 de prueba' });
  // Dice qué es, sin asegurar que está al día.
  await expect(base.getByText('ESP32 · Versión 0.1.0', { exact: true })).toBeVisible();

  // Volver a enlazarla: un botón y, si ya tiene la wifi, nada más. Si falla el código, se puede repetir.
  await conPlaca(page, { online: true });
  await page.reload();
  await page.route('**/devices/*/pairings', (route) => route.fulfill({ status: 500, json: {} }));
  await page.getByRole('button', { name: 'Volver a enlazar ESP32 de prueba' }).click();
  await expect(ventana.getByRole('button', { name: 'Crear código' })).toBeEnabled();
  await expect(ventana.getByRole('region', { name: 'Raspberry' })).toHaveCount(0);
  await ventana.getByRole('region', { name: 'Con el cable, en este ordenador' }).getByRole('button', { name: 'Enlazar' }).click();
  await expect(ventana.getByRole('alert')).toHaveText('No se ha podido enlazar. Vuelve a intentarlo.');
  await page.unroute('**/devices/*/pairings');
  await ventana.getByRole('button', { name: 'Volver a intentarlo' }).click();
  await expect(ventana).toHaveCount(0, { timeout: 15_000 });

  // Sin cable: el código, y cómo escribirlo en la página que abre la placa.
  await page.evaluate(() => Object.defineProperty(navigator, 'serial', { configurable: true, value: undefined }));
  await page.getByRole('button', { name: 'Volver a enlazar ESP32 de prueba' }).click();
  await expect(ventana.getByTestId('pairing-code')).toHaveText('R8NT-5YWE');
  await expect(ventana.getByRole('region', { name: 'Raspberry' })).toHaveCount(0);
  const conMovil = ventana.getByRole('region', { name: 'Con un móvil, cerca de la placa' });
  await expect(conMovil).toContainText('psfauebtzqcx');
  await expect(conMovil).toContainText('http://10.42.0.1');
  await expect(ventana.getByRole('region', { name: 'Con el cable, en este ordenador' })).toHaveCount(0);
  await ventana.getByRole('button', { name: 'Cerrar' }).last().click();
  await page.getByRole('button', { name: 'Revocar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Revocar' }).click();
  await expect(base).toHaveCount(0);
});

test('una ESP32 sin programa: si no se puede descargar, lo dice; y sin Chrome o Edge, pide un ordenador', async ({ page }) => {
  await conPlaca(page, null);
  await page.route('**/api/esp32', (route) => route.fulfill({ status: 502, json: {} }));
  await login(page);
  await page.goto('/es?seccion=ajustes&pestana=base');
  await page.route('**/api/backend/**/pairings', (route) =>
    route.fulfill({ json: { code: 'K7MQ-3XPD', expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() } }));
  const abrir = async () => {
    await page.getByRole('button', { name: 'Nueva base' }).click();
    await page.getByLabel('Nombre de la base').fill('Pasillo');
    await page.getByRole('button', { name: 'Crear código' }).click();
    return page.getByRole('dialog').getByRole('region', { name: 'ESP32' });
  };
  let placa = await abrir();
  await placa.getByRole('button', { name: 'Instalar' }).click();
  await expect(placa.getByRole('alert')).toContainText('No se ha podido descargar el programa.', { timeout: 15_000 });
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  await page.evaluate(() => Object.defineProperty(navigator, 'serial', { configurable: true, value: undefined }));
  placa = await abrir();
  await expect(placa).toContainText('abre esta página en un ordenador, con Chrome o Edge');
  await expect(placa.getByRole('button')).toHaveCount(0);
  // Si ya lleva el programa, desde un móvil se puede enlazar: con la contraseña de su etiqueta.
  await expect(page.getByRole('region', { name: 'Con un móvil, cerca de la placa' })).toContainText('la contraseña de la etiqueta de la placa');
});

test('volver a enlazar una base que aún no ha dicho qué es sí pregunta el tipo', async ({ page }) => {
  await login(page);
  await page.goto('/es?seccion=ajustes&pestana=base');
  await page.getByRole('button', { name: 'Nueva base' }).click();
  await page.getByLabel('Nombre de la base').fill('Sin conectar');
  await page.getByRole('button', { name: 'Crear código' }).click();
  await page.getByRole('button', { name: 'Volver a enlazar Sin conectar' }).click({ timeout: 15_000 });
  const enlazar = page.getByRole('dialog', { name: 'Volver a enlazar Sin conectar' });
  // En el ordenador se puede elegir el móvil, pero ahí no hay app que abrir.
  await enlazar.getByRole('button', { name: 'Móvil' }).click();
  await enlazar.getByRole('button', { name: 'Crear código' }).click();
  await expect(enlazar.getByRole('link', { name: 'Descargar la app' })).toHaveAttribute('href', '/movil/vitalai.apk');
  await expect(enlazar.getByRole('button', { name: 'Abrir la app' })).toHaveCount(0);
  await enlazar.getByRole('button', { name: 'Cerrar' }).last().click();
  await expect(enlazar).toHaveCount(0);
  await page.getByRole('button', { name: 'Revocar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Revocar' }).click();
  await expect(page.getByText('Todavía no hay ninguna base.')).toBeVisible();
});

test('las mediciones antiguas de la base se cargan al pedirlas', async ({ page }) => {
  await login(page);
  const id = await page.evaluate(async () => {
    const response = await fetch('/api/backend/profiles/p1/metrics', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ createdAt: '2020-01-01T10:00:00.000Z', pulse: 57, source: 'device', sourceName: 'Banda' }),
    });
    return ((await response.json()) as { id: string }).id;
  });
  await page.reload();
  await expect(page.getByText('Falta 1 medición de la base de hace más de 90 días.')).toBeVisible();
  const old = page.getByRole('row').filter({ hasText: '57' }).filter({ hasText: '2020' });
  await expect(old).toHaveCount(0);

  await page.getByRole('button', { name: 'Cargar todo' }).click();
  await expect(page.getByText(/Falta 1 medición/)).toHaveCount(0);
  await expect(old).toHaveCount(1);

  await page.evaluate((metricId) => fetch(`/api/backend/profiles/p1/metrics/${metricId}`, { method: 'DELETE' }), id);
});

test('listas propias: se añade un tipo de evento, se renombra y se archiva', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await expect(page.getByRole('tab', { name: 'Tipos y medidas' })).toHaveAttribute('aria-selected', 'true');

  await page.getByLabel('Nuevo tipo de evento').fill('Mareo');
  await page.getByRole('button', { name: 'Añadir' }).first().click();
  const name = page.getByLabel('Nombre de Mareo');
  await expect(name).toHaveValue('Mareo');

  await name.fill('Mareo fuerte');
  await name.blur();
  await expect(page.getByLabel('Nombre de Mareo fuerte')).toHaveValue('Mareo fuerte');

  await page.getByRole('button', { name: 'Archivar Mareo fuerte' }).click();
  await expect(page.getByRole('button', { name: 'Recuperar Mareo fuerte' })).toBeVisible();
});

test('colores de evento: un tipo de serie cambia en claro y en oscuro, y se restablece', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  const color = (dark: boolean) => page.evaluate(
    (isDark) => {
      document.documentElement.classList.toggle('dark', isDark);
      return getComputedStyle(document.documentElement).getPropertyValue('--event-CHEMOTHERAPY').trim();
    },
    dark,
  );
  expect(await color(false)).toBe('#9324f5');

  await page.getByLabel('Quimioterapia: color en claro').fill('#aa00cc');
  await page.getByLabel('Quimioterapia: color en oscuro').fill('#00ccaa');
  expect(await color(false)).toBe('#aa00cc');
  expect(await color(true)).toBe('#00ccaa');

  // Se guarda en el perfil: al recargar siguen.
  await page.goto('/es?seccion=ajustes');
  await expect(page.getByLabel('Quimioterapia: color en claro')).toHaveValue('#aa00cc');

  await page.getByRole('button', { name: 'Quimioterapia: volver al color original' }).click();
  await expect(page.getByLabel('Quimioterapia: color en claro')).toHaveValue('#9324f5');
  await expect(page.getByRole('button', { name: 'Quimioterapia: volver al color original' })).toHaveCount(0);
  expect(await color(false)).toBe('#9324f5');
  expect(await color(true)).toBe('#a76df8');
});

test('gráficas: se quitan tipos de evento desde «Filtros y opciones» y desaparecen también de la leyenda', async ({ page }) => {
  await login(page);
  // Dos eventos de distinto tipo entre el registro de pulso y ahora.
  await page.evaluate(async () => {
    const day = 86400000;
    for (const [type, ago] of [['CHEMOTHERAPY', 1.5], ['DOCTOR_VISIT', 1]] as const) {
      await fetch('/api/backend/profiles/p1/metrics/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type, date: new Date(Date.now() - ago * day).toISOString() }) });
    }
    await fetch('/api/backend/profiles/p1/metrics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ createdAt: new Date(Date.now() - 0.2 * day).toISOString(), pulse: 80 }) });
  });
  await page.goto('/es?seccion=pulso');
  const legend = (name: string) => page.locator('[data-legend]').filter({ hasText: new RegExp(`^${name}$`) });
  await expect(legend('Quimioterapia')).toBeVisible();
  await expect(legend('Visita Médica')).toBeVisible();

  await page.getByRole('button', { name: 'Filtros y opciones' }).click();
  await page.getByRole('switch', { name: 'Quimioterapia', checked: true }).click();
  await expect(legend('Quimioterapia')).toHaveCount(0);
  await expect(legend('Visita Médica')).toBeVisible();

  // Se recuerda en el dispositivo.
  await page.reload();
  await expect(legend('Visita Médica')).toBeVisible();
  await expect(legend('Quimioterapia')).toHaveCount(0);

  // Se vuelve a poner.
  await page.getByRole('button', { name: 'Filtros y opciones' }).click();
  await page.getByRole('switch', { name: 'Quimioterapia', checked: false }).click();
  await expect(legend('Quimioterapia')).toBeVisible();
});

test('gráficas: en el móvil «Filtros y opciones» abre una hoja y se cierra con «Hecho»', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await page.evaluate(async () => {
    const day = 86400000;
    await fetch('/api/backend/profiles/p1/metrics/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'CHEMOTHERAPY', date: new Date(Date.now() - 1 * day).toISOString() }) });
    await fetch('/api/backend/profiles/p1/metrics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ createdAt: new Date(Date.now() - 0.2 * day).toISOString(), pulse: 81 }) });
  });
  await page.goto('/es?seccion=pulso');
  await page.getByRole('button', { name: 'Filtros y opciones' }).click();
  const sheet = page.getByRole('dialog', { name: 'Filtros y opciones' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText('Momento del día')).toBeVisible();
  await sheet.getByRole('switch', { name: 'Quimioterapia', checked: true }).click();
  await sheet.getByRole('button', { name: 'Hecho' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('[data-legend]').filter({ hasText: /^Quimioterapia$/ })).toHaveCount(0);
  // Se deja como estaba para las demás pruebas.
  await page.evaluate(() => localStorage.removeItem('vitalai-hidden-event-types'));
});

test('medidas nuevas: se activa la glucosa, se apunta y sale en su pantalla', async ({ page }) => {
  await login(page);
  // Vienen desactivadas: ni campo ni pantalla.
  await expect(page.getByRole('spinbutton', { name: /^Glucosa/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Perfiles' }).click();
  await page.getByRole('listitem').filter({ hasText: 'Principal' }).getByRole('button', { name: 'Medidas' }).click();
  const dialog = page.getByRole('dialog', { name: 'Medidas de Principal' });
  await dialog.getByRole('button', { name: /^Otras medidas/ }).click();
  await dialog.getByRole('switch', { name: 'Glucosa' }).click();
  await expect(dialog.getByRole('switch', { name: 'Glucosa' })).toBeChecked();
  await dialog.getByRole('button', { name: 'Hecho' }).click();

  // Se apunta una glucosa fuera de rango (aviso).
  await page.goto('/es');
  await openNew(page);
  await addMeasure(page, 'Glucosa');
  await page.getByRole('spinbutton', { name: /^Glucosa/ }).fill('200');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Registro guardado correctamente')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: '200' })).toBeVisible();

  // Con un registro, la medida tiene su pantalla en el menú.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Glucosa' }).first()).toBeAttached();

  // Se deja como estaba para las demás pruebas.
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Perfiles' }).click();
  await page.getByRole('listitem').filter({ hasText: 'Principal' }).getByRole('button', { name: 'Medidas' }).click();
  await dialog.getByRole('switch', { name: 'Glucosa' }).click();
  await expect(dialog.getByRole('switch', { name: 'Glucosa' })).not.toBeChecked();
});

test('glucosa y temperatura: «Leer con el dispositivo» rellena el campo con el valor del glucómetro', async ({ page }) => {
  // Glucómetro de mentira: una lectura de 100 mg/dL (0,001 kg/L) al activar las notificaciones.
  await page.addInitScript(() => {
    const reading = new Uint8Array([0x02, 1, 0, 0xea, 0x07, 12, 15, 9, 30, 0, 100, 0xb0, 0x11]);
    const measurement = Object.assign(new EventTarget(), {
      value: new DataView(reading.buffer),
      async startNotifications() {},
    });
    const control = Object.assign(new EventTarget(), {
      async startNotifications() {},
      // Al pedir la última lectura, el dispositivo la envía.
      async writeValue() {
        setTimeout(() => measurement.dispatchEvent(new Event('characteristicvaluechanged')), 50);
      },
    });
    const device = Object.assign(new EventTarget(), {
      name: 'Glucómetro 1',
      gatt: {
        connect: async () => ({
          getPrimaryService: async () => ({
            getCharacteristic: async (name: string) => (name === 'glucose_measurement' ? measurement : control),
          }),
        }),
        disconnect: () => {},
      },
    });
    Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async () => device } });
  });
  await login(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Perfiles' }).click();
  await page.getByRole('listitem').filter({ hasText: 'Principal' }).getByRole('button', { name: 'Medidas' }).click();
  const dialog = page.getByRole('dialog', { name: 'Medidas de Principal' });
  await dialog.getByRole('button', { name: /^Otras medidas/ }).click();
  // El interruptor cambia antes de guardarse: se espera a la respuesta.
  const saved = page.waitForResponse((r) => r.url().includes('/settings/measures') && r.request().method() !== 'GET');
  await dialog.getByRole('switch', { name: 'Glucosa' }).click();
  await saved;
  await dialog.getByRole('button', { name: 'Hecho' }).click();

  await openNew(page);
  await addMeasure(page, 'Glucosa');
  await page.getByRole('button', { name: 'Leer con el dispositivo: Glucosa' }).click();
  await expect(page.getByRole('spinbutton', { name: /^Glucosa/ })).toHaveValue('100');

  // Se deja como estaba para las demás pruebas.
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Perfiles' }).click();
  await page.getByRole('listitem').filter({ hasText: 'Principal' }).getByRole('button', { name: 'Medidas' }).click();
  await dialog.getByRole('switch', { name: 'Glucosa' }).click();
  await expect(dialog.getByRole('switch', { name: 'Glucosa' })).not.toBeChecked();
});

test('activar una medida y escribir enseguida un registro: la página no se recarga ni borra lo escrito', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Perfiles' }).click();
  await page.getByRole('listitem').filter({ hasText: 'Principal' }).getByRole('button', { name: 'Medidas' }).click();
  const dialog = page.getByRole('dialog', { name: 'Medidas de Principal' });
  await dialog.getByRole('button', { name: /^Otras medidas/ }).click();

  // Los datos del servidor, lentos, y se apunta si la página se recarga entera.
  await page.route((url) => url.searchParams.has('_rsc'), async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue().catch(() => undefined);
  });
  let reloads = 0;
  page.on('request', (request) => {
    if (request.isNavigationRequest()) reloads += 1;
  });

  await dialog.getByRole('switch', { name: 'Temperatura' }).click();
  await dialog.getByRole('button', { name: 'Hecho' }).click();
  await openNew(page);
  await expect(page.getByRole('region', { name: 'Añadir medida' }).getByRole('checkbox', { name: 'Temperatura' })).toHaveCount(1);
  const notes = page.locator('textarea').first();
  await notes.fill('Nota a medias');
  await page.waitForTimeout(2500);
  await expect(notes).toHaveValue('Nota a medias');
  expect(reloads).toBe(0);

  // Se deja como estaba para las demás pruebas.
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Perfiles' }).click();
  await page.getByRole('listitem').filter({ hasText: 'Principal' }).getByRole('button', { name: 'Medidas' }).click();
  await dialog.getByRole('switch', { name: 'Temperatura' }).click();
  await expect(dialog.getByRole('switch', { name: 'Temperatura' })).not.toBeChecked();
});

test('medidas propias: se crea el colesterol, se apunta en Análisis y sale en el historial', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Tipos y medidas' }).click();
  await page.getByRole('button', { name: 'Nueva medida' }).click();
  await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill('Colesterol');
  await page.getByLabel('Unidad', { exact: true }).fill('mg/dL');
  await page.getByLabel('Mínimo posible').fill('50');
  await page.getByLabel('Máximo posible').fill('500');
  await page.getByRole('button', { name: 'Crear' }).click();
  await expect(page.getByLabel('Nombre de Colesterol')).toHaveValue('Colesterol');

  // Sus avisos se cambian en Umbrales, con los de las demás medidas.
  await page.getByRole('tab', { name: 'Umbrales' }).click();
  // Hay que elegir el tipo de aviso para que salgan sus campos.
  await page.getByRole('button', { name: /^Colesterol.*Sin avisos/ }).click();
  await page.getByRole('combobox', { name: 'Colesterol · Tipo de aviso' }).click();
  await page.getByRole('option', { name: 'Mayor o menor' }).click();
  const limit = page.getByLabel('Colesterol · Aviso · Si es mayor que');
  await limit.fill('200');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Guardar', exact: true })).toBeDisabled();

  // Su campo sale en el bloque de análisis, con los límites que se pusieron.
  await page.goto('/es');
  await openNew(page);
  await addMeasure(page, 'Colesterol');
  await expect(page.getByRole('button', { name: /^Análisis .*valor/ })).toBeVisible();
  const field = page.getByRole('spinbutton', { name: /^Colesterol mg\/dL/ });
  await field.fill('9');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Registro guardado correctamente')).toHaveCount(0);
  await field.fill('237');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Registro guardado correctamente')).toBeVisible();
  // Análisis empieza plegado: se despliega desde encima de la cabecera.
  await page.getByRole('button', { name: 'Análisis', expanded: false }).click();
  await expect(page.getByRole('row').filter({ hasText: '237' })).toBeVisible();

  // Con un registro, tiene su pantalla en el menú, con su gráfica.
  await page.reload();
  await page.getByRole('button', { name: 'Colesterol' }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/seccion=custom/);
  await expect(page.getByText('237').filter({ visible: true }).first()).toBeVisible();
});

test('historial: las columnas se eligen desde la cabecera y se recuerdan', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Vista Lista' }).click();
  const pulse = page.getByRole('columnheader', { name: 'Pulso' });
  await expect(pulse).toBeVisible();

  const button = page.getByRole('button', { name: 'Columnas' });
  await button.click();
  await page.getByRole('group', { name: 'Columnas' }).getByText('Pulso').click();
  await expect(pulse).toHaveCount(0);
  await expect(page.getByTestId('columns-hidden')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(button).toHaveAttribute('aria-expanded', 'false');

  await page.reload();
  await expect(page.getByRole('columnheader', { name: 'Tensión' })).toBeVisible();
  await expect(pulse).toHaveCount(0);
  await button.click();
  await page.getByRole('button', { name: 'Mostrar todas' }).click();
  await expect(pulse).toBeVisible();
});

test('medidas propias: una sugerencia rellena la unidad y los rangos', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Tipos y medidas' }).click();
  await page.getByRole('button', { name: 'Nueva medida' }).click();
  await page.getByRole('combobox', { name: 'Ejemplos' }).click();
  await page.getByRole('option', { name: 'Triglicéridos' }).click();
  await expect(page.getByLabel('Unidad', { exact: true })).toHaveValue('mg/dL');
  await expect(page.getByLabel('Mínimo posible')).toHaveValue('20');
});

test('historial: en el móvil, el nombre del grupo se queda junto a la fecha al desplazar la tabla', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await login(page);
  await page.getByRole('button', { name: 'Vista Lista' }).click();
  const group = page.getByRole('button', { name: 'Constantes', expanded: true });
  await expect(group).toHaveCount(1);
  const name = group.getByText('Constantes');
  const date = page.getByRole('columnheader', { name: 'Fecha' });
  const gap = async () => {
    const [nameBox, dateBox] = [await name.boundingBox(), await date.boundingBox()];
    return Math.round(nameBox!.x - (dateBox!.x + dateBox!.width));
  };
  const table = page.getByRole('region', { name: 'Tabla de registros' });
  await table.evaluate((el) => el.scrollTo({ left: 100 }));
  expect(await table.evaluate((el) => el.scrollLeft)).toBe(100);
  await expect.poll(gap).toBeGreaterThanOrEqual(0);
  expect(await gap()).toBeLessThan(24);

  // Y se puede plegar desde ahí.
  await group.click();
  await expect(page.getByRole('button', { name: 'Constantes', expanded: false })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Pulso' })).toHaveCount(0);
});

test('historial: en el móvil las columnas se eligen en una hoja desde abajo', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await login(page);
  await page.getByRole('button', { name: 'Vista Lista' }).click();
  const pulse = page.getByRole('columnheader', { name: 'Pulso' });
  await page.getByRole('button', { name: 'Columnas' }).click();
  const sheet = page.getByRole('dialog', { name: 'Columnas' });
  await sheet.getByText('Pulso').click();
  await sheet.getByRole('button', { name: 'Hecho' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(pulse).toHaveCount(0);

  // «Atrás» también la cierra, sin salir de Registros.
  await page.getByRole('button', { name: 'Columnas' }).click();
  await sheet.getByRole('button', { name: 'Mostrar todas' }).click();
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(pulse).toBeVisible();
});

test.describe('en un Android', () => {
  test.use({ userAgent: 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36', viewport: { width: 360, height: 780 } });

  test('nueva base: sale elegido el móvil, con la app para abrir; la base móvil no se actualiza ni se reinicia', async ({ page }) => {
    await login(page);
    await page.goto('/es?seccion=ajustes&pestana=base');
    await page.getByRole('button', { name: 'Nueva base' }).click();
    const add = page.getByRole('dialog', { name: 'Nueva base' });
    await add.getByLabel('Nombre de la base').fill('Móvil de casa');
    await expect(add.getByRole('button', { name: 'Móvil', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await add.getByRole('button', { name: 'Crear código' }).click();
    const ventana = page.getByRole('dialog');
    await expect(ventana.getByRole('button', { name: 'Abrir la app' })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Mis bases' })).toContainText('Móvil de casa', { timeout: 15_000 });
    await expect(page.getByText('Móvil · Versión 0.3')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Mis bases' }).getByRole('link', { name: 'Descargar la app' })).toHaveAttribute('href', '/movil/vitalai.apk');
    await expect(page.getByRole('button', { name: 'Reiniciar Móvil de casa' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Actualizar Móvil de casa' })).toHaveCount(0);

    // Con la app reinstalada, se vuelve a enlazar la misma base: sale otro código y sigue habiendo una.
    await page.getByRole('button', { name: 'Volver a enlazar Móvil de casa' }).click();
    const enlazar = page.getByRole('dialog', { name: 'Volver a enlazar Móvil de casa' });
    await expect(enlazar).toContainText('Se conservan el nombre, los dispositivos y el historial.');
    await expect(enlazar.getByTestId('pairing-code')).toHaveText('R8NT-5YWE');
    await expect(enlazar.getByRole('button', { name: 'Móvil', exact: true })).toHaveCount(0);
    await expect(enlazar.getByRole('button', { name: 'Abrir la app' })).toBeVisible();
    // Al canjearlo, la ventana se cierra sola.
    await expect(enlazar).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByText('Móvil · Versión 0.3')).toHaveCount(1);
  });
});
