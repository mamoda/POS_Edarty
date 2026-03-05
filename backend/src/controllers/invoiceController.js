const Invoice = require('../models/Invoice');
const Product = require('../models/Product');
const StockMovement = require('../models/StockMovement');
const PDFDocument = require('pdfkit');
const supabase = require('../config/supabase');

// @desc    Create invoice
// @route   POST /api/invoices
// @access  Private
const createInvoice = async (req, res) => {
  try {
    const { items, paymentMethod, cashReceived, discount, discountType, tax, customer, notes } = req.body;

    // Calculate totals
    let subtotal = 0;
    for (const item of items) {
      const product = await Product.findById(item.product);
      if (!product) {
        return res.status(400).json({ message: `Product ${item.name} not found` });
      }
      if (product.quantity < item.quantity) {
        return res.status(400).json({ 
          message: `Insufficient stock for ${product.name}. Available: ${product.quantity}` 
        });
      }
      subtotal += item.price * item.quantity;
    }

    // Apply discount
    let discountAmount = 0;
    if (discount) {
      if (discountType === 'percentage') {
        discountAmount = (subtotal * discount) / 100;
      } else {
        discountAmount = discount;
      }
    }

    // Apply tax
    const taxableAmount = subtotal - discountAmount;
    const taxAmount = (taxableAmount * (tax || 0)) / 100;
    const total = taxableAmount + taxAmount;

    // Calculate change if cash payment
    let change = 0;
    if (paymentMethod === 'cash' && cashReceived) {
      change = cashReceived - total;
    }

    // Create invoice
    const invoice = await Invoice.create({
      items: items.map(item => ({
        ...item,
        total: item.price * item.quantity,
      })),
      subtotal,
      discount: discountAmount,
      discountType,
      tax: tax || 0,
      total,
      paymentMethod,
      cashReceived,
      change,
      cashier: req.user._id,
      customer,
      notes,
    });

    // Update stock and create movements
    for (const item of items) {
      const product = await Product.findById(item.product);
      const oldQuantity = product.quantity;
      product.quantity -= item.quantity;
      await product.save();

      await StockMovement.create({
        product: product._id,
        type: 'out',
        quantity: item.quantity,
        previousQuantity: oldQuantity,
        newQuantity: product.quantity,
        reference: 'sale',
        referenceId: invoice._id,
        referenceModel: 'Invoice',
        createdBy: req.user._id,
        notes: `Sale invoice #${invoice.invoiceNumber}`,
      });
    }

    // Generate PDF
    const pdfBuffer = await generateInvoicePDF(invoice);

    // Upload to Supabase (if configured)
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY) {
      const fileName = `invoices/${invoice.invoiceNumber}.pdf`;
      const { data, error } = await supabase.storage
        .from('invoices')
        .upload(fileName, pdfBuffer, {
          contentType: 'application/pdf',
          upsert: true,
        });

      if (!error) {
        const { data: urlData } = supabase.storage
          .from('invoices')
          .getPublicUrl(fileName);
        invoice.pdfUrl = urlData.publicUrl;
        await invoice.save();
      }
    }

    res.status(201).json(invoice);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get all invoices
// @route   GET /api/invoices
// @access  Private
const getInvoices = async (req, res) => {
  try {
    const { startDate, endDate, page = 1, limit = 10 } = req.query;
    const query = {};

    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    const invoices = await Invoice.find(query)
      .populate('cashier', 'name')
      .populate('items.product', 'name barcode')
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });

    const total = await Invoice.countDocuments(query);

    res.json({
      invoices,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      total,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get single invoice
// @route   GET /api/invoices/:id
// @access  Private
const getInvoiceById = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id)
      .populate('cashier', 'name')
      .populate('items.product', 'name barcode purchasePrice');

    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    res.json(invoice);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get daily sales summary
// @route   GET /api/invoices/daily-summary
// @access  Private
const getDailySummary = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const summary = await Invoice.aggregate([
      {
        $match: {
          createdAt: { $gte: today },
        },
      },
      {
        $group: {
          _id: null,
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
        },
      },
    ]);

    res.json(summary[0] || { totalSales: 0, totalInvoices: 0, averageSale: 0, cashSales: 0, cardSales: 0 });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Helper function to generate PDF
const generateInvoicePDF = async (invoice) => {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 50 });
      const buffers = [];

      doc.on('data', buffers.push.bind(buffers));
      doc.on('end', () => {
        const pdfData = Buffer.concat(buffers);
        resolve(pdfData);
      });

      // Header
      doc.fontSize(20).text('RETAIL POS SYSTEM', { align: 'center' });
      doc.moveDown();
      doc.fontSize(16).text('INVOICE', { align: 'center' });
      doc.moveDown();

      // Invoice details
      doc.fontSize(10);
      doc.text(`Invoice Number: ${invoice.invoiceNumber}`);
      doc.text(`Date: ${new Date(invoice.createdAt).toLocaleString()}`);
      doc.text(`Cashier: ${invoice.cashier.name}`);
      doc.text(`Payment Method: ${invoice.paymentMethod.toUpperCase()}`);
      doc.moveDown();

      // Customer details if exists
      if (invoice.customer && invoice.customer.name) {
        doc.text(`Customer: ${invoice.customer.name}`);
        if (invoice.customer.phone) doc.text(`Phone: ${invoice.customer.phone}`);
        doc.moveDown();
      }

      // Items table header
      doc.font('Helvetica-Bold');
      doc.text('Item', 50, doc.y, { width: 200 });
      doc.text('Qty', 250, doc.y, { width: 50 });
      doc.text('Price', 300, doc.y, { width: 70 });
      doc.text('Total', 370, doc.y, { width: 70 });
      doc.moveDown();
      doc.font('Helvetica');

      // Items
      let y = doc.y;
      for (const item of invoice.items) {
        doc.text(item.name.substring(0, 30), 50, y, { width: 200 });
        doc.text(item.quantity.toString(), 250, y, { width: 50 });
        doc.text(`$${item.price.toFixed(2)}`, 300, y, { width: 70 });
        doc.text(`$${item.total.toFixed(2)}`, 370, y, { width: 70 });
        y += 20;
      }

      doc.moveDown();
      doc.moveDown();

      // Totals
      doc.font('Helvetica-Bold');
      doc.text(`Subtotal: $${invoice.subtotal.toFixed(2)}`, { align: 'right' });
      if (invoice.discount > 0) {
        doc.text(`Discount: $${invoice.discount.toFixed(2)}`, { align: 'right' });
      }
      if (invoice.tax > 0) {
        doc.text(`Tax (${invoice.tax}%): $${((invoice.subtotal - invoice.discount) * invoice.tax / 100).toFixed(2)}`, { align: 'right' });
      }
      doc.fontSize(12).text(`TOTAL: $${invoice.total.toFixed(2)}`, { align: 'right' });
      
      doc.fontSize(10);
      doc.moveDown();
      
      if (invoice.paymentMethod === 'cash' && invoice.cashReceived) {
        doc.text(`Cash Received: $${invoice.cashReceived.toFixed(2)}`, { align: 'right' });
        doc.text(`Change: $${invoice.change.toFixed(2)}`, { align: 'right' });
      }

      // Footer
      doc.moveDown();
      doc.moveDown();
      doc.fontSize(10).text('Thank you for your business!', { align: 'center' });

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
};

module.exports = {
  createInvoice,
  getInvoices,
  getInvoiceById,
  getDailySummary,
};