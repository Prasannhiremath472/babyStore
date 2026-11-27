const router = require('express').Router();
const db     = require('../models/db');
const { v4: uuid } = require('uuid');
const { authenticate, isAdmin } = require('../middleware/auth');
const { logAudit } = require('../utils/audit');

router.get('/product/:productId', async (req, res) => {
  const [rows] = await db.query(
    'SELECT r.*, u.firstName, u.lastName FROM reviews r JOIN users u ON u.id = r.userId WHERE r.productId = ? AND r.status = "APPROVED" ORDER BY r.createdAt DESC LIMIT 20',
    [req.params.productId]
  );
  res.json({ success: true, data: rows });
});

router.post('/', authenticate, async (req, res) => {
  const { productId, rating, title, body } = req.body;
  const [existing] = await db.query('SELECT id FROM reviews WHERE productId = ? AND userId = ?', [productId, req.user.id]);
  if (existing.length) return res.status(409).json({ success: false, message: 'Already reviewed' });
  const id = uuid();
  await db.query('INSERT INTO reviews (id, productId, userId, rating, title, body, status, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,NOW(),NOW())',
    [id, productId, req.user.id, rating, title || null, body || null, 'PENDING']);
  res.status(201).json({ success: true, message: 'Review submitted for approval' });
});

// Admin: reviews waiting for moderation
router.get('/admin/pending', authenticate, isAdmin, async (req, res) => {
  const page  = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);
  const [[{ total }]] = await db.query("SELECT COUNT(*) as total FROM reviews WHERE status = 'PENDING'");
  const [rows] = await db.query(
    `SELECT r.id, r.rating, r.title, r.body, r.isVerifiedPurchase, r.createdAt,
            p.name as productName, u.firstName, u.lastName, u.email,
            (SELECT url FROM product_images WHERE productId = p.id AND isPrimary = 1 LIMIT 1) as imageUrl
     FROM reviews r JOIN products p ON p.id = r.productId JOIN users u ON u.id = r.userId
     WHERE r.status = 'PENDING' ORDER BY r.createdAt DESC LIMIT ? OFFSET ?`,
    [limit, (page - 1) * limit]
  );
  res.json({
    success: true,
    data: rows.map(r => ({
      id: r.id, rating: r.rating, title: r.title, body: r.body, isVerifiedPurchase: !!r.isVerifiedPurchase, createdAt: r.createdAt,
      product: { name: r.productName, images: r.imageUrl ? [{ url: r.imageUrl }] : [] },
      user: { firstName: r.firstName, lastName: r.lastName, email: r.email },
    })),
    meta: { total, page, limit },
  });
});

const moderate = (status, action) => async (req, res) => {
  const [rows] = await db.query('SELECT id FROM reviews WHERE id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ success: false, message: 'Review not found' });
  await db.query('UPDATE reviews SET status = ?, updatedAt = NOW() WHERE id = ?', [status, req.params.id]);
  await logAudit(req, action, 'review', req.params.id, `${action === 'APPROVE' ? 'Approved' : 'Rejected'} a review`);
  res.json({ success: true });
};
router.patch('/admin/:id/approve', authenticate, isAdmin, moderate('APPROVED', 'APPROVE'));
router.patch('/admin/:id/reject',  authenticate, isAdmin, moderate('REJECTED', 'REJECT'));
// Original path kept for compatibility
router.patch('/:id/approve',       authenticate, isAdmin, moderate('APPROVED', 'APPROVE'));

module.exports = router;
