const router = require('express').Router();
const db     = require('../models/db');
const { v4: uuid } = require('uuid');
const { authenticate, isAdmin } = require('../middleware/auth');
const { logAudit } = require('../utils/audit');

const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

router.get('/', async (req, res) => {
  const [rows] = await db.query(
    `SELECT b.*, (SELECT COUNT(*) FROM products p WHERE p.brandId = b.id AND p.deletedAt IS NULL) as productCount
     FROM brands b WHERE b.isActive = 1 AND b.deletedAt IS NULL ORDER BY b.sortOrder ASC, b.name ASC`
  );
  res.json({ success: true, data: rows });
});

router.post('/', authenticate, isAdmin, async (req, res) => {
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  const { description, website, isFeatured } = req.body;
  if (!name) return res.status(400).json({ success: false, message: 'Brand name is required' });
  const slugVal = slugify(name);
  if (!slugVal) return res.status(400).json({ success: false, message: 'Brand name must contain letters or numbers' });
  const [dup] = await db.query('SELECT id FROM brands WHERE slug = ? AND deletedAt IS NULL', [slugVal]);
  if (dup.length) return res.status(409).json({ success: false, message: `Brand "${name}" already exists` });
  const id = uuid();
  await db.query('INSERT INTO brands (id, name, slug, description, website, isFeatured, isActive, createdAt, updatedAt) VALUES (?,?,?,?,?,?,1,NOW(),NOW())',
    [id, name, slugVal, description || null, website || null, isFeatured ? 1 : 0]);
  await logAudit(req, 'CREATE', 'brand', id, `Created brand "${name}"`);
  res.status(201).json({ success: true, data: { id, name, slug: slugVal } });
});

router.put('/:id', authenticate, isAdmin, async (req, res) => {
  const [rows] = await db.query('SELECT id, name FROM brands WHERE id = ? AND deletedAt IS NULL', [req.params.id]);
  if (!rows.length) return res.status(404).json({ success: false, message: 'Brand not found' });
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : rows[0].name;
  if (!name) return res.status(400).json({ success: false, message: 'Brand name is required' });
  const { description, website, isFeatured } = req.body;
  await db.query(
    'UPDATE brands SET name = ?, description = ?, website = ?, isFeatured = COALESCE(?, isFeatured), updatedAt = NOW() WHERE id = ?',
    [name, description ?? null, website ?? null, isFeatured === undefined ? null : (isFeatured ? 1 : 0), req.params.id]
  );
  await logAudit(req, 'UPDATE', 'brand', req.params.id, `Updated brand "${name}"`);
  res.json({ success: true, message: 'Brand updated' });
});

router.delete('/:id', authenticate, isAdmin, async (req, res) => {
  const [rows] = await db.query('SELECT name FROM brands WHERE id = ? AND deletedAt IS NULL', [req.params.id]);
  if (!rows.length) return res.status(404).json({ success: false, message: 'Brand not found' });
  await db.query('UPDATE brands SET deletedAt = NOW() WHERE id = ?', [req.params.id]);
  await logAudit(req, 'DELETE', 'brand', req.params.id, `Deleted brand "${rows[0].name}"`);
  res.json({ success: true, message: 'Brand deleted' });
});

module.exports = router;
