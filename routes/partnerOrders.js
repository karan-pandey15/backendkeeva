const express = require('express');
const router = express.Router();
const partnerAuth = require('../middlewares/partnerAuth');
const { getOrders, updateOrderStatus } = require('../controllers/partnerOrderController');

router.get('/', partnerAuth, getOrders);
router.patch('/:orderId/status', partnerAuth, updateOrderStatus);
router.post('/:orderId/status', partnerAuth, updateOrderStatus);

module.exports = router;