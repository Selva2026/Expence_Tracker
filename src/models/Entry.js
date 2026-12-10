const mongoose = require('mongoose');

const entrySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['expense', 'income'],
      required: [true, 'Entry type is required'],
      default: 'expense',
      index: true,
    },
    date: {
      type: Date,
      required: [true, 'Date is required'],
      default: Date.now,
      index: true,
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      trim: true,
      maxlength: [60, 'Category cannot exceed 60 characters'],
      index: true,
    },
    expenseFor: {
      type: String,
      trim: true,
      default: '',
      maxlength: [80, 'Expense For cannot exceed 80 characters'],
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Expense/Income title is required'],
      trim: true,
      maxlength: [120, 'Title cannot exceed 120 characters'],
    },
    amount: {
      type: Number,
      required: [true, 'Amount is required'],
      min: [0.01, 'Amount must be greater than 0'],
    },
    isBorrowed: {
      type: Boolean,
      default: false,
    },
    borrowedAmount: {
      type: Number,
      default: 0,
      min: [0, 'Borrowed amount cannot be negative'],
    },
    borrowedFrom: {
      type: String,
      trim: true,
      default: '',
      maxlength: [80, 'Borrowed From cannot exceed 80 characters'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
  },
  {
    timestamps: true,
  }
);

entrySchema.index({ user: 1, date: -1 });
entrySchema.index({ user: 1, category: 1, date: -1 });
entrySchema.index({ user: 1, expenseFor: 1, date: -1 });

module.exports = mongoose.model('Entry', entrySchema);
