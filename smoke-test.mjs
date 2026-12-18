// API smoke test — run with: node smoke-test.mjs
const B = 'http://localhost:4173';
const j = async (path, method = 'GET', body) => {
  const res = await fetch(B + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json() };
};
let failures = 0;
const check = (label, cond, extra = '') => {
  console.log((cond ? 'PASS' : 'FAIL') + '  ' + label + (extra ? '  [' + extra + ']' : ''));
  if (!cond) failures++;
};

// state
let r = await j('/api/state');
check('GET state', r.status === 200 && r.data.state.products.length === 33, `${r.data.state.products.length} products, ${r.data.state.sales.length} demo sales`);
const appleBefore = r.data.state.products.find(p => p.id === 'p01').stock;

// cash sale: 3 apples ($0.60) + 2 cola ($1.20) = $4.20, tendered $10 → change $5.80
r = await j('/api/sales', 'POST', { items: [{ productId: 'p01', qty: 3 }, { productId: 'p24', qty: 2 }], method: 'cash', tendered: 10 });
check('cash sale totals', r.data.sale.subtotal === 4.2 && r.data.sale.total === 4.2 && r.data.sale.payment.change === 5.8, `${r.data.sale.id} total ${r.data.sale.total} change ${r.data.sale.payment.change}`);
check('stock decremented', r.data.state.products.find(p => p.id === 'p01').stock === appleBefore - 3, `apple ${appleBefore} → ${r.data.state.products.find(p => p.id === 'p01').stock}`);

// validation
r = await j('/api/sales', 'POST', { items: [{ productId: 'p01', qty: 9999 }], method: 'cash', tendered: 99999 });
check('oversell rejected', r.status === 409, r.data.error);
r = await j('/api/sales', 'POST', { items: [{ productId: 'p01', qty: 1 }], method: 'cash', tendered: 0.1 });
check('insufficient cash rejected', r.status === 400, r.data.error);
r = await j('/api/sales', 'POST', { items: [], method: 'cash' });
check('empty ticket rejected', r.status === 400, r.data.error);

// restock
r = await j('/api/products/p32', 'PATCH', { stockDelta: 24 });
check('restock trash bags', r.data.product.stock === 24, `stock now ${r.data.product.stock}`);

// product CRUD
r = await j('/api/products', 'POST', { name: 'Test Gum', emoji: '🍬', category: 'Snacks', price: 0.99, cost: 0.5, stock: 12 });
const pid = r.data.product.id;
check('add product', r.status === 200 && r.data.product.sku === '1034', `id ${pid} sku ${r.data.product.sku}`);
r = await j('/api/products/' + pid, 'PATCH', { price: 1.25 });
check('edit product', r.data.product.price === 1.25);
r = await j('/api/products/' + pid, 'DELETE');
check('delete product', r.data.state.products.length === 33);
r = await j('/api/products', 'POST', { name: 'Bad', category: 'Snacks', price: -5 });
check('bad price rejected', r.status === 400, r.data.error);

// tax
await j('/api/settings', 'PATCH', { taxRate: 8 });
r = await j('/api/sales', 'POST', { items: [{ productId: 'p02', qty: 2 }], method: 'card' });
check('card sale with 8% tax', r.data.sale.subtotal === 0.7 && r.data.sale.tax === 0.06 && r.data.sale.total === 0.76, `sub ${r.data.sale.subtotal} tax ${r.data.sale.tax} total ${r.data.sale.total}`);

// static files
for (const f of ['/', '/styles.css', '/app.js']) {
  const res = await fetch(B + f);
  check('static ' + f, res.status === 200, res.headers.get('content-type'));
}

// export + reset
const ex = await fetch(B + '/api/export');
check('export attachment', ex.status === 200 && (ex.headers.get('content-disposition') || '').includes('attachment'));
r = await j('/api/reset', 'POST');
check('reset demo data', r.data.state.products.length === 33 && r.data.state.settings.taxRate === 0, `${r.data.state.sales.length} demo sales`);

console.log(failures ? `\n${failures} FAILURES` : '\nALL TESTS PASSED');
process.exit(failures ? 1 : 0);
