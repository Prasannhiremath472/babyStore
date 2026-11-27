const db   = require('../models/db');
const { v4: uuid } = require('uuid');
const { logAudit } = require('../utils/audit');

exports.list = async (req, res) => {
  const [rows] = await db.query(
    `SELECT c.*, COUNT(pc.productId) as productCount
     FROM categories c
     LEFT JOIN product_categories pc ON pc.categoryId = c.id
     WHERE c.isActive = 1 AND c.deletedAt IS NULL
     GROUP BY c.id ORDER BY c.sortOrder ASC`
  );
  res.json({ success: true, data: rows });
};

exports.getBySlug = async (req, res) => {
  const [rows] = await db.query('SELECT * FROM categories WHERE slug = ? AND isActive = 1', [req.params.slug]);
  if (!rows.length) return res.status(404).json({ success: false, message: 'Category not found' });
  res.json({ success: true, data: rows[0] });
};

exports.create = async (req, res) => {
  const { description, icon, parentId, sortOrder, isFeatured } = req.body;
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
  if (!name) return res.status(400).json({ success: false, message: 'Category name is required' });
  const slugVal = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!slugVal) return res.status(400).json({ success: false, message: 'Category name must contain letters or numbers' });
  const [existing] = await db.query('SELECT id FROM categories WHERE slug = ? AND deletedAt IS NULL', [slugVal]);
  if (existing.length) return res.status(409).json({ success: false, message: `Category "${name}" already exists` });
  const id = uuid();
  await db.query('INSERT INTO categories (id, name, slug, description, icon, parentId, sortOrder, isFeatured, isActive, createdAt, updatedAt) VALUES (?,?,?,?,?,?,?,?,1,NOW(),NOW())',
    [id, name, slugVal, description || null, icon || null, parentId || null, sortOrder || 0, isFeatured ? 1 : 0]);
  await logAudit(req, 'CREATE', 'category', id, `Created category "${name}"`);
  res.status(201).json({ success: true, data: { id, name, slug: slugVal } });
};

exports.update = async (req, res) => {
  const [rows] = await db.query('SELECT id, name FROM categories WHERE id = ? AND deletedAt IS NULL', [req.params.id]);
  if (!rows.length) return res.status(404).json({ success: false, message: 'Category not found' });
  const { description, icon, sortOrder, isFeatured, isActive } = req.body;
  const name = typeof req.body.name === 'string' ? req.body.name.trim() : null;
  if (req.body.name !== undefined && !name) return res.status(400).json({ success: false, message: 'Category name is required' });
  // Only the fields that were sent are changed
  await db.query(
    `UPDATE categories SET name = COALESCE(?, name), description = COALESCE(?, description), icon = COALESCE(?, icon),
       sortOrder = COALESCE(?, sortOrder), isFeatured = COALESCE(?, isFeatured), isActive = COALESCE(?, isActive), updatedAt = NOW()
     WHERE id = ?`,
    [name, description ?? null, icon ?? null,
     sortOrder === undefined ? null : Number(sortOrder) || 0,
     isFeatured === undefined ? null : (isFeatured ? 1 : 0),
     isActive === undefined ? null : (isActive ? 1 : 0),
     req.params.id]
  );
  await logAudit(req, 'UPDATE', 'category', req.params.id, `Updated category "${name || rows[0].name}"`);
  res.json({ success: true, message: 'Category updated' });
};

exports.remove = async (req, res) => {
  const [rows] = await db.query('SELECT name FROM categories WHERE id = ? AND deletedAt IS NULL', [req.params.id]);
  if (!rows.length) return res.status(404).json({ success: false, message: 'Category not found' });
  await db.query('UPDATE categories SET deletedAt = NOW() WHERE id = ?', [req.params.id]);
  await logAudit(req, 'DELETE', 'category', req.params.id, `Deleted category "${rows[0].name}"`);
  res.json({ success: true, message: 'Category deleted' });
};
