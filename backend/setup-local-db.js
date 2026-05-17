/**
 * Local database setup — creates all tables in local MySQL
 * Run: node setup-local-db.js
 */
const mysql = require('mysql2/promise');

const DB = { host: 'localhost', user: 'root', password: '', database: 'mybaby_db', multipleStatements: true };

const SQL = `
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS \`users\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
  \`email\` VARCHAR(191) NOT NULL, \`phone\` VARCHAR(191) DEFAULT NULL,
  \`passwordHash\` VARCHAR(255) NOT NULL, \`firstName\` VARCHAR(191) NOT NULL, \`lastName\` VARCHAR(191) NOT NULL,
  \`avatar\` TEXT DEFAULT NULL,
  \`role\` ENUM('SUPER_ADMIN','ADMIN','MANAGER','SUPPORT','CUSTOMER') NOT NULL DEFAULT 'CUSTOMER',
  \`status\` ENUM('ACTIVE','INACTIVE','BANNED','PENDING_VERIFICATION') NOT NULL DEFAULT 'PENDING_VERIFICATION',
  \`emailVerified\` TINYINT(1) NOT NULL DEFAULT 0, \`loyaltyPoints\` INT NOT NULL DEFAULT 0,
  \`referralCode\` VARCHAR(191) DEFAULT NULL, \`lastLoginAt\` DATETIME(3) DEFAULT NULL,
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY \`users_email\` (\`email\`), UNIQUE KEY \`users_phone\` (\`phone\`), UNIQUE KEY \`users_ref\` (\`referralCode\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`categories\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`name\` VARCHAR(191) NOT NULL,
  \`slug\` VARCHAR(191) NOT NULL, \`description\` VARCHAR(191) DEFAULT NULL,
  \`image\` VARCHAR(191) DEFAULT NULL, \`icon\` VARCHAR(191) DEFAULT NULL,
  \`parentId\` VARCHAR(36) DEFAULT NULL, \`sortOrder\` INT NOT NULL DEFAULT 0,
  \`isActive\` TINYINT(1) NOT NULL DEFAULT 1, \`isFeatured\` TINYINT(1) NOT NULL DEFAULT 0,
  \`metaTitle\` VARCHAR(191) DEFAULT NULL, \`metaDesc\` VARCHAR(191) DEFAULT NULL,
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), \`deletedAt\` DATETIME(3) DEFAULT NULL,
  UNIQUE KEY \`cat_slug\` (\`slug\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`brands\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`name\` VARCHAR(191) NOT NULL,
  \`slug\` VARCHAR(191) NOT NULL, \`description\` VARCHAR(191) DEFAULT NULL, \`logo\` VARCHAR(191) DEFAULT NULL,
  \`isActive\` TINYINT(1) NOT NULL DEFAULT 1, \`isFeatured\` TINYINT(1) NOT NULL DEFAULT 0,
  \`sortOrder\` INT NOT NULL DEFAULT 0,
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), \`deletedAt\` DATETIME(3) DEFAULT NULL,
  UNIQUE KEY \`brand_name\` (\`name\`), UNIQUE KEY \`brand_slug\` (\`slug\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`products\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`name\` VARCHAR(191) NOT NULL,
  \`slug\` VARCHAR(191) NOT NULL, \`description\` TEXT DEFAULT NULL, \`shortDescription\` TEXT DEFAULT NULL,
  \`sku\` VARCHAR(191) NOT NULL, \`brandId\` VARCHAR(36) DEFAULT NULL,
  \`status\` ENUM('DRAFT','PENDING_APPROVAL','ACTIVE','INACTIVE','ARCHIVED') NOT NULL DEFAULT 'DRAFT',
  \`isFeatured\` TINYINT(1) NOT NULL DEFAULT 0, \`isBestseller\` TINYINT(1) NOT NULL DEFAULT 0,
  \`isNew\` TINYINT(1) NOT NULL DEFAULT 0, \`tags\` JSON NOT NULL DEFAULT (JSON_ARRAY()),
  \`ageGroup\` VARCHAR(191) DEFAULT NULL, \`metaTitle\` VARCHAR(191) DEFAULT NULL,
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), \`deletedAt\` DATETIME(3) DEFAULT NULL,
  UNIQUE KEY \`prod_slug\` (\`slug\`), UNIQUE KEY \`prod_sku\` (\`sku\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`product_categories\` (
  \`productId\` VARCHAR(36) NOT NULL, \`categoryId\` VARCHAR(36) NOT NULL, \`isPrimary\` TINYINT(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (\`productId\`, \`categoryId\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`product_images\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`productId\` VARCHAR(36) NOT NULL,
  \`variantId\` VARCHAR(36) DEFAULT NULL, \`url\` VARCHAR(500) NOT NULL,
  \`altText\` VARCHAR(191) DEFAULT NULL, \`isPrimary\` TINYINT(1) NOT NULL DEFAULT 0,
  \`sortOrder\` INT NOT NULL DEFAULT 0, \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX \`pi_prod\` (\`productId\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`product_variants\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`productId\` VARCHAR(36) NOT NULL,
  \`name\` VARCHAR(191) NOT NULL, \`sku\` VARCHAR(191) NOT NULL,
  \`price\` DECIMAL(10,2) NOT NULL, \`comparePrice\` DECIMAL(10,2) DEFAULT NULL,
  \`isDefault\` TINYINT(1) NOT NULL DEFAULT 0, \`isActive\` TINYINT(1) NOT NULL DEFAULT 1,
  \`attributes\` JSON NOT NULL DEFAULT (JSON_OBJECT()),
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY \`pv_sku\` (\`sku\`), INDEX \`pv_prod\` (\`productId\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`inventory\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`variantId\` VARCHAR(36) NOT NULL,
  \`quantity\` INT NOT NULL DEFAULT 0, \`reservedQuantity\` INT NOT NULL DEFAULT 0,
  \`lowStockAlert\` INT NOT NULL DEFAULT 10, \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY \`inv_variant\` (\`variantId\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`carts\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`userId\` VARCHAR(36) NOT NULL,
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY \`cart_user\` (\`userId\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`cart_items\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`cartId\` VARCHAR(36) NOT NULL,
  \`productId\` VARCHAR(36) NOT NULL, \`variantId\` VARCHAR(36) DEFAULT NULL,
  \`quantity\` INT NOT NULL,
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY \`ci_cart_var\` (\`cartId\`, \`variantId\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`addresses\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`userId\` VARCHAR(36) NOT NULL,
  \`label\` VARCHAR(191) NOT NULL DEFAULT 'Home', \`firstName\` VARCHAR(191) NOT NULL,
  \`lastName\` VARCHAR(191) NOT NULL, \`phone\` VARCHAR(191) NOT NULL,
  \`addressLine1\` VARCHAR(191) NOT NULL, \`addressLine2\` VARCHAR(191) DEFAULT NULL,
  \`city\` VARCHAR(191) NOT NULL, \`state\` VARCHAR(191) NOT NULL,
  \`pincode\` VARCHAR(191) NOT NULL, \`country\` VARCHAR(191) NOT NULL DEFAULT 'India',
  \`isDefault\` TINYINT(1) NOT NULL DEFAULT 0,
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`coupons\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`code\` VARCHAR(191) NOT NULL,
  \`description\` VARCHAR(191) DEFAULT NULL,
  \`discountType\` ENUM('PERCENTAGE','FLAT','BUY_X_GET_Y','FREE_SHIPPING') NOT NULL,
  \`discountValue\` DECIMAL(10,2) NOT NULL, \`minOrderAmount\` DECIMAL(10,2) DEFAULT NULL,
  \`maxDiscountAmount\` DECIMAL(10,2) DEFAULT NULL, \`usageLimit\` INT DEFAULT NULL,
  \`usedCount\` INT NOT NULL DEFAULT 0, \`perUserLimit\` INT NOT NULL DEFAULT 1,
  \`isActive\` TINYINT(1) NOT NULL DEFAULT 1,
  \`startDate\` DATETIME(3) NOT NULL, \`endDate\` DATETIME(3) NOT NULL,
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), \`deletedAt\` DATETIME(3) DEFAULT NULL,
  UNIQUE KEY \`coup_code\` (\`code\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`orders\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`orderNumber\` VARCHAR(191) NOT NULL,
  \`userId\` VARCHAR(36) NOT NULL, \`addressId\` VARCHAR(36) DEFAULT NULL,
  \`status\` ENUM('PENDING','CONFIRMED','PROCESSING','SHIPPED','OUT_FOR_DELIVERY','DELIVERED','CANCELLED','RETURN_REQUESTED','RETURNED','REFUNDED') NOT NULL DEFAULT 'PENDING',
  \`subtotal\` DECIMAL(10,2) NOT NULL, \`discountAmount\` DECIMAL(10,2) NOT NULL DEFAULT 0,
  \`shippingAmount\` DECIMAL(10,2) NOT NULL DEFAULT 0, \`taxAmount\` DECIMAL(10,2) NOT NULL DEFAULT 0,
  \`totalAmount\` DECIMAL(10,2) NOT NULL, \`couponCode\` VARCHAR(191) DEFAULT NULL,
  \`notes\` VARCHAR(191) DEFAULT NULL, \`deliveredAt\` DATETIME(3) DEFAULT NULL,
  \`cancelledAt\` DATETIME(3) DEFAULT NULL, \`cancelReason\` VARCHAR(191) DEFAULT NULL,
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY \`ord_num\` (\`orderNumber\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`order_items\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`orderId\` VARCHAR(36) NOT NULL,
  \`productId\` VARCHAR(36) NOT NULL, \`variantId\` VARCHAR(36) DEFAULT NULL,
  \`productName\` VARCHAR(191) NOT NULL, \`variantName\` VARCHAR(191) DEFAULT NULL,
  \`sku\` VARCHAR(191) NOT NULL, \`image\` VARCHAR(500) DEFAULT NULL,
  \`price\` DECIMAL(10,2) NOT NULL, \`quantity\` INT NOT NULL, \`totalPrice\` DECIMAL(10,2) NOT NULL,
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`order_timelines\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`orderId\` VARCHAR(36) NOT NULL,
  \`status\` VARCHAR(191) NOT NULL, \`message\` TEXT NOT NULL,
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`payments\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`orderId\` VARCHAR(36) NOT NULL,
  \`method\` ENUM('RAZORPAY','COD','WALLET','UPI','NETBANKING','CARD') NOT NULL,
  \`status\` ENUM('PENDING','AUTHORIZED','CAPTURED','FAILED','REFUNDED') NOT NULL DEFAULT 'PENDING',
  \`amount\` DECIMAL(10,2) NOT NULL, \`currency\` VARCHAR(191) NOT NULL DEFAULT 'INR',
  \`razorpayOrderId\` VARCHAR(191) DEFAULT NULL, \`razorpayPaymentId\` VARCHAR(191) DEFAULT NULL,
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`wallets\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`userId\` VARCHAR(36) NOT NULL,
  \`balance\` DECIMAL(10,2) NOT NULL DEFAULT 0,
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY \`wallet_user\` (\`userId\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`reviews\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`productId\` VARCHAR(36) NOT NULL,
  \`userId\` VARCHAR(36) NOT NULL, \`rating\` INT NOT NULL,
  \`title\` VARCHAR(191) DEFAULT NULL, \`body\` TEXT DEFAULT NULL,
  \`status\` ENUM('PENDING','APPROVED','REJECTED','SPAM') NOT NULL DEFAULT 'PENDING',
  \`isVerifiedPurchase\` TINYINT(1) NOT NULL DEFAULT 0, \`helpfulCount\` INT NOT NULL DEFAULT 0,
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY \`rev_user_prod\` (\`productId\`, \`userId\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`wishlists\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`userId\` VARCHAR(36) NOT NULL,
  \`productId\` VARCHAR(36) NOT NULL, \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY \`wish_user_prod\` (\`userId\`, \`productId\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`banners\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`title\` VARCHAR(191) NOT NULL,
  \`subtitle\` VARCHAR(191) DEFAULT NULL, \`image\` VARCHAR(500) NOT NULL,
  \`link\` VARCHAR(191) DEFAULT NULL,
  \`type\` ENUM('HERO','PROMOTIONAL','CATEGORY','MOBILE_HERO','SIDEBAR') NOT NULL DEFAULT 'HERO',
  \`isActive\` TINYINT(1) NOT NULL DEFAULT 1, \`sortOrder\` INT NOT NULL DEFAULT 0,
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`settings\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`\`\`key\`\`\` VARCHAR(191) NOT NULL,
  \`value\` JSON NOT NULL, \`\`\`group\`\`\` VARCHAR(191) NOT NULL DEFAULT 'general',
  \`isPublic\` TINYINT(1) NOT NULL DEFAULT 0,
  \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY \`setting_key\` (\`\`\`key\`\`\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS \`pincode_serviceability\` (
  \`id\` VARCHAR(36) NOT NULL PRIMARY KEY, \`pincode\` VARCHAR(191) NOT NULL,
  \`city\` VARCHAR(191) NOT NULL, \`state\` VARCHAR(191) NOT NULL,
  \`isServiceable\` TINYINT(1) NOT NULL DEFAULT 1, \`estimatedDays\` INT NOT NULL DEFAULT 5,
  \`codAvailable\` TINYINT(1) NOT NULL DEFAULT 1, \`shippingCharge\` DECIMAL(10,2) NOT NULL DEFAULT 0,
  \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  \`updatedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY \`pin_code\` (\`pincode\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
`;

async function main() {
  console.log('🔧 Setting up local database...');
  const conn = await mysql.createConnection({ ...DB, multipleStatements: true });
  try {
    await conn.query(SQL);
    const [tables] = await conn.query('SHOW TABLES');
    console.log(`✅ Created ${tables.length} tables successfully!`);
    tables.forEach(t => console.log('  ✓', Object.values(t)[0]));
  } finally {
    await conn.end();
  }
  console.log('\n📌 Next: run the seed data');
  console.log('   node db-seed-local.js');
}

main().catch(e => { console.error('❌ Error:', e.message); process.exit(1); });
