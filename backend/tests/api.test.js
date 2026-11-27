/**
 * End-to-end API checks against a RUNNING backend (npm run dev / npm start).
 *   npm run test:api            (uses http://localhost:5000 and the seed credentials from .env)
 * Covers authentication, role permissions, product CRUD, checkout, stock and analytics.
 * It creates and then removes its own test product / admin-created data where possible.
 */
const env = require('../src/config/env');

const BASE = process.env.API_URL || `http://localhost:${env.port}`;
let passed = 0;
let failed = 0;

async function api(method, url, { token, body } = {}) {
  const res = await fetch(`${BASE}/api${url}`, {
    method,
    headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch (_) {
    /* no body */
  }
  return { status: res.status, data };
}

function check(name, condition, info = '') {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    console.log(`  ✗ ${name} ${info}`);
  }
}
const expectStatus = (name, res, status) => check(`${name} -> ${status}`, res.status === status, `(got ${res.status}: ${JSON.stringify(res.data)?.slice(0, 160)})`);

async function login(loginValue, password) {
  const res = await api('POST', '/auth/login', { body: { login: loginValue, password } });
  return res.data?.token;
}

async function main() {
  console.log(`\nGENTLEMAN API tests — ${BASE}\n`);

  console.log('Health & public catalog');
  const health = await api('GET', '/health');
  check('health is ok and database connected', health.status === 200 && health.data.db === 'connected');
  const cats = await api('GET', '/categories');
  check('9+ categories are returned', cats.data.categories.length >= 9);
  const list = await api('GET', '/products?limit=60');
  check('30+ demo products are returned', list.data.total >= 30, `(total ${list.data.total})`);
  const search = await api('GET', '/products?q=jinsi');
  check('search finds products', search.data.total > 0);
  const filtered = await api('GET', '/products?discount=1&sort=price_asc&maxPrice=500000');
  check('discount + price filter + sorting work', filtered.data.items.every((p, i, a) => p.discountPercent > 0 && p.price <= 500000 && (i === 0 || a[i - 1].price <= p.price)));
  const homeRails = await api('GET', '/products/home');
  check('home rails are filled', ['newArrivals', 'recommended', 'popular', 'discounted'].every((k) => homeRails.data[k].length > 0));

  console.log('\nAuthentication');
  const superToken = await login(env.seed.superLogin, env.seed.superPassword);
  const adminToken = await login(env.seed.admin1Login, env.seed.admin1Password);
  const customerToken = await login('demo', env.seed.customerPassword);
  check('super admin login', Boolean(superToken));
  check('admin login', Boolean(adminToken));
  check('customer login', Boolean(customerToken));
  expectStatus('wrong password', await api('POST', '/auth/login', { body: { login: 'demo', password: 'wrong-password' } }), 401);
  const demo = await api('POST', '/auth/demo-customer');
  check('demo customer sign-in returns a CUSTOMER', demo.data?.user?.role === 'CUSTOMER');
  const tg = await api('POST', '/auth/telegram', { body: { initData: `user=${encodeURIComponent(JSON.stringify({ id: 777000111, first_name: 'Test', username: 'tg_test' }))}` } });
  check('telegram fallback creates an UNVERIFIED customer (or is rejected when BOT_TOKEN is set)', (tg.status === 200 && tg.data.user.role === 'CUSTOMER' && tg.data.telegramVerified === false) || tg.status === 401);
  const reg = await api('POST', '/auth/register', { body: { fullName: 'Role Hacker', login: `hacker${Date.now()}`, password: 'Password123', role: 'SUPER_ADMIN' } });
  check('public registration can only create CUSTOMER', reg.status === 201 && reg.data.user.role === 'CUSTOMER');
  expectStatus('no token', await api('GET', '/auth/me'), 401);
  expectStatus('garbage token', await api('GET', '/auth/me', { token: 'abc.def.ghi' }), 401);

  console.log('\nPermissions: customer');
  for (const url of ['/admin/orders', '/admin/products', '/admin/customers', '/admin/dashboard', '/analytics', '/admins', '/system']) {
    expectStatus(`customer GET ${url}`, await api('GET', url, { token: customerToken }), 403);
  }
  expectStatus('customer POST /products', await api('POST', '/products', { token: customerToken, body: {} }), 403);

  console.log('\nPermissions: admin');
  for (const url of ['/analytics', '/admins', '/admins/activity', '/system']) {
    expectStatus(`admin GET ${url}`, await api('GET', url, { token: adminToken }), 403);
  }
  expectStatus('admin POST /admins', await api('POST', '/admins', { token: adminToken, body: { fullName: 'X Y', username: 'xy1', login: 'xy1', password: 'Password123', confirmPassword: 'Password123' } }), 403);
  expectStatus('admin POST /orders (customer only)', await api('POST', '/orders', { token: adminToken, body: {} }), 403);
  expectStatus('admin GET /admin/orders', await api('GET', '/admin/orders', { token: adminToken }), 200);

  console.log('\nProduct CRUD by admin, blocked for super admin');
  const categoryId = cats.data.categories[0]._id;
  const payload = {
    name: `API Test Shirt ${Date.now()}`,
    description: 'Created by the automated API test',
    category: categoryId,
    price: 200000,
    oldPrice: 250000,
    sizes: ['M', 'L'],
    colors: [{ name: 'Qora', hex: '#1F1F1F' }],
    variants: [{ size: 'M', color: 'Qora', stock: 3 }, { size: 'L', color: 'Qora', stock: 2 }],
    isFeatured: false,
    isActive: true,
  };
  expectStatus('super admin POST /products', await api('POST', '/products', { token: superToken, body: payload }), 403);
  const created = await api('POST', '/products', { token: adminToken, body: payload });
  expectStatus('admin POST /products', created, 201);
  const product = created.data.product;
  check('discount % and total stock are derived', product.discountPercent === 20 && product.totalStock === 5);
  expectStatus('super admin PUT /products/:id', await api('PUT', `/products/${product._id}`, { token: superToken, body: { price: 1 } }), 403);
  expectStatus('super admin PATCH stock', await api('PATCH', `/products/${product._id}/stock`, { token: superToken, body: { variants: [{ size: 'M', color: 'Qora', stock: 99 }] } }), 403);
  expectStatus('super admin DELETE /products/:id', await api('DELETE', `/products/${product._id}`, { token: superToken }), 403);
  expectStatus('super admin POST /categories', await api('POST', '/categories', { token: superToken, body: { name: 'Nope' } }), 403);
  expectStatus('super admin can READ products', await api('GET', '/admin/products', { token: superToken }), 200);
  const edited = await api('PUT', `/products/${product._id}`, { token: adminToken, body: { price: 180000, oldPrice: 0 } });
  check('admin edits product (price changed, discount cleared)', edited.status === 200 && edited.data.product.price === 180000 && edited.data.product.discountPercent === 0);

  console.log('\nCategory management');
  const cat = await api('POST', '/categories', { token: adminToken, body: { name: `Test Cat ${Date.now()}` } });
  expectStatus('admin creates category', cat, 201);
  expectStatus('admin edits category', await api('PUT', `/categories/${cat.data.category._id}`, { token: adminToken, body: { name: 'Test Cat Renamed', isActive: false } }), 200);
  expectStatus('admin deletes empty category', await api('DELETE', `/categories/${cat.data.category._id}`, { token: adminToken }), 200);
  expectStatus('category with products cannot be deleted', await api('DELETE', `/categories/${categoryId}`, { token: adminToken }), 409);

  console.log('\nCheckout, stock and order workflow');
  const customer = { name: 'Test Mijoz', phone: '+998901112233', address: 'Toshkent sh., Test ko\'chasi 1' };
  const line = (quantity, size = 'M') => ({ productId: product._id, size, color: 'Qora', quantity });
  expectStatus('order above stock is rejected', await api('POST', '/orders', { token: customerToken, body: { customer, items: [line(4)] } }), 409);
  expectStatus('invalid checkout form is rejected', await api('POST', '/orders', { token: customerToken, body: { customer: { name: '', phone: '12', address: '' }, items: [line(1)] } }), 400);
  const order = await api('POST', '/orders', { token: customerToken, body: { customer, items: [{ ...line(2), price: 1 }] } });
  expectStatus('customer places order', order, 201);
  check('order number generated and server-side price used', /^GM-\d+$/.test(order.data.order.orderNumber) && order.data.order.total === 360000);
  let fresh = await api('GET', `/admin/products/${product._id}`, { token: adminToken });
  check('stock reduced 5 -> 3, sold = 2', fresh.data.product.totalStock === 3 && fresh.data.product.soldCount === 2);
  const orderId = order.data.order._id;
  const adminOrders = await api('GET', `/admin/orders?q=${order.data.order.orderNumber}`, { token: adminToken });
  check('order is visible in the admin panel', adminOrders.data.items.length === 1);
  const superOrders = await api('GET', `/admin/orders/${orderId}`, { token: superToken });
  check('order is visible to the super admin', superOrders.status === 200);
  expectStatus('customer sees own order', await api('GET', `/orders/my/${orderId}`, { token: customerToken }), 200);
  expectStatus('another customer cannot see it', await api('GET', `/orders/my/${orderId}`, { token: reg.data.token }), 404);
  expectStatus('super admin cannot change order status', await api('PATCH', `/admin/orders/${orderId}/status`, { token: superToken, body: { status: 'CONFIRMED' } }), 403);
  expectStatus('customer cannot change order status', await api('PATCH', `/admin/orders/${orderId}/status`, { token: customerToken, body: { status: 'CONFIRMED' } }), 403);
  expectStatus('admin confirms order', await api('PATCH', `/admin/orders/${orderId}/status`, { token: adminToken, body: { status: 'CONFIRMED' } }), 200);
  expectStatus('admin marks processing', await api('PATCH', `/admin/orders/${orderId}/status`, { token: adminToken, body: { status: 'PROCESSING' } }), 200);
  expectStatus('status cannot move backwards', await api('PATCH', `/admin/orders/${orderId}/status`, { token: adminToken, body: { status: 'NEW' } }), 400);
  expectStatus('cancel without reason is rejected', await api('PATCH', `/admin/orders/${orderId}/status`, { token: adminToken, body: { status: 'CANCELLED' } }), 400);
  const cancels = await Promise.all([1, 2, 3].map(() => api('PATCH', `/admin/orders/${orderId}/status`, { token: adminToken, body: { status: 'CANCELLED', reason: 'API test cancel' } })));
  check('3 concurrent cancels: exactly one succeeds', cancels.filter((c) => c.status === 200).length === 1, `(${cancels.map((c) => c.status)})`);
  fresh = await api('GET', `/admin/products/${product._id}`, { token: adminToken });
  check('stock restored exactly once (3 -> 5), sold back to 0', fresh.data.product.totalStock === 5 && fresh.data.product.soldCount === 0, `(stock ${fresh.data.product.totalStock}, sold ${fresh.data.product.soldCount})`);
  const order2 = await api('POST', '/orders', { token: customerToken, body: { customer, items: [line(1, 'L')] } });
  for (const status of ['CONFIRMED', 'PROCESSING', 'SHIPPED', 'COMPLETED']) await api('PATCH', `/admin/orders/${order2.data.order._id}/status`, { token: adminToken, body: { status } });
  const done = await api('GET', `/admin/orders/${order2.data.order._id}`, { token: adminToken });
  check('order goes NEW -> COMPLETED with full history', done.data.order.status === 'COMPLETED' && done.data.order.statusHistory.length === 5);
  expectStatus('completed order cannot be cancelled', await api('PATCH', `/admin/orders/${order2.data.order._id}/status`, { token: adminToken, body: { status: 'CANCELLED', reason: 'too late' } }), 409);
  const stock = await api('PATCH', `/products/${product._id}/stock`, { token: adminToken, body: { variants: [{ size: 'M', color: 'Qora', stock: 10 }] } });
  check('admin updates inventory', stock.status === 200 && stock.data.product.totalStock === 11);
  expectStatus('inventory list', await api('GET', '/admin/inventory?filter=low', { token: adminToken }), 200);

  console.log('\nSuper admin: analytics and admin management');
  const analytics = await api('GET', '/analytics?range=90d', { token: superToken });
  expectStatus('analytics', analytics, 200);
  const a = analytics.data;
  const seriesRevenue = a.series.reduce((s, d) => s + d.revenue, 0);
  const categoryRevenue = a.salesByCategory.reduce((s, c) => s + c.revenue, 0);
  const productRevenue = a.productPerformance.reduce((s, p) => s + p.revenue, 0);
  check('revenue = sum of daily series', a.summary.revenue === seriesRevenue, `(${a.summary.revenue} vs ${seriesRevenue})`);
  check('revenue = sum of categories = sum of products', a.summary.revenue === categoryRevenue && a.summary.revenue === productRevenue);
  check('orders = sum of status breakdown', a.summary.orders === a.statusBreakdown.reduce((s, x) => s + x.count, 0));
  check('dashboard is not empty', a.summary.orders > 100 && a.bestSellers.length === 5 && a.lowStock.length > 0 && a.recentActivities.length > 0);
  expectStatus('analytics custom range', await api('GET', '/analytics?range=custom&from=2020-01-01&to=2020-01-31', { token: superToken }), 200);
  expectStatus('analytics invalid custom range', await api('GET', '/analytics?range=custom&from=x', { token: superToken }), 400);
  expectStatus('system overview', await api('GET', '/system', { token: superToken }), 200);

  const newLogin = `tadmin${Date.now()}`;
  const newAdmin = await api('POST', '/admins', { token: superToken, body: { fullName: 'Test Admin', username: newLogin, login: newLogin, password: 'TempPass123', confirmPassword: 'TempPass123', phone: '+998909998877', role: 'SUPER_ADMIN' } });
  expectStatus('super admin creates admin', newAdmin, 201);
  check('created account is ADMIN, credentials returned once, no hash leaked', newAdmin.data.admin.role === 'ADMIN' && newAdmin.data.credentials.password === 'TempPass123' && !JSON.stringify(newAdmin.data).includes('passwordHash'));
  expectStatus('password mismatch is rejected', await api('POST', '/admins', { token: superToken, body: { fullName: 'Bad', username: `${newLogin}b`, login: `${newLogin}b`, password: 'TempPass123', confirmPassword: 'nope' } }), 400);
  let newAdminToken = await login(newLogin, 'TempPass123');
  check('new admin can sign in with the issued credentials', Boolean(newAdminToken));
  expectStatus('new admin can manage products', await api('PUT', `/products/${product._id}`, { token: newAdminToken, body: { isFeatured: true } }), 200);
  const adminId = newAdmin.data.admin.id;
  expectStatus('super admin edits admin', await api('PUT', `/admins/${adminId}`, { token: superToken, body: { fullName: 'Test Admin Edited' } }), 200);
  expectStatus('super admin disables admin', await api('PATCH', `/admins/${adminId}/status`, { token: superToken, body: { isActive: false } }), 200);
  expectStatus('disabled admin token stops working', await api('GET', '/admin/orders', { token: newAdminToken }), 401);
  expectStatus('disabled admin cannot sign in', await api('POST', '/auth/login', { body: { login: newLogin, password: 'TempPass123' } }), 403);
  expectStatus('super admin re-activates admin', await api('PATCH', `/admins/${adminId}/status`, { token: superToken, body: { isActive: true } }), 200);
  const reset = await api('POST', `/admins/${adminId}/reset-password`, { token: superToken, body: {} });
  check('password reset returns a new temporary password', reset.status === 200 && reset.data.credentials.password.length >= 10);
  expectStatus('old password no longer works', await api('POST', '/auth/login', { body: { login: newLogin, password: 'TempPass123' } }), 401);
  newAdminToken = await login(newLogin, reset.data.credentials.password);
  check('new temporary password works', Boolean(newAdminToken));
  const me = await api('GET', '/auth/me', { token: superToken });
  expectStatus('super admin account cannot be edited via admin management', await api('PUT', `/admins/${me.data.user.id}`, { token: superToken, body: { fullName: 'Hacked' } }), 404);
  expectStatus('super admin account cannot be disabled', await api('PATCH', `/admins/${me.data.user.id}/status`, { token: superToken, body: { isActive: false } }), 404);
  const logs = await api('GET', `/admins/activity?admin=${adminId}`, { token: superToken });
  check('activity log recorded the new admin actions, without passwords', logs.data.items.length > 0 && !JSON.stringify(logs.data).includes('TempPass123'));
  await api('PATCH', `/admins/${adminId}/status`, { token: superToken, body: { isActive: false } });

  console.log('\nCleanup');
  expectStatus('admin deletes the test product', await api('DELETE', `/products/${product._id}`, { token: adminToken }), 200);
  expectStatus('deleted product is gone from the store', await api('GET', `/products/${product._id}`), 404);

  console.log(`\n${passed} passed, ${failed} failed\n`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error('Test run crashed:', err);
  process.exit(1);
});
