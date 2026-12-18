/* Minimo Market — mini market POS & shop management server (zero dependencies) */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 4173;
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, 'public');
// DATA_DIR can point at a persistent disk when hosted (e.g. DATA_DIR=/data on Railway/Render).
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'store.json');
// Set SHOP_PASSWORD to require login. Leave unset for password-free local use at home.
const PASSWORD = process.env.SHOP_PASSWORD || '';

const CATEGORIES = ['Produce', 'Bakery & Dairy', 'Pantry', 'Snacks', 'Drinks', 'Household'];

const round2 = (n) => Math.round(n * 100) / 100;
const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

/* ---------------- Seed data ---------------- */

function seedProducts() {
  const rows = [
    // name, emoji, category, price, cost, stock
    ['Apple',            '🍎', 'Produce',        0.60, 0.35, 48],
    ['Banana',           '🍌', 'Produce',        0.35, 0.20, 60],
    ['Tomatoes 500g',    '🍅', 'Produce',        2.20, 1.40, 25],
    ['Lettuce head',     '🥬', 'Produce',        1.50, 0.90, 14],
    ['Carrots 1kg',      '🥕', 'Produce',        1.80, 1.10, 18],
    ['Orange',           '🍊', 'Produce',        0.75, 0.45, 40],
    ['White bread loaf', '🍞', 'Bakery & Dairy', 2.40, 1.50, 20],
    ['Whole milk 1L',    '🥛', 'Bakery & Dairy', 1.90, 1.25, 30],
    ['Eggs (dozen)',     '🥚', 'Bakery & Dairy', 3.60, 2.60, 22],
    ['Cheddar 200g',     '🧀', 'Bakery & Dairy', 3.20, 2.20, 12],
    ['Butter 250g',      '🧈', 'Bakery & Dairy', 2.90, 2.00, 10],
    ['Yogurt 4-pack',    '🥣', 'Bakery & Dairy', 3.40, 2.30, 16],
    ['Rice 2kg',         '🍚', 'Pantry',         4.80, 3.40, 26],
    ['Spaghetti 500g',   '🍝', 'Pantry',         1.60, 1.00, 32],
    ['Canned beans',     '🥫', 'Pantry',         1.10, 0.70, 40],
    ['Sunflower oil 1L', '🌻', 'Pantry',         3.90, 2.80, 15],
    ['Salt 500g',        '🧂', 'Pantry',         0.90, 0.50, 35],
    ['Instant noodles',  '🍜', 'Pantry',         0.85, 0.55, 55],
    ['Chocolate bar',    '🍫', 'Snacks',         1.50, 0.95, 45],
    ['Cookies 200g',     '🍪', 'Snacks',         2.10, 1.35, 28],
    ['Salted peanuts',   '🥜', 'Snacks',         1.70, 1.05, 24],
    ['Popcorn 100g',     '🍿', 'Snacks',         1.40, 0.80, 30],
    ['Gummy bears',      '🍬', 'Snacks',         1.25, 0.75, 36],
    ['Cola 330ml',       '🥤', 'Drinks',         1.20, 0.75, 60],
    ['Spring water 500ml','💧','Drinks',         0.80, 0.40, 80],
    ['Orange juice 1L',  '🧃', 'Drinks',         2.60, 1.80, 18],
    ['Canned coffee',    '☕', 'Drinks',         2.10, 1.40, 24],
    ['Green tea 500ml',  '🍵', 'Drinks',         1.40, 0.85, 20],
    ['Paper towels 2pk', '🧻', 'Household',      2.80, 1.90, 16],
    ['Dish soap',        '🧼', 'Household',      2.30, 1.50, 14],
    ['Sponges 4-pack',   '🧽', 'Household',      1.70, 1.00, 20],
    ['Trash bags 20ct',  '🗑️', 'Household',      3.10, 2.10, 0],
    ['AA batteries 4pk', '🔋', 'Household',      4.50, 3.00, 8],
  ];
  return rows.map((r, i) => ({
    id: 'p' + String(i + 1).padStart(2, '0'),
    sku: String(1001 + i),
    name: r[0], emoji: r[1], category: r[2],
    price: r[3], cost: r[4], stock: r[5],
  }));
}

