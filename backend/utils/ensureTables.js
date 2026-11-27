const db = require('../models/db');

// Creates the tables the admin panel needs if the database doesn't have them yet.
// Additive and idempotent (IF NOT EXISTS) - never alters or drops existing tables.
const STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(191) NOT NULL,
    userId VARCHAR(191) NULL,
    action ENUM('CREATE','UPDATE','DELETE','LOGIN','LOGOUT','LOGIN_FAILED','EXPORT','IMPORT','APPROVE','REJECT','BLOCK','UNBLOCK') NOT NULL,
    resource VARCHAR(191) NOT NULL,
    resourceId VARCHAR(191) NULL,
    description TEXT NOT NULL,
    oldData JSON NULL,
    newData JSON NULL,
    ipAddress VARCHAR(191) NULL,
    userAgent VARCHAR(191) NULL,
    metadata JSON NULL,
    createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (id),
    KEY audit_logs_createdAt_idx (createdAt),
    KEY audit_logs_userId_idx (userId)
  ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS settings (
    id VARCHAR(191) NOT NULL,
    \`key\` VARCHAR(191) NOT NULL,
    value JSON NOT NULL,
    \`group\` VARCHAR(191) NOT NULL DEFAULT 'general',
    isPublic BOOLEAN NOT NULL DEFAULT false,
    updatedAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (id),
    UNIQUE KEY settings_key_key (\`key\`)
  ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  `CREATE TABLE IF NOT EXISTS inventory_movements (
    id VARCHAR(191) NOT NULL,
    inventoryId VARCHAR(191) NOT NULL,
    type VARCHAR(191) NOT NULL,
    quantity INTEGER NOT NULL,
    reason VARCHAR(191) NULL,
    referenceId VARCHAR(191) NULL,
    createdBy VARCHAR(191) NULL,
    createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (id),
    KEY inventory_movements_inventoryId_idx (inventoryId)
  ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
];

module.exports = async function ensureTables() {
  for (const sql of STATEMENTS) {
    try { await db.query(sql); }
    catch (e) { console.warn('ensureTables:', e.message); }
  }
};
