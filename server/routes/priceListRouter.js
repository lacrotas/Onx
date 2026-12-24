const Router = require('express');
const router = new Router();
const priceListController = require('../controllers/priceListController');
const validateParams = require('../middleware/validateParams');
const { authenticateToken, requireAdmin } = require('../middleware/authMiddleware');

const adminOnly = [authenticateToken, requireAdmin];

// Price list profiles
router.get('/getAll', ...adminOnly, priceListController.getAll);
router.post('/create', ...adminOnly, priceListController.create);
router.put(
    '/update/:id',
    validateParams([{ param: 'id', type: 'integer', min: 1, name: 'ID прайс-листа' }]),
    ...adminOnly,
    priceListController.update
);
router.delete(
    '/delete/:id',
    validateParams([{ param: 'id', type: 'integer', min: 1, name: 'ID прайс-листа' }]),
    ...adminOnly,
    priceListController.remove
);

// Inspect, preview & apply import
router.post('/inspect', ...adminOnly, priceListController.inspectSource);
router.post(
    '/:id/preview',
    validateParams([{ param: 'id', type: 'integer', min: 1, name: 'ID прайс-листа' }]),
    ...adminOnly,
    priceListController.previewImportById
);
router.post(
    '/:id/apply',
    validateParams([{ param: 'id', type: 'integer', min: 1, name: 'ID прайс-листа' }]),
    ...adminOnly,
    priceListController.applyImportById
);

// Matching & supplier items
router.get(
    '/:id/items',
    validateParams([{ param: 'id', type: 'integer', min: 1, name: 'ID прайс-листа' }]),
    ...adminOnly,
    priceListController.getItems
);
router.post(
    '/:id/auto-match',
    validateParams([{ param: 'id', type: 'integer', min: 1, name: 'ID прайс-листа' }]),
    ...adminOnly,
    priceListController.autoMatch
);
router.put(
    '/items/:rowId/link',
    validateParams([{ param: 'rowId', type: 'integer', min: 1, name: 'ID позиции прайса' }]),
    ...adminOnly,
    priceListController.linkItem
);
router.put(
    '/items/:rowId/ignore',
    validateParams([{ param: 'rowId', type: 'integer', min: 1, name: 'ID позиции прайса' }]),
    ...adminOnly,
    priceListController.toggleIgnore
);
router.put(
    '/items/:rowId/overrides',
    validateParams([{ param: 'rowId', type: 'integer', min: 1, name: 'ID позиции прайса' }]),
    ...adminOnly,
    priceListController.updateRowOverrides
);

// Site items search & per-product auto flags
router.get('/site-items/search', ...adminOnly, priceListController.searchSiteItems);
router.put(
    '/site-items/:itemId/auto-settings',
    validateParams([{ param: 'itemId', type: 'integer', min: 1, name: 'ID товара' }]),
    ...adminOnly,
    priceListController.updateItemAutoSettings
);

// History & rollback
router.get('/history/batches', ...adminOnly, priceListController.getBatches);
router.get('/history/logs', ...adminOnly, priceListController.getLogs);
router.post(
    '/history/batches/:batchId/revert',
    validateParams([{ param: 'batchId', type: 'integer', min: 1, name: 'ID загрузки' }]),
    ...adminOnly,
    priceListController.revertBatchById
);

module.exports = router;
