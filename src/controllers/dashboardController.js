const Entry = require('../models/Entry');
const { buildEntryFilter, computeSummary } = require('../utils/entryQuery');

/**
 * GET /api/dashboard
 * Defaults to current month and supports all filter options (month, week, date, custom, category, expenseFor, type).
 */
const getDashboard = async (req, res, next) => {
  try {
    const { query, appliedFilters } = buildEntryFilter(req.user._id, req.query, {
      defaultToCurrentMonth: true,
    });

    const entries = await Entry.find(query).sort({ date: -1, createdAt: -1 });
    const summary = computeSummary(entries);

    // Group category-wise report (separated by expense & income)
    const categoryMap = new Map();
    const expenseForMap = new Map();

    for (const entry of entries) {
      const amt = Number(entry.amount) || 0;
      const type = entry.type || 'expense';
      const catKey = `${type}::${entry.category}`;

      if (!categoryMap.has(catKey)) {
        categoryMap.set(catKey, {
          category: entry.category,
          type,
          totalAmount: 0,
          count: 0,
        });
      }
      const catRecord = categoryMap.get(catKey);
      catRecord.totalAmount += amt;
      catRecord.count += 1;

      const forName = entry.expenseFor || 'Unspecified';
      if (!expenseForMap.has(forName)) {
        expenseForMap.set(forName, {
          expenseFor: forName,
          totalExpense: 0,
          totalIncome: 0,
          count: 0,
        });
      }
      const forRecord = expenseForMap.get(forName);
      if (type === 'income') {
        forRecord.totalIncome += amt;
      } else {
        forRecord.totalExpense += amt;
      }
      forRecord.count += 1;
    }

    const categoryReport = Array.from(categoryMap.values())
      .map((item) => {
        const baseTotal =
          item.type === 'income' ? summary.totalIncome : summary.totalExpense;
        const percentage =
          baseTotal > 0 ? Number(((item.totalAmount / baseTotal) * 100).toFixed(1)) : 0;
        return {
          ...item,
          totalAmount: Number(item.totalAmount.toFixed(2)),
          percentage,
        };
      })
      .sort((a, b) => b.totalAmount - a.totalAmount);

    const expenseForReport = Array.from(expenseForMap.values())
      .map((item) => ({
        ...item,
        totalExpense: Number(item.totalExpense.toFixed(2)),
        totalIncome: Number(item.totalIncome.toFixed(2)),
      }))
      .sort((a, b) => b.totalExpense + b.totalIncome - (a.totalExpense + a.totalIncome));

    return res.status(200).json({
      success: true,
      appliedFilters,
      summary: {
        ...summary,
        monthlyBudget: req.user.monthlyBudget || 0,
        currency: req.user.currency || 'INR',
      },
      categoryReport,
      expenseForReport,
      recentEntries: entries.slice(0, 10),
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = { getDashboard };
