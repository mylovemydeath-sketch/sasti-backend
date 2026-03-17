const express = require('express');
const router = express.Router();
const productController = require('../controllers/productController');
const authMiddleware = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');
const { uploadProductImage } = require('../middleware/uploadMiddleware');

// Public routes
router.get('/', productController.getAllProducts);
router.get('/:id', productController.getProductById);

// Admin only routes
router.post('/', 
    authMiddleware, 
    adminMiddleware, 
    uploadProductImage.single('image'), 
    productController.createProduct
);

router.put('/:id', 
    authMiddleware, 
    adminMiddleware, 
    uploadProductImage.single('image'), 
    productController.updateProduct
);

router.delete('/:id', 
    authMiddleware, 
    adminMiddleware, 
    productController.deleteProduct
);

module.exports = router;
