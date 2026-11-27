const db = require('../models/db');
const { v4: uuid } = require('uuid');
const { logAudit } = require('../utils/audit');

// Orders that count as revenue (money is committed): not pending, not cancelled/returned
const REV = "('CONFIRMED','PROCESSING','SHIPPED','OUT_FOR_DELIVERY','DELIVERED')";

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

// GET /analytics/dashboard  (also /admin/dashboard)
exports.dashboard = async (req, res) => {
  const [[{ totalOrders }]]    = await db.query("SELECT COUNT(*) as totalOrders FROM orders WHERE status != 'CANCELLED'");
  const [[{ totalRevenue }]]   = await db.query(`SELECT COALESCE(SUM(totalAmount),0) as totalRevenue FROM orders WHERE status IN ${REV}`);
  const [[{ totalCustomers }]] = await db.query("SELECT COUNT(*) as totalCustomers FROM users WHERE role = 'CUSTOMER' AND status = 'ACTIVE' AND deletedAt IS NULL");
  const [[{ totalProducts }]]  = await db.query("SELECT COUNT(*) as totalProducts FROM products WHERE status = 'ACTIVE' AND deletedAt IS NULL");
  const [[{ pendingOrders }]]  = await db.query("SELECT COUNT(*) as pendingOrders FROM orders WHERE status = 'PENDING'");
  const [[{ lowStock }]]       = await db.query('SELECT COUNT(*) as lowStock FROM inventory inv JOIN product_variants pv ON pv.id = inv.variantId JOIN products p ON p.id = pv.productId WHERE p.deletedAt IS NULL AND inv.quantity <= inv.lowStockAlert');
  const [[{ todayOrders }]]    = await db.query('SELECT COUNT(*) as todayOrders FROM orders WHERE DATE(createdAt) = CURDATE()');

  const [[{ thisMonth }]] = await db.query(`SELECT COALESCE(SUM(totalAmount),0) as thisMonth FROM orders WHERE status IN ${REV} AND createdAt >= DATE_FORMAT(NOW(), '%Y-%m-01')`);
  const [[{ lastMonth }]] = await db.query(
    `SELECT COALESCE(SUM(totalAmount),0) as lastMonth FROM orders WHERE status IN ${REV}
     AND createdAt >= DATE_SUB(DATE_FORMAT(NOW(), '%Y-%m-01'), INTERVAL 1 MONTH) AND createdAt < DATE_FORMAT(NOW(), '%Y-%m-01')`
  );
  const growth = Number(lastMonth) > 0 ? Math.round(((Number(thisMonth) - Number(lastMonth)) / Number(lastMonth)) * 100) : undefined;

  const [byStatus] = await db.query('SELECT status, COUNT(*) as _count FROM orders GROUP BY status');

  const [revenueByDay] = await db.query(
    `SELECT DATE_FORMAT(createdAt, '%d %b') as date, SUM(totalAmount) as revenue
     FROM orders WHERE status IN ${REV} AND createdAt >= DATE_SUB(CURDATE(), INTERVAL 29 DAY)
     GROUP BY DATE(createdAt), date ORDER BY DATE(createdAt) ASC`
  );

  const [recentOrders] = await db.query(
    `SELECT o.id, o.orderNumber, o.totalAmount, o.status, o.createdAt, u.firstName, u.lastName, u.email
     FROM orders o JOIN users u ON u.id = o.userId ORDER BY o.createdAt DESC LIMIT 5`
  );
  const [monthlyRevenue] = await db.query(
    `SELECT DATE_FORMAT(createdAt, '%Y-%m') as month, SUM(totalAmount) as revenue, COUNT(*) as orders
     FROM orders WHERE status IN ${REV} AND createdAt >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
     GROUP BY month ORDER BY month ASC`
  );

  res.json({
    success: true,
    data: {
      // shape used by the admin dashboard / analytics pages
      revenue:   { total: Number(totalRevenue), thisMonth: Number(thisMonth), growth },
      orders:    { total: totalOrders, today: todayOrders, pending: pendingOrders, byStatus },
      customers: { total: totalCustomers },
      products:  { total: totalProducts, lowStock },
      revenueByDay: revenueByDay.map(r => ({ date: r.date, revenue: Number(r.revenue) })),
      // original fields kept for compatibility
      kpis: { totalOrders, totalRevenue: Number(totalRevenue), totalCustomers, totalProducts, pendingOrders, lowStock },
      recentOrders,
      monthlyRevenue,
    },
  });
};

