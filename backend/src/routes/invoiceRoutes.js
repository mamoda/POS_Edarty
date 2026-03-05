const express = require('express');
const router = express.Router();
const {
  createInvoice,
  getInvoices,
  getInvoiceById,
  getDailySummary,
} = require('../controllers/invoiceController');
const { protect } = require('../middleware/auth');

router.route('/')
  .post(protect, createInvoice)
  .get(protect, getInvoices);

router.get('/daily-summary', protect, getDailySummary);

router.route('/:id')
  .get(protect, getInvoiceById);

module.exports = router;