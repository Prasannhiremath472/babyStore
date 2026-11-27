const router = require('express').Router();
const ctrl   = require('../controllers/adminController');
const { authenticate, isAdmin } = require('../middleware/auth');

router.get('/', authenticate, isAdmin, ctrl.auditLogs);

module.exports = router;
