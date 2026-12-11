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
const metrics = [
  { id: `m${nextId++}`, createdAt: new Date(Date.now() - 2 * 86400000).toISOString(), bloodPressure: '118/76', pulse: 72, spo2: 98 },
];
const events = [];
const PROFILE = { id: 'p1', name: 'Principal', role: 'owner', alerts: true, reminders: true };
const P = `/profiles/${PROFILE.id}`;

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

  if (req.method === 'GET' && pathname === '/profiles') return json(res, 200, [PROFILE]);

  if (req.method === 'GET' && pathname === `${P}/metrics`) {
    return json(res, 200, [...metrics].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }

  if (req.method === 'POST' && pathname === `${P}/metrics`) {
    if (!isAuthorized(req)) return json(res, 401, { message: 'Unauthorized' });
    const body = await readBody(req);
    const clean = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== null));
    const metric = { id: `m${nextId++}`, createdAt: body.createdAt || new Date().toISOString(), ...clean };
    metrics.push(metric);
    return json(res, 201, metric);
  }

  if (req.method === 'GET' && pathname === `${P}/metrics/events`) return json(res, 200, events);

  // Sin umbrales guardados: la web usa los de por defecto.
  if (req.method === 'GET' && pathname === `${P}/settings/thresholds`) return json(res, 404, { message: 'Not found' });

  // Recordatorio: se guarda en memoria.
  if (pathname === `${P}/reminder`) {
    if (req.method === 'PUT') reminder = await readBody(req);
    return json(res, 200, reminder);
  }

  json(res, 404, { message: `No simulado: ${req.method} ${pathname}` });
}).listen(PORT, () => console.log(`API simulada en http://localhost:${PORT}`));