function seed() {
  const products = seedProducts();
  const settings = {
    shopName: 'Minimo Market',
    tagline: 'Mini market · everyday goods',
    currency: '$',
    taxRate: 0,
    lowStockThreshold: 10,
    nextSaleNumber: 1001,
  };

  // A week of plausible demo sales so the dashboard has life on first run.
  const sales = [];
  const now = new Date();
  let n = settings.nextSaleNumber;
  for (let d = 6; d >= 0; d--) {
    const count = d === 0 ? rand(2, 4) : rand(3, 7);
    for (let i = 0; i < count; i++) {
      const day = new Date(now);
      day.setDate(now.getDate() - d);
      const maxHour = d === 0 ? Math.max(9, now.getHours()) : 20;
      day.setHours(rand(8, maxHour), rand(0, 59), rand(0, 59), 0);
      if (day.getTime() > now.getTime()) day.setTime(now.getTime() - rand(5, 120) * 60000);

      const picks = new Set();
      const items = [];
      const itemCount = rand(1, 4);
      for (let k = 0; k < itemCount; k++) {
        const p = products[rand(0, products.length - 1)];
        if (picks.has(p.id)) continue;
        picks.add(p.id);
        items.push({ productId: p.id, name: p.name, emoji: p.emoji, price: p.price, qty: rand(1, 3) });
      }
      const subtotal = round2(items.reduce((s, it) => s + it.price * it.qty, 0));
      const tax = round2(subtotal * settings.taxRate / 100);
      const total = round2(subtotal + tax);
      const method = Math.random() < 0.55 ? 'cash' : 'card';
      const tendered = method === 'cash' ? Math.max(total, Math.ceil(total / 5) * 5) : total;
      sales.push({
        id: 'S-' + n, number: n, ts: day.getTime(), items, subtotal, tax, total,
        payment: { method, tendered: round2(tendered), change: round2(tendered - total) },
      });
      n++;
    }
  }
  sales.sort((a, b) => a.ts - b.ts);
  settings.nextSaleNumber = n;
  return { settings, products, sales };
}

/* ---------------- Persistence ---------------- */

let store;
function load() {
  try {
    store = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (!store.settings || !Array.isArray(store.products) || !Array.isArray(store.sales)) throw new Error('bad shape');
  } catch {
    store = seed();
    save();
  }
}
function save() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}

/* ---------------- Helpers ---------------- */

