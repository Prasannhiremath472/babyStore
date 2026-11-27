const router = require('express').Router();
const db     = require('../models/db');
const { v4: uuid } = require('uuid');
const { authenticate, isAdmin } = require('../middleware/auth');
const { logAudit } = require('../utils/audit');

const BANNER_TYPES = ['HERO', 'PROMOTIONAL', 'CATEGORY', 'MOBILE_HERO', 'SIDEBAR'];

// Public: active banners only
router.get('/', async (req, res) => {
  const { type } = req.query;
  let where = 'isActive = 1';
  const params = [];
  if (type) { where += ' AND type = ?'; params.push(type); }
  const [rows] = await db.query(`SELECT * FROM banners WHERE ${where} ORDER BY sortOrder ASC`, params);
  res.json({ success: true, data: rows });
});

// Admin: every banner, including inactive ones
router.get('/admin', authenticate, isAdmin, async (req, res) => {
  const [rows] = await db.query('SELECT * FROM banners ORDER BY sortOrder ASC, createdAt DESC');
  res.json({ success: true, data: rows });
});

router.post('/', authenticate, isAdmin, async (req, res) => {
  const { subtitle, link, sortOrder } = req.body;
  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  const image = typeof req.body.image === 'string' ? req.body.image.trim() : '';
  const type = BANNER_TYPES.includes(req.body.type) ? req.body.type : 'HERO';
  if (!title || !image) return res.status(400).json({ success: false, message: 'Title and image URL are required' });
  const id = uuid();
  await db.query('INSERT INTO banners (id, title, subtitle, image, link, type, isActive, sortOrder, createdAt, updatedAt) VALUES (?,?,?,?,?,?,1,?,NOW(),NOW())',
    [id, title, subtitle || null, image, link || null, type, Number(sortOrder) || 0]);
  await logAudit(req, 'CREATE', 'banner', id, `Created banner "${title}"`);
  res.status(201).json({ success: true, data: { id } });
});

// Toggle active / edit
router.patch('/:id', authenticate, isAdmin, async (req, res) => {
  const { isActive, title, subtitle, link, sortOrder } = req.body;
  const [rows] = await db.query('SELECT title FROM banners WHERE id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ success: false, message: 'Banner not found' });
  await db.query(
    'UPDATE banners SET isActive = COALESCE(?, isActive), title = COALESCE(?, title), subtitle = COALESCE(?, subtitle), link = COALESCE(?, link), sortOrder = COALESCE(?, sortOrder), updatedAt = NOW() WHERE id = ?',
    [isActive === undefined ? null : (isActive ? 1 : 0), title ?? null, subtitle ?? null, link ?? null, sortOrder === undefined ? null : Number(sortOrder) || 0, req.params.id]
  );
  await logAudit(req, 'UPDATE', 'banner', req.params.id, `Updated banner "${rows[0].title}"`);
  res.json({ success: true, message: 'Banner updated' });
});

router.delete('/:id', authenticate, isAdmin, async (req, res) => {
  const [rows] = await db.query('SELECT title FROM banners WHERE id = ?', [req.params.id]);
  if (!rows.length) return res.status(404).json({ success: false, message: 'Banner not found' });
  await db.query('DELETE FROM banners WHERE id = ?', [req.params.id]);
  await logAudit(req, 'DELETE', 'banner', req.params.id, `Deleted banner "${rows[0].title}"`);
  res.json({ success: true });
});

module.exports = router;
