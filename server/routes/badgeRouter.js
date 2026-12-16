const Router = require('express');
const router = new Router();
const badgeController = require('../controllers/badgeController');
const validateParams = require('../middleware/validateParams');
const { authenticateToken, requireAdmin } = require('../middleware/authMiddleware');

router.get('/getAll', badgeController.getAll);
router.post('/add', authenticateToken, requireAdmin, badgeController.addBadge);
router.put('/reorder', authenticateToken, requireAdmin, badgeController.reorderBadges);
router.put(
    '/update/:id',
    validateParams([{ param: 'id', type: 'integer', min: 1, name: 'ID бейджа' }]),
    authenticateToken,
    requireAdmin,
    badgeController.updateBadgeById
);
router.delete(
    '/delete/:id',
    validateParams([{ param: 'id', type: 'integer', min: 1, name: 'ID бейджа' }]),
    authenticateToken,
    requireAdmin,
    badgeController.deleteBadgeById
);

module.exports = router;