function sendJSON(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}
const ok = (res, extra = {}) => sendJSON(res, 200, { ok: true, authEnabled: !!PASSWORD, state: store, ...extra });
const fail = (res, code, error) => sendJSON(res, code, { ok: false, error });

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 1e6) { reject(new Error('Body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

const num = (v) => (typeof v === 'number' && isFinite(v) ? v : NaN);
const cleanStr = (v, max) => String(v == null ? '' : v).trim().slice(0, max);

function validateProductFields(body, partial) {
  const out = {};
  if (!partial || body.name !== undefined) {
    out.name = cleanStr(body.name, 60);
    if (!out.name) return { error: 'Product name is required.' };
  }
  if (!partial || body.emoji !== undefined) out.emoji = cleanStr(body.emoji, 16) || '🛒';
  if (!partial || body.category !== undefined) {
    out.category = cleanStr(body.category, 30);
    if (!CATEGORIES.includes(out.category)) return { error: 'Unknown category.' };
  }
  if (!partial || body.price !== undefined) {
    out.price = round2(num(body.price));
    if (!(out.price > 0)) return { error: 'Price must be greater than 0.' };
  }
  if (!partial || body.cost !== undefined) {
    out.cost = round2(num(body.cost));
    if (!(out.cost >= 0)) out.cost = 0;
  }
  if (body.stock !== undefined) {
    out.stock = Math.floor(num(body.stock));
    if (!(out.stock >= 0)) return { error: 'Stock must be 0 or more.' };
  }
  if (body.stockDelta !== undefined) {
    out.stockDelta = Math.floor(num(body.stockDelta));
    if (!out.stockDelta) return { error: 'Restock quantity must be a whole number.' };
  }
  return out;
}

/* ---------------- Auth ---------------- */

const SESSION_TTL = 30 * 24 * 3600 * 1000; // 30 days
const sessions = new Map();      // token -> expiry
const loginAttempts = new Map(); // ip -> { fails, lockedUntil }

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest();
const passwordMatches = (given) => crypto.timingSafeEqual(sha256(given), sha256(PASSWORD));

function clientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  return (fwd ? String(fwd).split(',')[0].trim() : req.socket.remoteAddress) || 'unknown';
}
function sessionToken(req) {
  const m = /(?:^|;\s*)mm_session=([a-f0-9]{64})/.exec(req.headers.cookie || '');
  return m ? m[1] : null;
}
function isAuthed(req) {
  if (!PASSWORD) return true;
  const token = sessionToken(req);
  const exp = token && sessions.get(token);
  return !!exp && exp > Date.now();
}
function setSessionCookie(req, res, token, maxAge) {
  const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  res.setHeader('Set-Cookie', `mm_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
}

/* ---------------- API ---------------- */

async function handleApi(req, res, pathname) {
  const method = req.method;

  // Public endpoints (health check for the host, and login itself)
  if (pathname === '/api/health' && method === 'GET') {
    return sendJSON(res, 200, { ok: true, service: 'minimo-market' });
  }

  if (pathname === '/api/login' && method === 'POST') {
    if (!PASSWORD) return ok(res);
    const ip = clientIp(req);
    const rec = loginAttempts.get(ip) || { fails: 0, lockedUntil: 0 };
    if (rec.lockedUntil > Date.now()) return fail(res, 429, 'Too many attempts. Try again in a few minutes.');
    const body = await readBody(req);
    if (!passwordMatches(body.password || '')) {
      rec.fails++;
      if (rec.fails >= 5) { rec.lockedUntil = Date.now() + 10 * 60000; rec.fails = 0; }
      loginAttempts.set(ip, rec);
      return fail(res, 401, 'Wrong password.');
    }
    loginAttempts.delete(ip);
    for (const [t, exp] of sessions) if (exp <= Date.now()) sessions.delete(t);
    const token = crypto.randomBytes(32).toString('hex');
    sessions.set(token, Date.now() + SESSION_TTL);
    setSessionCookie(req, res, token, 30 * 24 * 3600);
    return ok(res);
  }

  if (pathname === '/api/logout' && method === 'POST') {
    const token = sessionToken(req);
    if (token) sessions.delete(token);
    setSessionCookie(req, res, '', 0);
    return sendJSON(res, 200, { ok: true });
  }

  // Everything below requires a valid session when a password is set.
  if (PASSWORD && !isAuthed(req)) return fail(res, 401, 'Please log in.');

  if (pathname === '/api/state' && method === 'GET') return ok(res);

  if (pathname === '/api/export' && method === 'GET') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="minimo-market-data.json"',
    });
    return res.end(JSON.stringify(store, null, 2));
  }

  if (pathname === '/api/reset' && method === 'POST') {
    store = seed();
    save();
    return ok(res);
  }

  if (pathname === '/api/settings' && method === 'PATCH') {
    const body = await readBody(req);
    const s = store.settings;
    if (body.shopName !== undefined) {
      const v = cleanStr(body.shopName, 40);
      if (!v) return fail(res, 400, 'Shop name cannot be empty.');
      s.shopName = v;
    }
    if (body.currency !== undefined) {
      const v = cleanStr(body.currency, 4);
      if (!v) return fail(res, 400, 'Currency symbol cannot be empty.');
      s.currency = v;
    }
    if (body.taxRate !== undefined) {
      const v = num(body.taxRate);
      if (!(v >= 0 && v <= 30)) return fail(res, 400, 'Tax rate must be between 0 and 30%.');
      s.taxRate = round2(v);
    }
    if (body.lowStockThreshold !== undefined) {
      const v = Math.floor(num(body.lowStockThreshold));
      if (!(v >= 0)) return fail(res, 400, 'Low-stock threshold must be 0 or more.');
      s.lowStockThreshold = v;
    }
    save();
    return ok(res);
  }

  if (pathname === '/api/products' && method === 'POST') {
    const body = await readBody(req);
    const fields = validateProductFields(body, false);
    if (fields.error) return fail(res, 400, fields.error);
    if (fields.stock === undefined) fields.stock = 0;
    delete fields.stockDelta;
    const maxSku = store.products.reduce((m, p) => Math.max(m, parseInt(p.sku, 10) || 1000), 1000);
    const product = {
      id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      sku: String(maxSku + 1),
      ...fields,
    };
    store.products.push(product);
    save();
    return ok(res, { product });
  }

  const prodMatch = pathname.match(/^\/api\/products\/([\w-]+)$/);
  if (prodMatch) {
    const product = store.products.find((p) => p.id === prodMatch[1]);
    if (!product) return fail(res, 404, 'Product not found.');

    if (method === 'PATCH') {
      const body = await readBody(req);
      const fields = validateProductFields(body, true);
      if (fields.error) return fail(res, 400, fields.error);
      const { stockDelta, ...rest } = fields;
      Object.assign(product, rest);
      if (stockDelta !== undefined) product.stock = Math.max(0, product.stock + stockDelta);
      save();
      return ok(res, { product });
    }
    if (method === 'DELETE') {
      store.products = store.products.filter((p) => p.id !== product.id);
      save();
      return ok(res);
    }
  }

  if (pathname === '/api/sales' && method === 'POST') {
    const body = await readBody(req);
    const lines = Array.isArray(body.items) ? body.items : [];
    if (!lines.length) return fail(res, 400, 'The ticket is empty.');

    const items = [];
    for (const line of lines) {
      const product = store.products.find((p) => p.id === line.productId);
      const qty = Math.floor(num(line.qty));
      if (!product) return fail(res, 404, 'A product on the ticket no longer exists.');
      if (!(qty > 0)) return fail(res, 400, 'Quantities must be at least 1.');
      if (qty > product.stock) return fail(res, 409, `Only ${product.stock} × ${product.name} in stock.`);
      items.push({ productId: product.id, name: product.name, emoji: product.emoji, price: product.price, qty });
    }

    const s = store.settings;
    const subtotal = round2(items.reduce((sum, it) => sum + it.price * it.qty, 0));
    const tax = round2(subtotal * s.taxRate / 100);
    const total = round2(subtotal + tax);

    const method = body.method === 'card' ? 'card' : 'cash';
    let tendered = total;
    if (method === 'cash') {
      tendered = round2(num(body.tendered));
      if (!(tendered >= total)) return fail(res, 400, 'Cash tendered is less than the total.');
    }

    for (const it of items) {
      const product = store.products.find((p) => p.id === it.productId);
      product.stock -= it.qty;
    }
    const number = store.settings.nextSaleNumber++;
    const sale = {
      id: 'S-' + number, number, ts: Date.now(), items, subtotal, tax, total,
      payment: { method, tendered, change: round2(tendered - total) },
    };
    store.sales.push(sale);
    save();
    return ok(res, { sale });
  }

  return fail(res, 404, 'Unknown API endpoint.');
}

/* ---------------- Static files ---------------- */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};

function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR)) return fail(res, 403, 'Forbidden.');
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not found');
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  });
}

/* ---------------- Server ---------------- */

load();

const server = http.createServer(async (req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  try {
    if (pathname.startsWith('/api/')) await handleApi(req, res, pathname);
    else serveStatic(req, res, pathname);
  } catch (err) {
    fail(res, 400, err.message || 'Bad request.');
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Minimo Market POS running at http://0.0.0.0:${PORT}`);
  console.log(`Data file: ${DATA_FILE}`);
});
