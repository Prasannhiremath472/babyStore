const express = require('express');
const router  = express.Router();
const db      = require('../models/db');

// GET /api/v1/stores — all active stores
router.get('/', async (req, res) => {
  try {
    const [stores] = await db.query(
      'SELECT id, name, area, city, state, pincode, phone, lat, lng, image_url, map_url FROM stores WHERE is_active = 1 ORDER BY id'
    );
    res.json({ success: true, data: stores });
  } catch (err) {
    console.error('Stores error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch stores' });
  }
});

// GET /api/v1/stores/nearest?lat=xx&lng=yy — sorted by distance
router.get('/nearest', async (req, res) => {
  const { lat, lng } = req.query;
  if (!lat || !lng) return res.status(400).json({ success: false, message: 'lat and lng required' });

  try {
    // Haversine in SQL — returns stores sorted by distance
    const [stores] = await db.query(
      `SELECT id, name, area, city, state, pincode, phone, lat, lng, image_url, map_url,
        ROUND(
          6371 * 2 * ASIN(SQRT(
            POW(SIN(RADIANS(lat - ?) / 2), 2) +
            COS(RADIANS(?)) * COS(RADIANS(lat)) *
            POW(SIN(RADIANS(lng - ?) / 2), 2)
          )), 2
        ) AS distance_km
       FROM stores
       WHERE is_active = 1
       ORDER BY distance_km
       LIMIT 5`,
      [parseFloat(lat), parseFloat(lat), parseFloat(lng)]
    );
    res.json({ success: true, data: stores });
  } catch (err) {
    console.error('Nearest stores error:', err);
    res.status(500).json({ success: false, message: 'Failed to fetch nearest stores' });
  }
});

module.exports = router;
