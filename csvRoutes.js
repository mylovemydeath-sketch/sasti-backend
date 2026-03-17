const express = require('express');
const router = express.Router();
const csvController = require('../controllers/csvController');
const authMiddleware = require('../middleware/authMiddleware');
const adminMiddleware = require('../middleware/adminMiddleware');
const { uploadCSV } = require('../middleware/uploadMiddleware');

// All CSV routes require admin authentication
router.use(authMiddleware, adminMiddleware);

// Import products from CSV
router.post('/products', uploadCSV.single('file'), csvController.importProductsCSV);

// Preview CSV before import
router.post('/preview', uploadCSV.single('file'), csvController.previewCSV);

// Download sample CSV template
router.get('/sample', csvController.downloadSampleCSV);

module.exports = router;
