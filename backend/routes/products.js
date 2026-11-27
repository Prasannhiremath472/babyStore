const router = require('express').Router();
const ctrl   = require('../controllers/productController');
const admin  = require('../controllers/adminController');
const { authenticate, isAdmin } = require('../middleware/auth');

router.get('/',               ctrl.list);
router.get('/featured',       ctrl.getFeatured);
router.get('/bestsellers',    ctrl.getBestsellers);
router.get('/slug/:slug',     ctrl.getBySlug);
router.get('/:id',            ctrl.getById);
router.patch('/inventory/:variantId', authenticate, isAdmin, admin.updateInventory);
router.patch('/:id/approve',  authenticate, isAdmin, ctrl.approve);
router.post('/',              authenticate, isAdmin, ctrl.create);
router.put('/:id',            authenticate, isAdmin, ctrl.update);
router.delete('/:id',         authenticate, isAdmin, ctrl.remove);

module.exports = router;