// GET /analytics/sales  (also /admin/analytics)
exports.analytics = async (req, res) => {
  const { period = '30' } = req.query;
  const days = parseInt(period) || 30;

  const [salesByDay] = await db.query(
    `SELECT DATE(createdAt) as date, SUM(totalAmount) as revenue, COUNT(*) as orders
     FROM orders WHERE status != 'CANCELLED' AND createdAt >= DATE_SUB(NOW(), INTERVAL ? DAY)
     GROUP BY DATE(createdAt) ORDER BY date ASC`, [days]
  );
  const [topProducts] = await db.query(
    `SELECT p.name, p.slug, SUM(oi.quantity) as sold, SUM(oi.totalPrice) as revenue
     FROM order_items oi JOIN products p ON p.id = oi.productId
     JOIN orders o ON o.id = oi.orderId WHERE o.status != 'CANCELLED' AND o.createdAt >= DATE_SUB(NOW(), INTERVAL ? DAY)
     GROUP BY oi.productId ORDER BY sold DESC LIMIT 10`, [days]
  );
  const [topCategories] = await db.query(
    `SELECT c.name, SUM(oi.quantity) as sold
     FROM order_items oi JOIN product_categories pc ON pc.productId = oi.productId
     JOIN categories c ON c.id = pc.categoryId AND pc.isPrimary = 1
     JOIN orders o ON o.id = oi.orderId WHERE o.status != 'CANCELLED'
     GROUP BY c.id ORDER BY sold DESC LIMIT 5`
  );
  res.json({ success: true, data: { salesByDay, topProducts, topCategories } });
};

// GET /analytics/revenue?from=YYYY-MM-DD&to=YYYY-MM-DD&days=30&groupBy=day|month
exports.revenue = async (req, res) => {
  const { from, to, groupBy } = req.query;
  const days = Math.min(Math.max(parseInt(req.query.days) || 30, 1), 730);
  const fmt = groupBy === 'month' ? '%Y-%m' : '%Y-%m-%d';

  let start, end;
  if (isDate(from) && isDate(to)) { start = from; end = to; }
  else {
    const [[r]] = await db.query('SELECT DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL ? DAY), "%Y-%m-%d") as s, DATE_FORMAT(CURDATE(), "%Y-%m-%d") as e', [days - 1]);
    start = r.s; end = r.e;
  }

  const [rows] = await db.query(
    `SELECT DATE_FORMAT(createdAt, ?) as period,
            COALESCE(SUM(CASE WHEN status IN ${REV} THEN totalAmount ELSE 0 END), 0) as revenue,
            SUM(status != 'CANCELLED') as orders
     FROM orders WHERE createdAt >= ? AND createdAt < DATE_ADD(?, INTERVAL 1 DAY)
     GROUP BY period ORDER BY period ASC`,
    [fmt, start, end]
  );
  res.json({ success: true, data: rows.map(r => ({ period: r.period, revenue: Number(r.revenue), orders: Number(r.orders) })) });
};

// GET /analytics/inventory
exports.inventory = async (req, res) => {
  const [rows] = await db.query(
    `SELECT inv.id, inv.variantId, inv.quantity, inv.reservedQuantity, inv.lowStockAlert,
            pv.sku, pv.name as variantName, p.id as productId, p.name as productName,
            (SELECT url FROM product_images WHERE productId = p.id AND isPrimary = 1 LIMIT 1) as imageUrl
     FROM inventory inv
     JOIN product_variants pv ON pv.id = inv.variantId
     JOIN products p ON p.id = pv.productId
     WHERE p.deletedAt IS NULL
     ORDER BY inv.quantity ASC, p.name ASC LIMIT 3000`
  );
  const items = rows.map(r => ({
    id: r.id, variantId: r.variantId, quantity: r.quantity, reservedQuantity: r.reservedQuantity, lowStockAlert: r.lowStockAlert,
    variant: { id: r.variantId, sku: r.sku, name: r.variantName, product: { id: r.productId, name: r.productName, images: r.imageUrl ? [{ url: r.imageUrl }] : [] } },
  }));
  const outOfStock = items.filter(i => i.quantity <= 0).length;
  const lowStock   = items.filter(i => i.quantity > 0 && i.quantity <= i.lowStockAlert).length;
  res.json({ success: true, data: { items, summary: { total: items.length, lowStock, outOfStock } } });
};

// PATCH /products/inventory/:variantId   body: { quantity, reason }
exports.updateInventory = async (req, res) => {
  const quantity = Number(req.body.quantity);
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
  if (!Number.isInteger(quantity) || quantity < 0) return res.status(400).json({ success: false, message: 'Quantity must be a whole number, 0 or more' });
  if (!reason) return res.status(400).json({ success: false, message: 'A reason is required' });

  const [rows] = await db.query('SELECT id, quantity FROM inventory WHERE variantId = ?', [req.params.variantId]);
  if (!rows.length) return res.status(404).json({ success: false, message: 'Inventory record not found' });

  const inv = rows[0];
  await db.query('UPDATE inventory SET quantity = ?, updatedAt = NOW() WHERE id = ?', [quantity, inv.id]);
  try {
    await db.query(
      'INSERT INTO inventory_movements (id, inventoryId, type, quantity, reason, createdBy, createdAt) VALUES (?,?,?,?,?,?,NOW())',
      [uuid(), inv.id, 'ADJUSTMENT', quantity - inv.quantity, reason.slice(0, 190), req.user.id]
    );
  } catch (e) { console.warn('inventory movement not recorded:', e.message); }
  await logAudit(req, 'UPDATE', 'inventory', req.params.variantId, `Stock changed ${inv.quantity} -> ${quantity} (${reason})`);
  res.json({ success: true, message: 'Inventory updated' });
};

