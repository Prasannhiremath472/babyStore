const mysql = require('mysql2/promise');

(async () => {
  const db = await mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'mybaby_db',
  });

  // Create stores table
  await db.query(`
    CREATE TABLE IF NOT EXISTS stores (
      id          INT AUTO_INCREMENT PRIMARY KEY,
      name        VARCHAR(150) NOT NULL,
      area        VARCHAR(255) NOT NULL,
      city        VARCHAR(100) NOT NULL,
      state       VARCHAR(100) NOT NULL,
      pincode     VARCHAR(10),
      phone       VARCHAR(20),
      lat         DECIMAL(10,7) NOT NULL,
      lng         DECIMAL(10,7) NOT NULL,
      image_url   VARCHAR(500),
      map_url     VARCHAR(500),
      is_active   TINYINT(1) DEFAULT 1,
      createdAt   TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  console.log('✅ stores table ready');

  // Insert all stores (INSERT IGNORE skips duplicates)
  const stores = [
    { id: 1, name: 'My Baby — Koramangala',    area: 'Koramangala 5th Block',          city: 'Bengaluru', state: 'Karnataka',   pincode: '560095', phone: '+91 80 4123 5678', lat: 12.9352000, lng: 77.6245000, map_url: 'https://www.google.com/maps/search/My+Baby+Store+Koramangala+Bengaluru' },
    { id: 2, name: 'My Baby — Indiranagar',    area: 'Indiranagar',                    city: 'Bengaluru', state: 'Karnataka',   pincode: '560038', phone: '+91 80 4234 6789', lat: 12.9784000, lng: 77.6408000, map_url: 'https://www.google.com/maps/search/My+Baby+Store+Indiranagar+Bengaluru' },
    { id: 3, name: 'My Baby — Whitefield',     area: 'Whitefield Main Road',           city: 'Bengaluru', state: 'Karnataka',   pincode: '560066', phone: '+91 80 4345 7890', lat: 12.9698000, lng: 77.7500000, map_url: 'https://www.google.com/maps/search/My+Baby+Store+Whitefield+Bengaluru' },
    { id: 4, name: 'My Baby — Andheri West',   area: 'Lokhandwala Complex, Andheri W', city: 'Mumbai',    state: 'Maharashtra', pincode: '400053', phone: '+91 22 4345 7890', lat: 19.1362000, lng: 72.8296000, map_url: 'https://www.google.com/maps/search/My+Baby+Store+Andheri+West+Mumbai' },
    { id: 5, name: 'My Baby — Bandra West',    area: 'Hill Road, Bandra West',         city: 'Mumbai',    state: 'Maharashtra', pincode: '400050', phone: '+91 22 4456 8901', lat: 19.0596000, lng: 72.8295000, map_url: 'https://www.google.com/maps/search/My+Baby+Store+Bandra+West+Mumbai' },
    { id: 6, name: 'My Baby — Powai',          area: 'Hiranandani Gardens, Powai',     city: 'Mumbai',    state: 'Maharashtra', pincode: '400076', phone: '+91 22 4567 9012', lat: 19.1176000, lng: 72.9060000, map_url: 'https://www.google.com/maps/search/My+Baby+Store+Powai+Mumbai' },
    { id: 7, name: 'My Baby — Connaught Place',area: 'Inner Circle, Connaught Place',  city: 'New Delhi', state: 'Delhi',       pincode: '110001', phone: '+91 11 4567 9012', lat: 28.6315000, lng: 77.2167000, map_url: 'https://www.google.com/maps/search/My+Baby+Store+Connaught+Place+Delhi' },
    { id: 8, name: 'My Baby — Anna Nagar',     area: '2nd Avenue, Anna Nagar',         city: 'Chennai',   state: 'Tamil Nadu',  pincode: '600040', phone: '+91 44 4678 0123', lat: 13.0850000, lng: 80.2101000, map_url: 'https://www.google.com/maps/search/My+Baby+Store+Anna+Nagar+Chennai' },
    // ★ TEST STORE — Sangli (nearest to you)
    { id: 9, name: 'My Baby — Sangli',         area: 'Vishrambag, Near Ganesh Chowk',  city: 'Sangli',    state: 'Maharashtra', pincode: '416415', phone: '+91 233 123 4567', lat: 16.8524000, lng: 74.5815000, map_url: 'https://www.google.com/maps/search/My+Baby+Store+Sangli+Maharashtra' },
  ];

  const image = 'https://images.unsplash.com/photo-1555529669-e69e7aa0ba9a?w=120&q=80';

  for (const s of stores) {
    await db.query(
      `INSERT INTO stores (id, name, area, city, state, pincode, phone, lat, lng, image_url, map_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name=VALUES(name), lat=VALUES(lat), lng=VALUES(lng)`,
      [s.id, s.name, s.area, s.city, s.state, s.pincode, s.phone, s.lat, s.lng, image, s.map_url]
    );
  }

  const [rows] = await db.query('SELECT id, name, city, lat, lng FROM stores ORDER BY id');
  console.log('\nAll stores in DB:');
  rows.forEach(r => console.log(`  [${r.id}] ${r.name} | ${r.city} | ${r.lat}, ${r.lng}`));

  await db.end();
  console.log('\n✅ Done!');
})().catch(e => console.error('Error:', e.message));
