const router = require('express').Router();
const db     = require('../models/db');
const { v4: uuid } = require('uuid');
const { authenticate, isAdmin } = require('../middleware/auth');
const { logAudit } = require('../utils/audit');

const DISCOUNT_TYPES = ['PERCENTAGE', 'FLAT', 'FREE_SHIPPING'];

router.post('/validate', authenticate, async (req, res) => {
  const { code, subtotal } = req.body;
  const [rows] = await db.query('SELECT * FROM coupons WHERE code = ? AND isActive = 1 AND startDate <= NOW() AND endDate >= NOW() AND deletedAt IS NULL', [code]);
  if (!rows.length) return res.status(404).json({ success: false, message: 'Invalid or expired coupon' });
  const c = rows[0];
  if (c.usageLimit && c.usedCount >= c.usageLimit) return res.status(400).json({ success: false, message: 'Coupon usage limit reached' });
  if (c.minOrderAmount && subtotal < c.minOrderAmount) return res.status(400).json({ success: false, message: `Minimum order ₹${c.minOrderAmount} required` });
  let discount = 0;
  if (c.discountType === 'PERCENTAGE') discount = Math.min((subtotal * c.discountValue) / 100, c.maxDiscountAmount || Infinity);
  else if (c.discountType === 'FLAT') discount = Math.min(c.discountValue, subtotal);
  else if (c.discountType === 'FREE_SHIPPING') discount = 49;
  res.json({ success: true, data: { code: c.code, discount: Math.round(discount), description: c.description } });
});

// Admin list
router.get('/', authenticate, isAdmin, async (req, res) => {
  const [rows] = await db.query('SELECT * FROM coupons WHERE deletedAt IS NULL ORDER BY createdAt DESC');
  res.json({ success: true, data: rows });
});

router.post('/', authenticate, isAdmin, async (req, res) => {
  const code = typeof req.body.code === 'string' ? req.body.code.trim().toUpperCase() : '';
  const { description, discountType, discountValue, minOrderAmount, maxDiscountAmount, usageLimit, perUserLimit } = req.body;
  if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return res.status(400).json({ success: false, message: 'Code must be 3-30 letters, numbers, - or _' });
  if (!DISCOUNT_TYPES.includes(discountType)) return res.status(400).json({ success: false, message: 'Invalid discount type' });
  const value = Number(discountValue);
  if (!Number.isFinite(value) || value < 0 || (discountType === 'PERCENTAGE' && value > 100)) {
    return res.status(400).json({ success: false, message: discountType === 'PERCENTAGE' ? 'Percentage must be between 0 and 100' : 'Discount value must be 0 or more' });
  }
  const start = new Date(req.body.startDate), end = new Date(req.body.endDate);
  if (isNaN(start) || isNaN(end)) return res.status(400).json({ success: false, message: 'Valid start and end dates are required' });
  if (end < start) return res.status(400).json({ success: false, message: 'End date must be after the start date' });
  // The date inputs give a day; make the coupon valid through the end of that day
  end.setUTCHours(23, 59, 59, 0);

  const [dup] = await db.query('SELECT id FROM coupons WHERE code = ? AND deletedAt IS NULL', [code]);
  if (dup.length) return res.status(409).json({ success: false, message: `Coupon "${code}" already exists` });

  const id = uuid();
  await db.query(
    "INSERT INTO coupons (id, code, description, discountType, discountValue, minOrderAmount, maxDiscountAmount, usageLimit, perUserLimit, isActive, startDate, endDate, applicableCategories, applicableProducts, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?,?,1,?,?,'[]','[]',NOW(),NOW())",
    [id, code, description || null, discountType, value, Number(minOrderAmount) || null, Number(maxDiscountAmount) || null, Number(usageLimit) || null, Number(perUserLimit) || 1, start, end]
  );
  await logAudit(req, 'CREATE', 'coupon', id, `Created coupon ${code}`);
  res.status(201).json({ success: true, data: { id } });
});

// Enable / disable
router.patch('/:id', authenticate, isAdmin, async (req, res) => {
  const [rows] = await db.query('SELECT code FROM coupons WHERE id = ? AND deletedAt IS NULL', [req.params.id]);
  if (!rows.length) return res.status(404).json({ success: false, message: 'Coupon not found' });
  if (req.body.isActive === undefined) return res.status(400).json({ success: false, message: 'isActive is required' });
  await db.query('UPDATE coupons SET isActive = ?, updatedAt = NOW() WHERE id = ?', [req.body.isActive ? 1 : 0, req.params.id]);
  await logAudit(req, 'UPDATE', 'coupon', req.params.id, `${req.body.isActive ? 'Enabled' : 'Disabled'} coupon ${rows[0].code}`);
  res.json({ success: true, message: 'Coupon updated' });
});

router.delete('/:id', authenticate, isAdmin, async (req, res) => {
  const [rows] = await db.query('SELECT code FROM coupons WHERE id = ? AND deletedAt IS NULL', [req.params.id]);
  if (!rows.length) return res.status(404).json({ success: false, message: 'Coupon not found' });
  await db.query('UPDATE coupons SET deletedAt = NOW(), isActive = 0 WHERE id = ?', [req.params.id]);
  await logAudit(req, 'DELETE', 'coupon', req.params.id, `Deleted coupon ${rows[0].code}`);
  res.json({ success: true, message: 'Coupon deleted' });
});

module.exports = router;