// GET /audit-logs?page&limit&action&resource
const AUDIT_ACTIONS = ['CREATE', 'UPDATE', 'DELETE', 'LOGIN', 'LOGOUT', 'LOGIN_FAILED', 'EXPORT', 'IMPORT', 'APPROVE', 'REJECT', 'BLOCK', 'UNBLOCK'];
exports.auditLogs = async (req, res) => {
  const page  = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 25, 1), 5000);
  const { action, resource } = req.query;
  let where = '1=1';
  const params = [];
  if (action && AUDIT_ACTIONS.includes(action)) { where += ' AND a.action = ?'; params.push(action); }
  if (resource) { where += ' AND a.resource LIKE ?'; params.push(`%${resource}%`); }
  try {
    const [[{ total }]] = await db.query(`SELECT COUNT(*) as total FROM audit_logs a WHERE ${where}`, params);
    const [rows] = await db.query(
      `SELECT a.id, a.action, a.resource, a.resourceId, a.description, a.ipAddress, a.createdAt,
              u.firstName, u.lastName, u.role
       FROM audit_logs a LEFT JOIN users u ON u.id = a.userId
       WHERE ${where} ORDER BY a.createdAt DESC LIMIT ? OFFSET ?`,
      [...params, limit, (page - 1) * limit]
    );
    res.json({
      success: true,
      data: rows.map(r => ({
        id: r.id, action: r.action, resource: r.resource, resourceId: r.resourceId, description: r.description,
        ipAddress: r.ipAddress, createdAt: r.createdAt,
        user: r.firstName ? { firstName: r.firstName, lastName: r.lastName, role: r.role } : null,
      })),
      meta: { total, page, limit },
    });
  } catch (e) {
    if (e.code === 'ER_NO_SUCH_TABLE') return res.json({ success: true, data: [], meta: { total: 0, page, limit } });
    throw e;
  }
};

// ── Settings (stored in the `settings` table) ───────────────────────────────
const SETTING_DEFAULTS = {
  site_name: 'My Baby', site_tagline: 'The New Born Baby Shop',
  support_email: '', support_phone: '',
  free_shipping_threshold: 499, return_window_days: 7, tax_rate: 18, currency: 'INR',
  seo_meta_title: '', seo_meta_description: '', google_analytics_id: '',
};
const NUMERIC_SETTINGS = ['free_shipping_threshold', 'return_window_days', 'tax_rate'];

// GET /admin/settings
exports.getSettings = async (req, res) => {
  const out = { ...SETTING_DEFAULTS };
  try {
    const [rows] = await db.query('SELECT `key`, value FROM settings WHERE `key` IN (?)', [Object.keys(SETTING_DEFAULTS)]);
    for (const r of rows) {
      try { out[r.key] = typeof r.value === 'string' ? JSON.parse(r.value) : r.value; } catch { out[r.key] = r.value; }
    }
  } catch (e) { if (e.code !== 'ER_NO_SUCH_TABLE') throw e; }
  res.json({ success: true, data: out });
};

// PUT /admin/settings   body: { key: value, ... }  (unknown keys are ignored)
exports.saveSettings = async (req, res) => {
  const body = req.body || {};
  const saved = [];
  for (const key of Object.keys(SETTING_DEFAULTS)) {
    if (!(key in body)) continue;
    let value = body[key];
    if (NUMERIC_SETTINGS.includes(key)) {
      value = Number(value);
      if (!Number.isFinite(value) || value < 0) return res.status(400).json({ success: false, message: `${key} must be a number, 0 or more` });
    } else {
      value = String(value ?? '').trim().slice(0, 500);
    }
    await db.query(
      'INSERT INTO settings (id, `key`, value, `group`, isPublic, updatedAt) VALUES (?,?,?,?,0,NOW()) ON DUPLICATE KEY UPDATE value = VALUES(value), updatedAt = NOW()',
      [uuid(), key, JSON.stringify(value), key.startsWith('seo_') || key === 'google_analytics_id' ? 'seo' : 'general']
    );
    saved.push(key);
  }
  await logAudit(req, 'UPDATE', 'settings', null, `Settings updated: ${saved.join(', ') || 'none'}`);
  res.json({ success: true, message: 'Settings saved', data: { saved } });
};
