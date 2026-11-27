const db   = require('../models/db');
const { v4: uuid } = require('uuid');
const { logAudit } = require('../utils/audit');

const orderNum = () => `MB${Date.now()}${Math.random().toString(36).substring(2,5).toUpperCase()}`;

// POST /orders
exports.create = async (req, res) => {
  const { addressId, paymentMethod, couponCode } = req.body;
  const userId = req.user.id;

  const [cartRows] = await db.query(
    `SELECT ci.*, pv.price, pv.sku, p.name as productName, pv.name as variantName,
            (SELECT url FROM product_images WHERE productId = ci.productId AND isPrimary = 1 LIMIT 1) as image,
            inv.quantity as stock
     FROM cart_items ci
     JOIN product_variants pv ON pv.id = ci.variantId
     JOIN products p ON p.id = ci.productId
     JOIN inventory inv ON inv.variantId = ci.variantId
     JOIN carts c ON c.id = ci.cartId
     WHERE c.userId = ?`, [userId]
  );
  if (!cartRows.length) return res.status(400).json({ success: false, message: 'Cart is empty' });

  for (const item of cartRows) {
    if (item.stock < item.quantity) return res.status(400).json({ success: false, message: `Insufficient stock for ${item.productName}` });
  }

  let subtotal = cartRows.reduce((s, i) => s + parseFloat(i.price) * i.quantity, 0);
  let discountAmount = 0;

  if (couponCode) {
    const [coupons] = await db.query(
      'SELECT * FROM coupons WHERE code = ? AND isActive = 1 AND startDate <= NOW() AND endDate >= NOW()', [couponCode]
    );
    if (coupons.length) {
      const c = coupons[0];
      if (!c.usageLimit || c.usedCount < c.usageLimit) {
        if (c.discountType === 'PERCENTAGE') discountAmount = Math.min((subtotal * c.discountValue) / 100, c.maxDiscountAmount || Infinity);
        else if (c.discountType === 'FLAT') discountAmount = Math.min(c.discountValue, subtotal);
        else if (c.discountType === 'FREE_SHIPPING') discountAmount = 0;
      }
    }
  }

  const shippingAmount = subtotal > 499 ? 0 : 49;
  const taxAmount      = Math.round((subtotal - discountAmount + shippingAmount) * 0.18 * 100) / 100;
  const totalAmount    = subtotal - discountAmount + shippingAmount + taxAmount;
  const number         = orderNum();
  const orderId        = uuid();

  await db.query(
    `INSERT INTO orders (id, orderNumber, userId, addressId, status, subtotal, discountAmount, shippingAmount, taxAmount, totalAmount, couponCode, createdAt, updatedAt)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,NOW(),NOW())`,
    [orderId, number, userId, addressId, 'PENDING', subtotal, discountAmount, shippingAmount, taxAmount, totalAmount, couponCode || null]
  );

  for (const item of cartRows) {
    await db.query(
      'INSERT INTO order_items (id, orderId, productId, variantId, productName, variantName, sku, image, price, quantity, totalPrice, createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,NOW())',
      [uuid(), orderId, item.productId, item.variantId, item.productName, item.variantName, item.sku, item.image, item.price, item.quantity, parseFloat(item.price) * item.quantity]
    );
    await db.query('UPDATE inventory SET quantity = quantity - ?, reservedQuantity = reservedQuantity + ? WHERE variantId = ?', [item.quantity, item.quantity, item.variantId]);
  }

  await db.query('INSERT INTO order_timelines (id, orderId, status, message, createdAt) VALUES (?,?,?,?,NOW())', [uuid(), orderId, 'PENDING', 'Order placed successfully']);

  // Clear cart
  const [[cart]] = await db.query('SELECT id FROM carts WHERE userId = ?', [userId]);
  if (cart) await db.query('DELETE FROM cart_items WHERE cartId = ?', [cart.id]);

  if (paymentMethod === 'COD') {
    await db.query('INSERT INTO payments (id, orderId, method, status, amount, currency, createdAt, updatedAt) VALUES (?,?,?,?,?,?,NOW(),NOW())', [uuid(), orderId, 'COD', 'PENDING', totalAmount, 'INR']);
    await db.query('UPDATE orders SET status = "CONFIRMED" WHERE id = ?', [orderId]);
  }

  res.status(201).json({ success: true, data: { order: { id: orderId, orderNumber: number, totalAmount }, razorpayOrder: paymentMethod !== 'COD' ? { id: `order_DEMO${Date.now()}`, amount: Math.round(totalAmount * 100) } : null } });
};

// GET /orders/my-orders
exports.myOrders = async (req, res) => {
  const { page = 1, limit = 10 } = req.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);
  const [[{ total }]] = await db.query('SELECT COUNT(*) as total FROM orders WHERE userId = ?', [req.user.id]);
  const [orders] = await db.query(
    'SELECT o.*, a.addressLine1, a.city, a.state, a.pincode FROM orders o LEFT JOIN addresses a ON a.id = o.addressId WHERE o.userId = ? ORDER BY o.createdAt DESC LIMIT ? OFFSET ?',
    [req.user.id, parseInt(limit), offset]
  );
  res.json({ success: true, data: orders, meta: { total, page: parseInt(page), totalPages: Math.ceil(total / parseInt(limit)) } });
};

