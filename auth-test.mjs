// Auth smoke test — spawns a password-protected server on port 4199 with a temp data dir.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 4199;
const B = `http://localhost:${PORT}`;
const PASS = 'correct-horse-42';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-auth-'));

const child = spawn(process.execPath, ['server.js'], {
  env: { ...process.env, PORT: String(PORT), SHOP_PASSWORD: PASS, DATA_DIR: tmp },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let logs = '';
child.stdout.on('data', (d) => (logs += d));
child.stderr.on('data', (d) => (logs += d));

// wait for readiness
let up = false;
for (let i = 0; i < 50; i++) {
  try { const r = await fetch(B + '/api/health'); if (r.ok) { up = true; break; } } catch {}
  await new Promise((r) => setTimeout(r, 100));
}
let failures = 0;
const check = (label, cond, extra = '') => {
  console.log((cond ? 'PASS' : 'FAIL') + '  ' + label + (extra ? '  [' + extra + ']' : ''));
  if (!cond) failures++;
};

try {
  if (!up) throw new Error('server never started:\n' + logs);

  let r = await fetch(B + '/api/health');
  check('health is public', r.status === 200);

  r = await fetch(B + '/api/state');
  check('state blocked without login', r.status === 401);

  r = await fetch(B + '/api/sales', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: [{ productId: 'p01', qty: 1 }], method: 'card' }) });
  check('sale blocked without login', r.status === 401);

  r = await fetch(B + '/');
  check('page shell still served (login renders client-side)', r.status === 200);

  r = await fetch(B + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'wrong' }) });
  check('wrong password rejected', r.status === 401);

  r = await fetch(B + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: PASS }) });
  const cookie = (r.headers.get('set-cookie') || '').split(';')[0];
  const body = await r.json();
  check('correct password logs in', r.status === 200 && body.authEnabled === true && /mm_session=[a-f0-9]{64}/.test(cookie), cookie.slice(0, 24) + '…');
  check('cookie is HttpOnly + SameSite', /HttpOnly/i.test(r.headers.get('set-cookie')) && /SameSite=Lax/i.test(r.headers.get('set-cookie')));

  r = await fetch(B + '/api/state', { headers: { Cookie: cookie } });
  check('state accessible with session', r.status === 200);

  r = await fetch(B + '/api/sales', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ items: [{ productId: 'p01', qty: 1 }], method: 'card' }) });
  check('sale works with session', r.status === 200);

  r = await fetch(B + '/api/logout', { method: 'POST', headers: { Cookie: cookie } });
  check('logout ok', r.status === 200);
  r = await fetch(B + '/api/state', { headers: { Cookie: cookie } });
  check('old session invalid after logout', r.status === 401);

  // rate limit: 5 wrong tries then lock (fresh login to reset counter first)
  await fetch(B + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: PASS }) });
  for (let i = 0; i < 5; i++) {
    await fetch(B + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'nope' + i }) });
  }
  r = await fetch(B + '/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: PASS }) });
  check('brute-force lockout (429 after 5 fails)', r.status === 429);

  check('data written to custom DATA_DIR', fs.existsSync(path.join(tmp, 'store.json')));
} catch (err) {
  console.log('FAIL  unexpected error: ' + err.message);
  failures++;
} finally {
  child.kill();
  fs.rmSync(tmp, { recursive: true, force: true });
}

console.log(failures ? `\n${failures} FAILURES` : '\nALL AUTH TESTS PASSED');
process.exit(failures ? 1 : 0);
