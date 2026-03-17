const express = require('express');
const router = express.Router();
const orderController = require('../controllers/orderController');
const authMiddleware = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');

// All order routes require authentication
router.use(authMiddleware);

// User routes
router.post('/place', orderController.placeOrder);
router.get('/my', orderController.getMyOrders);
router.get('/detail/:id', orderController.getOrderById);

// Admin only routes
router.get('/', adminMiddleware, orderController.getAllOrders);
router.get('/stats/overview', adminMiddleware, orderController.getOrderStats);
router.put('/:id/status', adminMiddleware, orderController.updateOrderStatus);

module.exports = router;
