const db = require('../models/db');
const { v4: uuid } = require('uuid');

// Records an admin action in audit_logs. Never throws: auditing must not break the request.
async function logAudit(req, action, resource, resourceId, description) {
  try {
    await db.query(
      'INSERT INTO audit_logs (id, userId, action, resource, resourceId, description, ipAddress, userAgent, createdAt) VALUES (?,?,?,?,?,?,?,?,NOW())',
      [
        uuid(),
        req?.user?.id || null,
        action,
        resource,
        resourceId || null,
        description || `${action} ${resource}`,
        (req?.headers?.['x-forwarded-for'] || req?.ip || '').toString().split(',')[0].trim().slice(0, 100) || null,
        (req?.headers?.['user-agent'] || '').slice(0, 190) || null,
      ]
    );
  } catch (e) {
    console.warn('audit log failed:', e.message);
  }
}

module.exports = { logAudit };
