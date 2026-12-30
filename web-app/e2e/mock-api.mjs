// API simulada para los tests E2E: datos en memoria, sin base de datos.
// Imita los endpoints de api-app que usa la web.
import { createServer } from 'node:http';

const PORT = Number(process.env.MOCK_API_PORT || 4010);
export const USER = { email: 'test@example.com', password: 'secreto' };

// JWT sin firma real: la web solo lee la caducidad.
const b64 = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
const TOKEN = `${b64({ alg: 'HS256' })}.${b64({ sub: 'test', exp: Math.floor(Date.now() / 1000) + 3600 })}.firma`;

let nextId = 1;
let reminder = { enabled: false, everyDays: 1, hour: 20, minute: 0 };
const devices = [];
let deviceOptions = { historyMinutes: 15, sustainedMinutes: 5, alertPauseMinutes: 120, offlineNotify: false };
const metrics = [
  { id: `m${nextId++}`, createdAt: new Date(Date.now() - 2 * 86400000).toISOString(), bloodPressure: '118/76', pulse: 72, spo2: 98 },
];
const events = [];
const PROFILE = { id: 'p1', name: 'Principal', role: 'owner', alerts: true, reminders: true };
const P = `/profiles/${PROFILE.id}`;
const profiles = [PROFILE];
const members = { [PROFILE.id]: [{ userId: 'test', email: USER.email, name: null, role: 'owner' }] };
const DEFAULT_MEASURES = ['bloodPressure', 'pulse', 'spo2', 'ca125', 'weight'];
const ALL_MEASURES = [...DEFAULT_MEASURES, 'glucose', 'hba1c', 'temperature', 'bodyFat', 'muscleMass', 'bodyWater', 'basalMetabolism'];
const measures = {};
const customOptions = {};
const customMeasures = {};
const reportTemplates = {};
const ALL_MODULES = ['alerts', 'exports', 'report', 'thresholds', 'charts', 'devices'];
const accounts = [
  { id: 'test', email: USER.email, name: null, isAdmin: true, disabled: false, mustChangePassword: false, lastLoginAt: new Date().toISOString(), createdAt: new Date().toISOString(), modules: ALL_MODULES, passkeys: 0 },
];

const passkeys = [];
let logouts = 0;

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(body === undefined ? '' : JSON.stringify(body));
};

const readBody = req =>
  new Promise(resolve => {
    let data = '';
    req.on('data', chunk => (data += chunk));
    req.on('end', () => resolve(data ? JSON.parse(data) : {}));
  });

