const router = require('express').Router();
const ctrl   = require('../controllers/adminController');
const { authenticate, isAdmin } = require('../middleware/auth');

router.get('/dashboard', authenticate, isAdmin, ctrl.dashboard);
router.get('/analytics', authenticate, isAdmin, ctrl.analytics);
router.get('/settings',  authenticate, isAdmin, ctrl.getSettings);
router.put('/settings',  authenticate, isAdmin, ctrl.saveSettings);

module.exports = router;
