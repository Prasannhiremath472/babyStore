const router = require('express').Router();
const ctrl   = require('../controllers/adminController');
const { authenticate, isAdmin } = require('../middleware/auth');

router.get('/dashboard', authenticate, isAdmin, ctrl.dashboard);
router.get('/sales',     authenticate, isAdmin, ctrl.analytics);
router.get('/revenue',   authenticate, isAdmin, ctrl.revenue);
router.get('/inventory', authenticate, isAdmin, ctrl.inventory);

module.exports = router;
