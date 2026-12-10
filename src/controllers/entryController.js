const Entry = require('../models/Entry');
const {
  normalizeEntryDate,
  buildEntryFilter,
  computeSummary,
} = require('../utils/entryQuery');

const DEFAULT_CATEGORIES = [
  'Food',
  'Groceries',
  'Travel',
  'Bills',
  'Rent',
  'Shopping',
  'Health',
  'Education',
  'Entertainment',
  'Salary',
  'Freelance',
  'Business',
  'Investment',
  'Other',
];

const parseEntryPayload = (body) => {
  const type = body.type ? String(body.type).toLowerCase() : 'expense';
  const amount = Number(body.amount);
  const isBorrowed = body.isBorrowed === true || body.isBorrowed === 'true';
  const borrowedAmount = isBorrowed ? Number(body.borrowedAmount) : 0;
  const borrowedFrom = isBorrowed ? String(body.borrowedFrom || '').trim() : '';

  if (type !== 'expense' && type !== 'income') {
    return { error: 'Type must be either "expense" or "income".' };
  }
  if (!body.title || !String(body.title).trim()) {
    return { error: 'Title (what expense/income) is required.' };
  }
  if (!body.category || !String(body.category).trim()) {
    return { error: 'Category is required.' };
  }
  if (Number.isNaN(amount) || amount <= 0) {
    return { error: 'Amount must be a number greater than 0.' };
  }
  if (isBorrowed) {
    if (Number.isNaN(borrowedAmount) || borrowedAmount <= 0) {
      return { error: 'Borrowed amount must be greater than 0 when Borrowed is checked.' };
    }
    if (!borrowedFrom) {
      return { error: 'Borrowed From is required when Borrowed is checked.' };
    }
  }

  return {
    data: {
      type,
      date: normalizeEntryDate(body.date),
      category: String(body.category).trim(),
      expenseFor: body.expenseFor ? String(body.expenseFor).trim() : '',
      title: String(body.title).trim(),
      amount,
      isBorrowed,
      borrowedAmount,
      borrowedFrom,
      description: body.description ? String(body.description).trim() : '',
    },
  };
};

/**
 * POST /api/entries
 */
const createEntry = async (req, res, next) => {
  try {
    const { data, error } = parseEntryPayload(req.body);
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const entry = await Entry.create({
      user: req.user._id,
      ...data,
    });

    return res.status(201).json({
      success: true,
      message: 'Entry saved successfully.',
      entry,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/entries
 * Supports month, week, date, custom date range, category, expenseFor, type, isBorrowed, and search.
 */
const getEntries = async (req, res, next) => {
  try {
    const { query, appliedFilters } = buildEntryFilter(req.user._id, req.query);
    const sortOrder = req.query.sortOrder === 'asc' ? 1 : -1;

    const entries = await Entry.find(query).sort({ date: sortOrder, createdAt: sortOrder });
    const summary = computeSummary(entries);

    return res.status(200).json({
      success: true,
      summary,
      appliedFilters,
      entries,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/entries/meta
 * Returns categories and expenseFor names for filter dropdowns and form suggestions.
 */
const getFilterMetadata = async (req, res, next) => {
  try {
    const [usedCategories, usedExpenseFor, usedBorrowedFrom] = await Promise.all([
      Entry.distinct('category', { user: req.user._id }),
      Entry.distinct('expenseFor', { user: req.user._id, expenseFor: { $ne: '' } }),
      Entry.distinct('borrowedFrom', { user: req.user._id, borrowedFrom: { $ne: '' } }),
    ]);

    const categorySet = new Set([...DEFAULT_CATEGORIES, ...usedCategories.filter(Boolean)]);
    const categories = Array.from(categorySet).sort((a, b) => a.localeCompare(b));
    const expenseForList = usedExpenseFor.filter(Boolean).sort((a, b) => a.localeCompare(b));
    const borrowedFromList = usedBorrowedFrom.filter(Boolean).sort((a, b) => a.localeCompare(b));

    return res.status(200).json({
      success: true,
      categories,
      expenseForList,
      borrowedFromList,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/entries/:id
 */
const getEntryById = async (req, res, next) => {
  try {
    const entry = await Entry.findOne({ _id: req.params.id, user: req.user._id });
    if (!entry) {
      return res.status(404).json({
        success: false,
        message: 'Entry not found.',
      });
    }

    return res.status(200).json({
      success: true,
      entry,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * PUT /api/entries/:id
 */
const updateEntry = async (req, res, next) => {
  try {
    const existing = await Entry.findOne({ _id: req.params.id, user: req.user._id });
    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Entry not found.',
      });
    }

    const mergedBody = {
      type: req.body.type ?? existing.type,
      date: req.body.date ?? existing.date,
      category: req.body.category ?? existing.category,
      expenseFor: req.body.expenseFor ?? existing.expenseFor,
      title: req.body.title ?? existing.title,
      amount: req.body.amount ?? existing.amount,
      isBorrowed: req.body.isBorrowed ?? existing.isBorrowed,
      borrowedAmount: req.body.borrowedAmount ?? existing.borrowedAmount,
      borrowedFrom: req.body.borrowedFrom ?? existing.borrowedFrom,
      description: req.body.description ?? existing.description,
    };

    const { data, error } = parseEntryPayload(mergedBody);
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    Object.assign(existing, data);
    await existing.save();

    return res.status(200).json({
      success: true,
      message: 'Entry updated successfully.',
      entry: existing,
    });
  } catch (err) {
    return next(err);
  }
};

/**
 * DELETE /api/entries/:id
 */
const deleteEntry = async (req, res, next) => {
  try {
    const entry = await Entry.findOneAndDelete({ _id: req.params.id, user: req.user._id });
    if (!entry) {
      return res.status(404).json({
        success: false,
        message: 'Entry not found.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Entry deleted successfully.',
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  createEntry,
  getEntries,
  getFilterMetadata,
  getEntryById,
  updateEntry,
  deleteEntry,
};