const isAuthorized = req => req.headers.authorization === `Bearer ${TOKEN}`;

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, `http://localhost:${PORT}`);

  if (req.method === 'POST' && pathname === '/auth/login') {
    const { email, password } = await readBody(req);
    return email === USER.email && password === USER.password
      ? json(res, 200, { access_token: TOKEN })
      : json(res, 401, { message: 'Credenciales incorrectas' });
  }

  // Huellas: sin comprobar firmas (eso lo prueban los tests de la API).
  if (req.method === 'POST' && pathname === '/auth/passkeys/login/options') {
    return json(res, 200, { challengeToken: 'reto', options: { challenge: b64('entrar'), rpId: 'localhost', userVerification: 'required' } });
  }
  if (req.method === 'POST' && pathname === '/auth/passkeys/login') {
    const { response } = await readBody(req);
    return passkeys.some((p) => p.id === response.id)
      ? json(res, 200, { access_token: TOKEN })
      : json(res, 401, { message: 'PASSKEY_REJECTED' });
  }
  if (req.method === 'GET' && pathname === '/auth/passkeys') return json(res, 200, passkeys);
  if (req.method === 'POST' && pathname === '/auth/passkeys/register/options') {
    const { password } = await readBody(req);
    if (password !== USER.password) return json(res, 400, { message: 'WRONG_PASSWORD' });
    return json(res, 200, {
      challengeToken: 'reto',
      options: {
        challenge: b64('registrar'),
        rp: { id: 'localhost', name: 'Vitalai' },
        user: { id: b64('test'), name: USER.email, displayName: USER.email },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' },
      },
    });
  }
  if (req.method === 'POST' && pathname === '/auth/passkeys/register') {
    const { response, deviceName } = await readBody(req);
    passkeys.push({ id: response.id, deviceName, createdAt: new Date().toISOString(), lastUsedAt: null });
    return json(res, 201, passkeys);
  }
  if (req.method === 'DELETE' && pathname.startsWith('/auth/passkeys/')) {
    const index = passkeys.findIndex((p) => p.id === pathname.split('/').pop());
    if (index >= 0) passkeys.splice(index, 1);
    return json(res, 204);
  }

  // Cuántas veces se ha cerrado la sesión en todos los dispositivos (lo consulta un test).
  if (req.method === 'POST' && pathname === '/auth/logout') {
    logouts++;
    return json(res, 204);
  }
  if (pathname === '/__logouts') return json(res, 200, { count: logouts });

  if (req.method === 'GET' && pathname === '/profiles') return json(res, 200, profiles);
  if (req.method === 'POST' && pathname === '/profiles') {
    const { name } = await readBody(req);
    const profile = { id: `p${nextId++}`, name: name.trim(), role: 'owner', alerts: false, reminders: false };
    profiles.push(profile);
    members[profile.id] = [{ userId: 'test', email: USER.email, name: null, role: 'owner' }];
    return json(res, 201, { id: profile.id, name: profile.name });
  }
  // Avisos de cada perfil para esta cuenta.
  const alertsMatch = pathname.match(/^\/profiles\/([^/]+)\/alerts$/);
  if (alertsMatch) {
    const profile = profiles.find((p) => p.id === alertsMatch[1]);
    if (!profile) return json(res, 404, { message: 'Not found' });
    if (req.method === 'PUT') Object.assign(profile, await readBody(req));
    return json(res, 200, { alerts: profile.alerts, reminders: profile.reminders });
  }
  // Los demás perfiles empiezan sin datos.
  const otherMatch = pathname.match(/^\/profiles\/([^/]+)\/(metrics|metrics\/events|settings\/thresholds|reminder)$/);
  if (req.method === 'GET' && otherMatch && otherMatch[1] !== PROFILE.id) {
    if (!profiles.some((p) => p.id === otherMatch[1])) return json(res, 404, { message: 'Not found' });
    if (otherMatch[2] === 'settings/thresholds') return json(res, 404, { message: 'Not found' });
    if (otherMatch[2] === 'reminder') return json(res, 200, reminder);
    return json(res, 200, []);
  }
  // Medidas de cada perfil: todas mientras no se elijan.
  const measuresMatch = pathname.match(/^\/profiles\/([^/]+)\/settings\/measures$/);
  if (measuresMatch) {
    const id = measuresMatch[1];
    if (req.method === 'PUT') {
      const { measures: list } = await readBody(req);
      if (!list.length) return json(res, 400, { message: 'NO_MEASURES' });
      const own = (customMeasures[id] ?? []).map((m) => m.key);
      measures[id] = [...ALL_MEASURES, ...own].filter((m) => list.includes(m));
    }
    return json(res, 200, measures[id] ?? DEFAULT_MEASURES);
  }
  // Medidas propias de cada perfil: al crearla se activa sola.
  const ownMatch = pathname.match(/^\/profiles\/([^/]+)\/settings\/custom-measures(?:\/([^/]+))?$/);
  if (ownMatch) {
    const [, id, key] = ownMatch;
    const list = (customMeasures[id] ??= []);
    if (req.method === 'POST') {
      const body = await readBody(req);
      const created = { ...body, key: `custom:${(list.length + 1).toString(16).padStart(8, '0')}`, archived: false };
      list.push(created);
      measures[id] = [...(measures[id] ?? DEFAULT_MEASURES), created.key];
      return json(res, 201, created);
    }
    if (req.method === 'PATCH') {
      const found = list.find((m) => m.key === decodeURIComponent(key) || m.key === `custom:${key}`);
      if (!found) return json(res, 404, { message: 'MEASURE_NOT_FOUND' });
      Object.assign(found, await readBody(req));
      return json(res, 200, found);
    }
    return json(res, 200, list);
  }
  // Plantillas de informe de cada perfil.
  const reportsMatch = pathname.match(/^\/profiles\/([^/]+)\/settings\/reports(?:\/([^/]+))?$/);
  if (reportsMatch) {
    const [, id, templateId] = reportsMatch;
    const list = (reportTemplates[id] ??= []);
    if (req.method === 'POST') {
      const created = { ...(await readBody(req)), id: String(nextId++).padStart(8, '0') };
      list.push(created);
      return json(res, 201, created);
    }
    if (!templateId) return json(res, 200, list);
    const index = list.findIndex((item) => item.id === templateId);
    if (index < 0) return json(res, 404, { message: 'REPORT_NOT_FOUND' });
    if (req.method === 'DELETE') {
      list.splice(index, 1);
      res.writeHead(204);
      return res.end();
    }
    return json(res, 200, Object.assign(list[index], await readBody(req)));
  }
  // Tipos de evento, contextos y lugares propios de cada perfil.
  const optionsMatch = pathname.match(/^\/profiles\/([^/]+)\/settings\/options(?:\/(event|context|location|event-colors)(?:\/([^/]+))?)?$/);
  if (optionsMatch) {
    const [, id, kind, optionId] = optionsMatch;
    const all = (customOptions[id] ??= { event: [], context: [], location: [], eventColors: {} });
    if (kind === 'event-colors') {
      if (req.method === 'PUT') all.eventColors[optionId] = await readBody(req);
      else delete all.eventColors[optionId];
      return json(res, 200, all);
    }
    if (req.method === 'POST' && kind) {
      const { name, color } = await readBody(req);
      const option = { id: `custom:${(all[kind].length + 1).toString(16).padStart(8, '0')}`, name, ...(color ? { color } : {}), archived: false };
      all[kind].push(option);
      return json(res, 201, option);
    }
    if (req.method === 'PATCH' && kind) {
      const option = all[kind].find((o) => o.id === decodeURIComponent(optionId) || o.id === `custom:${optionId}`);
      if (!option) return json(res, 404, { message: 'OPTION_NOT_FOUND' });
      Object.assign(option, await readBody(req));
      return json(res, 200, option);
    }
    return json(res, 200, all);
  }
  const membersMatch = pathname.match(/^\/profiles\/([^/]+)\/members(?:\/([^/]+))?$/);
  if (membersMatch) {
    const [, profileId, userId] = membersMatch;
    const list = members[profileId] ?? [];
    if (req.method === 'POST') {
      const { email, role } = await readBody(req);
      const account = accounts.find(a => a.email === email.toLowerCase());
      if (!account) return json(res, 404, { message: 'ACCOUNT_NOT_FOUND' });
      list.push({ userId: account.id, email: account.email, name: account.name, role });
      return json(res, 201, list);
    }
    if (req.method === 'PATCH') {
      list.find(m => m.userId === userId).role = (await readBody(req)).role;
      return json(res, 200, list);
    }
    if (req.method === 'DELETE') {
      members[profileId] = list.filter(m => m.userId !== userId);
      return json(res, 204);
    }
    return json(res, 200, list);
  }
  const deletionMatch = pathname.match(/^\/profiles\/([^/]+)\/deletion$/);
  if (req.method === 'GET' && deletionMatch) {
    return json(res, 200, { metrics: 3, events: 1, others: (members[deletionMatch[1]] ?? []).filter(m => m.userId !== 'test').map(m => m.name ?? m.email) });
  }
  const dropMatch = pathname.match(/^\/profiles\/([^/]+)$/);
  if (req.method === 'DELETE' && dropMatch) {
    const index = profiles.findIndex(p => p.id === dropMatch[1]);
    if (index >= 0) profiles.splice(index, 1);
    return json(res, 204);
  }
  const renameMatch = pathname.match(/^\/profiles\/([^/]+)$/);
  if (req.method === 'PATCH' && renameMatch) {
    const profile = profiles.find(p => p.id === renameMatch[1]);
    profile.name = (await readBody(req)).name.trim();
    return json(res, 200, { id: profile.id, name: profile.name });
  }

  // Bases en casa del perfil.
  if (pathname === `${P}/devices/options`) {
    if (req.method === 'PUT') deviceOptions = await readBody(req);
    return json(res, 200, deviceOptions);
  }
  if (req.method === 'POST' && pathname.startsWith(`${P}/devices/`) && pathname.endsWith('/wifi')) {
    const device = devices.find((d) => d.id === pathname.split('/').at(-2));
    device.wifiRequest = { at: new Date().toISOString() };
    return json(res, 200, device.wifiRequest);
  }
  if (req.method === 'POST' && pathname.startsWith(`${P}/devices/`) && /\/(update|restart)$/.test(pathname)) {
    const device = devices.find((d) => d.id === pathname.split('/').at(-2));
    const at = new Date();
    device.command = { kind: pathname.split('/').at(-1), at: at.toISOString(), expiresAt: new Date(at.getTime() + 30 * 60_000).toISOString() };
    return json(res, 200, device.command);
  }
  if (req.method === 'PUT' && pathname.startsWith(`${P}/devices/`) && pathname.endsWith('/auto-update')) {
    devices.find((d) => d.id === pathname.split('/').at(-2)).autoUpdate = (await readBody(req)).enabled;
    return json(res, 204);
  }
  const peripheral = pathname.startsWith(`${P}/devices/`) && pathname.match(/\/devices\/([^/]+)\/peripherals(?:\/([^/]+))?(\/pause)?$/);
  if (peripheral) {
    const [, deviceId, peripheralId, pausing] = peripheral;
    const device = devices.find((d) => d.id === deviceId);
    if (req.method === 'POST') {
      const { address, name } = await readBody(req);
      const found = name ? { type: null, address: '', name } : device.nearby.devices.find((s) => s.address === address);
      device.peripherals.push({ ...found, id: `p${nextId++}`, paused: false, ...(found.address === 'AA:BB' ? { battery: 36 } : {}) });
    } else if (pausing) {
      device.peripherals.find((p) => p.id === peripheralId).paused = (await readBody(req)).paused;
    } else {
      device.peripherals = device.peripherals.filter((p) => p.id !== peripheralId);
    }
    return json(res, 204);
  }
  const newDevice = (name) => ({ id: `d${nextId++}`, name, createdAt: new Date().toISOString(), lastSeenAt: null, lastReadingAt: null, battery: 36, peripherals: [], wifiCode: 'psfauebtzqcx', linkId: 'a1', software: { version: 'abc1234', available: 'def5678', last: null }, command: null, autoUpdate: false, nearby: { at: new Date().toISOString(), devices: [{ type: 'heart', address: 'AA:BB', name: 'TICKR 1' }, { type: 'blood_pressure', address: 'CC:DD', name: 'BP 7' }] } });
  if (req.method === 'POST' && pathname === `${P}/devices/pairings`) {
    const { name } = await readBody(req);
    // Como si la base canjeara el código unos segundos después de pegar la orden.
    setTimeout(() => {
      const device = newDevice(name);
      if (name.startsWith('Móvil')) Object.assign(device, { software: { platform: 'android', version: '0.3', available: null, last: null } });
      if (name.startsWith('Sin conectar')) device.software = null;
      if (name.startsWith('ESP32')) Object.assign(device, { software: { platform: 'esp32', version: '0.1.0', available: null, last: null, networkPassword: 'psfauebtzqcx' } });
      devices.push(device);
    }, 4000);
    return json(res, 200, { code: 'K7MQ-3XPD', expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() });
  }
  if (req.method === 'POST' && pathname.startsWith(`${P}/devices/`) && pathname.endsWith('/pairings')) {
    const device = devices.find((d) => d.id === pathname.split('/').at(-2));
    // Al canjearlo cambia el token; la contraseña de su red, no.
    setTimeout(() => { device.linkId = 'b2'; }, 4000);
    return json(res, 200, { code: 'R8NT-5YWE', expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() });
  }
  if (pathname === `${P}/devices`) {
    return json(res, 200, devices);
  }
  if (req.method === 'DELETE' && pathname.startsWith(`${P}/devices/`)) {
    const index = devices.findIndex((d) => d.id === pathname.split('/').pop());
    devices.splice(index, 1);
    return json(res, 204);
  }

  if (req.method === 'GET' && (pathname === `${P}/metrics` || pathname === `${P}/metrics/older`)) {
    // Como la API: con deviceDays, las mediciones antiguas de una base se quedan fuera.
    const days = Number(new URL(req.url, 'http://mock').searchParams.get('deviceDays'));
    const since = days ? new Date(Date.now() - days * 86_400_000).toISOString() : '';
    const isOld = (m) => m.source === 'device' && !m.bloodPressure && m.createdAt < since;
    if (pathname.endsWith('/older')) return json(res, 200, { count: metrics.filter(isOld).length });
    return json(res, 200, metrics.filter((m) => !isOld(m)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }

  if (req.method === 'POST' && pathname === `${P}/metrics`) {
    if (!isAuthorized(req)) return json(res, 401, { message: 'Unauthorized' });
    const body = await readBody(req);
    const clean = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== null));
    const metric = { id: `m${nextId++}`, createdAt: body.createdAt || new Date().toISOString(), ...clean };
    metrics.push(metric);
    return json(res, 201, metric);
  }

  // Un análisis ya repasado: medidas nuevas, registro y evento de una vez.
  if (req.method === 'POST' && pathname === `${P}/lab-results`) {
    const { takenAt, results, event, clientId } = await readBody(req);
    const own = (customMeasures[PROFILE.id] ??= []);
    const metric = { id: clientId ?? `m${nextId++}`, createdAt: takenAt, source: 'document', values: {} };
    for (const { key, measure, value } of results) {
      if (measure) own.push({ ...measure, key: `custom:${(own.length + 1).toString(16).padStart(8, '0')}`, archived: false });
      const id = measure ? own.at(-1).key : key;
      if (id === 'ca125') metric.ca125 = value;
      else metric.values[id] = value;
      measures[PROFILE.id] = [...new Set([...(measures[PROFILE.id] ?? DEFAULT_MEASURES), id])];
    }
    metrics.push(metric);
    const saved = event ? { id: `e${nextId++}`, type: 'BLOOD_TEST', date: takenAt, createdAt: takenAt } : null;
    if (saved) events.push(saved);
    return json(res, 201, { metric, event: saved, customMeasures: own });
  }

  if (req.method === 'DELETE' && pathname.startsWith(`${P}/metrics/`)) {
    const index = metrics.findIndex((m) => m.id === pathname.split('/').pop());
    if (index < 0) return json(res, 404, { message: 'Not found' });
    metrics.splice(index, 1);
    return json(res, 204);
  }

  if (req.method === 'POST' && pathname === `${P}/metrics/events`) {
    const body = await readBody(req);
    const event = { id: `e${nextId++}`, createdAt: new Date().toISOString(), ...body };
    events.push(event);
    return json(res, 201, event);
  }
  if (req.method === 'GET' && pathname === `${P}/metrics/events`) return json(res, 200, events);

  // Sin umbrales guardados: la web usa los de por defecto.
  if (req.method === 'GET' && pathname === `${P}/settings/thresholds`) return json(res, 404, { message: 'Not found' });

  // Recordatorio: se guarda en memoria.
  if (pathname === `${P}/reminder`) {
    if (req.method === 'PUT') reminder = await readBody(req);
    return json(res, 200, reminder);
  }

  // Cuenta y administración (la cuenta de prueba es administradora).
  if (req.method === 'GET' && pathname === '/me') {
    return json(res, 200, { id: 'test', email: USER.email, name: null, isAdmin: true, mustChangePassword: false, modules: ALL_MODULES });
  }
  if (req.method === 'GET' && pathname === '/admin/backup') {
    return json(res, 200, { lastAt: new Date(Date.now() - 5 * 86_400_000).toISOString(), late: true });
  }
  if (req.method === 'GET' && pathname === '/admin/users') return json(res, 200, accounts);
  if (req.method === 'POST' && pathname === '/admin/users') {
    const { email, name } = await readBody(req);
    if (accounts.some(a => a.email === email.toLowerCase())) return json(res, 409, { message: 'EMAIL_IN_USE' });
    const account = { id: `u${nextId++}`, email: email.toLowerCase(), name: name ?? null, isAdmin: false, disabled: false, mustChangePassword: true, lastLoginAt: null, createdAt: new Date().toISOString(), modules: [...ALL_MODULES], soleOwnerProfiles: 2, passkeys: 0 };
    accounts.push(account);
    return json(res, 201, { account, temporaryPassword: 'abcd-efgh-jkmn' });
  }
  const accountMatch = pathname.match(/^\/admin\/users\/([^/]+)$/);
  const moduleMatch = pathname.match(/^\/admin\/users\/([^/]+)\/modules\/([^/]+)$/);
  if (req.method === 'PUT' && moduleMatch) {
    const account = accounts.find(a => a.id === moduleMatch[1]);
    const { enabled } = await readBody(req);
    account.modules = enabled ? [...new Set([...account.modules, moduleMatch[2]])] : account.modules.filter(m => m !== moduleMatch[2]);
    return json(res, 200, account);
  }
  const resetMatch = pathname.match(/^\/admin\/users\/([^/]+)\/reset-password$/);
  if (req.method === 'POST' && resetMatch) return json(res, 200, { temporaryPassword: 'abcd-efgh-jkmn' });
  if (req.method === 'PATCH' && accountMatch) {
    const account = accounts.find(a => a.id === accountMatch[1]);
    Object.assign(account, await readBody(req));
    return json(res, 200, account);
  }

  json(res, 404, { message: `No simulado: ${req.method} ${pathname}` });
}).listen(PORT, () => console.log(`API simulada en http://localhost:${PORT}`));
