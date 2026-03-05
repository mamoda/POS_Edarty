const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please add product name'],
    trim: true,
  },
  barcode: {
    type: String,
    required: [true, 'Please add barcode'],
    unique: true,
    trim: true,
  },
  category: {
    type: String,
    required: [true, 'Please add category'],
    trim: true,
  },
  purchasePrice: {
    type: Number,
    required: [true, 'Please add purchase price'],
    min: 0,
  },
  sellingPrice: {
    type: Number,
    required: [true, 'Please add selling price'],
    min: 0,
  },
  quantity: {
    type: Number,
    required: [true, 'Please add quantity'],
    min: 0,
    default: 0,
  },
  lowStockThreshold: {
    type: Number,
    default: 5,
  },
  description: {
    type: String,
    trim: true,
  },
  image: {
    type: String,
    default: null,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// Update timestamp on save
productSchema.pre('save', function (next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('Product', productSchema);