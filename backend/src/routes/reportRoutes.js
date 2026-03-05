const express = require('express');
const router = express.Router();
const {
  getSalesReport,
  getProductsReport,
  getStockMovementsReport,
  exportCSV,
  exportPDF,
} = require('../controllers/reportController');
const { protect, authorize } = require('../middleware/auth');

router.use(protect);
router.use(authorize('admin'));

router.get('/sales', getSalesReport);
router.get('/products', getProductsReport);
router.get('/stock-movements', getStockMovementsReport);
router.get('/export/csv', exportCSV);
router.get('/export/pdf', exportPDF);

module.exports = router;