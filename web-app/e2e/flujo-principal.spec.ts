import { test, expect, type Page } from '@playwright/test';

const USER = { email: 'test@example.com', password: 'secreto' };

async function login(page: Page) {
  await page.goto('/es/login');
  await page.getByLabel('Correo electrónico...').fill(USER.email);
  await page.getByLabel(/contraseña/i).fill(USER.password);
  await page.getByRole('button', { name: /Entrar/ }).click();
  await expect(page).toHaveURL(/\/es(\?perfil=[^&]+)?$/);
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
  await expect(page).toHaveURL(/\/es(\?perfil=[^&]+)?$/);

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
  await expect(page).toHaveURL(/\/ca\?seccion=ajustes$/);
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

test('la administradora crea una cuenta y ve su contraseña temporal una sola vez', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Cuenta' }).click();

  await expect(page.getByRole('link', { name: 'Cambiar contraseña' })).toHaveAttribute('href', '/es/cambiar-contrasena');
  // «Volver» de la página de contraseña vuelve a Ajustes → Cuenta, no a Registros.
  await page.getByRole('link', { name: 'Cambiar contraseña' }).click();
  await page.getByRole('button', { name: 'Volver' }).click();
  await expect(page.getByRole('heading', { name: 'Cuentas' })).toBeVisible();
  await expect(page).not.toHaveURL(/ajustes=/);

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
  await page.getByRole('dialog').getByRole('button', { name: 'Restablecer contraseña' }).click();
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
  await page.getByRole('dialog').getByRole('button', { name: 'Hacer administrador' }).click();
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
  const confirmDrop = drop.getByRole('button', { name: 'Borrar el perfil' });
  await expect(confirmDrop).toBeDisabled();
  await drop.getByLabel('Escribe «Temporal» para confirmar').fill('Temporal');
  await confirmDrop.click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Temporal' })).toHaveCount(0);
});

test('medidas: lo que el perfil no lleva desaparece de la pantalla', async ({ page }) => {
  await login(page);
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
  await dialog.getByRole('switch', { name: 'CA-125' }).click();
  await expect(dialog.getByRole('switch', { name: 'CA-125' })).toBeChecked();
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
  await expect(page).toHaveURL(/perfil=(?!p1)/);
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

test('en el móvil, con varios perfiles, se ve cuál está abierto sin abrir el menú', async ({ page }) => {
  await login(page);
  // Un segundo perfil (con uno solo no se muestra el nombre).
  await page.getByRole('button', { name: 'Ajustes' }).click();
  await page.getByRole('tab', { name: 'Perfiles' }).click();
  await page.getByLabel('Nuevo perfil').fill('Primo');
  await page.getByRole('button', { name: 'Crear perfil' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Primo' })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/es?perfil=p1');
  const header = page.locator('header');
  await expect(header.getByRole('button', { name: 'Perfil abierto' })).toContainText('Principal');
  // Y en el formulario de nuevo registro.
  await expect(page.getByText('· Principal')).toBeVisible();
  // Al tocarlo se abre el menú con el selector.
  await header.getByRole('button', { name: 'Perfil abierto' }).click();
  await expect(page.getByRole('dialog').getByRole('combobox', { name: 'Perfil abierto' })).toBeVisible();
});
