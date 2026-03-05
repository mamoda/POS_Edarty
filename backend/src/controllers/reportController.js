const Invoice = require('../models/Invoice');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const PDFDocument = require('pdfkit');
const { Parser } = require('json2csv');

// @desc    Get sales report
// @route   GET /api/reports/sales
// @access  Private/Admin
const getSalesReport = async (req, res) => {
  try {
    const { startDate, endDate, groupBy = 'day' } = req.query;

    const matchStage = {};
    if (startDate || endDate) {
      matchStage.createdAt = {};
      if (startDate) matchStage.createdAt.$gte = new Date(startDate);
      if (endDate) matchStage.createdAt.$lte = new Date(endDate);
    }

    let groupStage;
    switch (groupBy) {
      case 'day':
        groupStage = {
          year: { $year: '$createdAt' },
          month: { $month: '$createdAt' },
          day: { $dayOfMonth: '$createdAt' },
        };
        break;
      case 'month':
        groupStage = {
          year: { $year: '$createdAt' },
          month: { $month: '$createdAt' },
        };
        break;
      case 'year':
        groupStage = {
          year: { $year: '$createdAt' },
        };
        break;
      default:
        groupStage = {
          year: { $year: '$createdAt' },
          month: { $month: '$createdAt' },
          day: { $dayOfMonth: '$createdAt' },
        };
    }

    const report = await Invoice.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: groupStage,
          totalSales: { $sum: '$total' },
          totalInvoices: { $sum: 1 },
          averageSale: { $avg: '$total' },
          cashSales: {
            $sum: {
              $cond: [{ $eq: ['$paymentMethod', 'cash'] }, '$total', 0],
            },
          },
          cardSales: {
            $sum: {
              $cond: [{ $eq: ['$paymentMethod', 'card'] }, '$total', 0],
            },
          },
          items: { $sum: { $size: '$items' } },
        },
      },
      { $sort: { '_id.year': -1, '_id.month': -1, '_id.day': -1 } },
    ]);

    res.json(report);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get products report
// @route   GET /api/reports/products
// @access  Private/Admin
const getProductsReport = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    const matchStage = {};
    if (startDate || endDate) {
      matchStage.createdAt = {};
      if (startDate) matchStage.createdAt.$gte = new Date(startDate);
      if (endDate) matchStage.createdAt.$lte = new Date(endDate);
    }

    const report = await Invoice.aggregate([
      { $match: matchStage },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.product',
          productName: { $first: '$items.name' },
          totalQuantity: { $sum: '$items.quantity' },
          totalRevenue: { $sum: '$items.total' },
          numberOfTransactions: { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: 'products',
          localField: '_id',
          foreignField: '_id',
          as: 'productDetails',
        },
      },
      { $unwind: '$productDetails' },
      {
        $project: {
          productName: 1,
          totalQuantity: 1,
          totalRevenue: 1,
          numberOfTransactions: 1,
          currentStock: '$productDetails.quantity',
          category: '$productDetails.category',
          profit: {
            $subtract: [
              '$totalRevenue',
              { $multiply: ['$totalQuantity', '$productDetails.purchasePrice'] },
            ],
          },
        },
      },
      { $sort: { totalRevenue: -1 } },
    ]);

    res.json(report);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get stock movements report
