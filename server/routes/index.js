const Router = require('express');
const router = new Router();

/* user routers */
const userRouter = require('./userRouter');
const orderRouter = require('./orderRoutes');
const busketRouter = require('./busketRouter');

router.use('/orderRouter', orderRouter);
router.use('/user', userRouter)
router.use('/busketRouter', busketRouter)

/* kategory routers */
const CategoryRouter = require('./categoryRouter');

router.use('/categoryRouter', CategoryRouter);
router.use('/kategoryRouter', CategoryRouter);

/* item routers */
const attributeRouter = require('./attributeRouter');
const itemRouter = require('./itemRouter');
const badgeRouter = require('./badgeRouter');
const reviewRouter = require('./reviewRouter');
const itemGroupRouter = require('./itemGroupRouter');
const priceListRouter = require('./priceListRouter');

router.use('/attributeRouter', attributeRouter);
router.use('/itemRouter', itemRouter);
router.use('/badgeRouter', badgeRouter);
router.use('/reviewRouter', reviewRouter);
router.use('/itemGroupRouter', itemGroupRouter);
router.use('/priceListRouter', priceListRouter);

// unlinket routes
const sliderRouter = require('./sliderRouter');
const qwestionRouter = require('./qwestionRouter');
const feedRouter = require('./feedRouter');

router.use('/sliderRouter', sliderRouter);
router.use('/qwestionRouter', qwestionRouter);
router.use('/feed', feedRouter);


module.exports = router;