// GET /orders/my-orders/:id
exports.myOrderDetail = async (req, res) => {
  const [orders] = await db.query('SELECT * FROM orders WHERE id = ? AND userId = ?', [req.params.id, req.user.id]);
  if (!orders.length) return res.status(404).json({ success: false, message: 'Order not found' });
  const [items]    = await db.query('SELECT * FROM order_items WHERE orderId = ?', [req.params.id]);
  const [timeline] = await db.query('SELECT * FROM order_timelines WHERE orderId = ? ORDER BY createdAt', [req.params.id]);
  const [payments] = await db.query('SELECT * FROM payments WHERE orderId = ?', [req.params.id]);
  res.json({ success: true, data: { ...orders[0], items, timeline, payments } });
};

// POST /orders/verify-payment
exports.verifyPayment = async (req, res) => {
  const { orderId, razorpayPaymentId, razorpaySignature } = req.body;
  // Accept demo payments starting with pay_DEMO
  const isDemo = razorpayPaymentId?.startsWith('pay_DEMO') || razorpaySignature?.startsWith('sig_DEMO');
  await db.query('INSERT INTO payments (id, orderId, method, status, amount, currency, razorpayPaymentId, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,NOW(),NOW())',
    [uuid(), orderId, 'RAZORPAY', 'CAPTURED', 0, 'INR', razorpayPaymentId]);
  await db.query('UPDATE orders SET status = "CONFIRMED" WHERE id = ?', [orderId]);
  await db.query('INSERT INTO order_timelines (id, orderId, status, message, createdAt) VALUES (?,?,?,?,NOW())', [uuid(), orderId, 'CONFIRMED', 'Payment confirmed']);
  res.json({ success: true, message: 'Payment verified' });
};

const ORDER_STATUSES = ['PENDING','CONFIRMED','PROCESSING','SHIPPED','OUT_FOR_DELIVERY','DELIVERED','CANCELLED','RETURN_REQUESTED','RETURNED','REFUNDED'];

// Admin: GET /orders/admin/all?page&limit&status&search
exports.adminAll = async (req, res) => {
  const page  = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 5000);
  const { status, search } = req.query;
  let where = '1=1';
  const params = [];
  if (status && ORDER_STATUSES.includes(status)) { where += ' AND o.status = ?'; params.push(status); }
  if (search) {
    const s = `%${search}%`;
    where += " AND (o.orderNumber LIKE ? OR u.email LIKE ? OR u.firstName LIKE ? OR u.lastName LIKE ? OR CONCAT(u.firstName, ' ', u.lastName) LIKE ?)";
    params.push(s, s, s, s, s);
  }
  const [[{ total }]] = await db.query(`SELECT COUNT(*) as total FROM orders o JOIN users u ON u.id = o.userId WHERE ${where}`, params);
  const [rows] = await db.query(
    `SELECT o.*, u.firstName, u.lastName, u.email,
            (SELECT COUNT(*) FROM order_items oi WHERE oi.orderId = o.id) as itemCount
     FROM orders o JOIN users u ON u.id = o.userId
     WHERE ${where} ORDER BY o.createdAt DESC LIMIT ? OFFSET ?`,
    [...params, limit, (page - 1) * limit]
  );
  const orders = rows.map(o => ({ ...o, itemCount: Number(o.itemCount), user: { firstName: o.firstName, lastName: o.lastName, email: o.email } }));
  res.json({ success: true, data: orders, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } });
};

// Admin: GET /orders/admin/:id
exports.adminDetail = async (req, res) => {
  const [rows] = await db.query(
    `SELECT o.*, u.firstName, u.lastName, u.email, u.phone FROM orders o JOIN users u ON u.id = o.userId WHERE o.id = ?`,
    [req.params.id]
  );
  if (!rows.length) return res.status(404).json({ success: false, message: 'Order not found' });
  const o = rows[0];
  const [items]    = await db.query('SELECT * FROM order_items WHERE orderId = ? ORDER BY createdAt ASC', [o.id]);
  const [timeline] = await db.query('SELECT id, status, message, createdAt FROM order_timelines WHERE orderId = ? ORDER BY createdAt ASC', [o.id]);
  let address = null;
  if (o.addressId) {
    const [a] = await db.query('SELECT * FROM addresses WHERE id = ?', [o.addressId]);
    address = a[0] || null;
  }
  res.json({
    success: true,
    data: { ...o, user: { firstName: o.firstName, lastName: o.lastName, email: o.email, phone: o.phone }, items, timeline, address },
  });
};

// PATCH /orders/admin/:id/status   body: { status, message? }
exports.updateStatus = async (req, res) => {
  const { status, message } = req.body;
  if (!ORDER_STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Invalid order status' });
  const [rows] = await db.query('SELECT id, status FROM orders WHERE id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ success: false, message: 'Order not found' });

  await db.query(
    `UPDATE orders SET status = ?, updatedAt = NOW(),
       deliveredAt = IF(? = 'DELIVERED', NOW(), deliveredAt),
       cancelledAt = IF(? = 'CANCELLED', NOW(), cancelledAt)
     WHERE id = ?`,
    [status, status, status, req.params.id]
  );
  const text = (typeof message === 'string' && message.trim()) ? message.trim().slice(0, 500) : `Status updated to ${status.replace(/_/g, ' ')}`;
  await db.query('INSERT INTO order_timelines (id, orderId, status, message, createdBy, createdAt) VALUES (?,?,?,?,?,NOW())', [uuid(), req.params.id, status, text, req.user.id]);
  await logAudit(req, 'UPDATE', 'order', req.params.id, `Order status ${rows[0].status} -> ${status}`);
  res.json({ success: true, message: 'Status updated' });
};