// @route   GET /api/reports/stock-movements
// @access  Private/Admin
const getStockMovementsReport = async (req, res) => {
  try {
    const { startDate, endDate, type } = req.query;

    const query = {};
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }
    if (type) query.type = type;

    const movements = await StockMovement.find(query)
      .populate('product', 'name barcode category')
      .populate('createdBy', 'name')
      .sort({ createdAt: -1 });

    res.json(movements);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Export report as CSV
// @route   GET /api/reports/export/csv
// @access  Private/Admin
const exportCSV = async (req, res) => {
  try {
    const { type, startDate, endDate } = req.query;

    let data = [];
    let fields = [];

    switch (type) {
      case 'sales':
        const sales = await Invoice.find({
          createdAt: {
            $gte: new Date(startDate),
            $lte: new Date(endDate),
          },
        }).populate('cashier', 'name');

        data = sales.map(invoice => ({
          'Invoice Number': invoice.invoiceNumber,
          'Date': invoice.createdAt.toLocaleDateString(),
          'Cashier': invoice.cashier?.name,
          'Subtotal': invoice.subtotal,
          'Discount': invoice.discount,
          'Tax': invoice.tax,
          'Total': invoice.total,
          'Payment Method': invoice.paymentMethod,
          'Items Count': invoice.items.length,
        }));
        fields = ['Invoice Number', 'Date', 'Cashier', 'Subtotal', 'Discount', 'Tax', 'Total', 'Payment Method', 'Items Count'];
        break;

      case 'products':
        const products = await Product.find();
        data = products.map(product => ({
          'Barcode': product.barcode,
          'Name': product.name,
          'Category': product.category,
          'Purchase Price': product.purchasePrice,
          'Selling Price': product.sellingPrice,
          'Quantity': product.quantity,
          'Low Stock Threshold': product.lowStockThreshold,
        }));
        fields = ['Barcode', 'Name', 'Category', 'Purchase Price', 'Selling Price', 'Quantity', 'Low Stock Threshold'];
        break;
    }

    const json2csvParser = new Parser({ fields });
    const csv = json2csvParser.parse(data);

    res.header('Content-Type', 'text/csv');
    res.attachment(`report-${type}-${Date.now()}.csv`);
    res.send(csv);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Export report as PDF
// @route   GET /api/reports/export/pdf
// @access  Private/Admin
const exportPDF = async (req, res) => {
  try {
    const { type, startDate, endDate } = req.query;

    const doc = new PDFDocument({ margin: 50 });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename=report-${type}-${Date.now()}.pdf`);
    doc.pipe(res);

    // Header
    doc.fontSize(20).text('RETAIL POS SYSTEM', { align: 'center' });
    doc.moveDown();
    doc.fontSize(16).text(`${type.toUpperCase()} REPORT`, { align: 'center' });
    doc.moveDown();
    doc.fontSize(10).text(`Period: ${new Date(startDate).toLocaleDateString()} - ${new Date(endDate).toLocaleDateString()}`);
    doc.moveDown();

    switch (type) {
      case 'sales':
        const sales = await Invoice.find({
          createdAt: {
            $gte: new Date(startDate),
            $lte: new Date(endDate),
          },
        }).populate('cashier', 'name');

        // Summary
        const total = sales.reduce((sum, inv) => sum + inv.total, 0);
        const cashTotal = sales.filter(inv => inv.paymentMethod === 'cash').reduce((sum, inv) => sum + inv.total, 0);
        const cardTotal = sales.filter(inv => inv.paymentMethod === 'card').reduce((sum, inv) => sum + inv.total, 0);

        doc.fontSize(12).text('Summary', { underline: true });
        doc.fontSize(10);
        doc.text(`Total Sales: $${total.toFixed(2)}`);
        doc.text(`Cash Sales: $${cashTotal.toFixed(2)}`);
        doc.text(`Card Sales: $${cardTotal.toFixed(2)}`);
        doc.text(`Number of Transactions: ${sales.length}`);
        doc.moveDown();

        // Details
        doc.fontSize(12).text('Details', { underline: true });
        doc.moveDown();

        sales.forEach(inv => {
          doc.fontSize(10);
          doc.text(`Invoice: ${inv.invoiceNumber}`);
          doc.text(`Date: ${inv.createdAt.toLocaleDateString()}`);
          doc.text(`Total: $${inv.total.toFixed(2)}`);
          doc.text(`Payment: ${inv.paymentMethod}`);
          doc.moveDown();
        });
        break;

      case 'products':
        const products = await Product.find();
        
        // Low stock alert
        const lowStock = products.filter(p => p.quantity <= p.lowStockThreshold);
        
        doc.fontSize(12).text('Low Stock Alert', { underline: true });
        doc.fontSize(10);
        lowStock.forEach(p => {
          doc.text(`${p.name} - Current: ${p.quantity}, Threshold: ${p.lowStockThreshold}`);
        });
        doc.moveDown();

        // All products
        doc.fontSize(12).text('All Products', { underline: true });
        doc.moveDown();

        products.forEach(p => {
          doc.fontSize(10);
          doc.text(`${p.name} (${p.barcode})`);
          doc.text(`Stock: ${p.quantity} | Price: $${p.sellingPrice}`);
          doc.moveDown();
        });
        break;
    }

    doc.end();
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getSalesReport,
  getProductsReport,
  getStockMovementsReport,
  exportCSV,
  exportPDF,
};