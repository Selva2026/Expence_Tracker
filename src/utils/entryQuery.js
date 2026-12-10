const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parseDateOnlyStart = (value) => {
  if (!value) return null;
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return new Date(`${str}T00:00:00.000Z`);
  }
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
};

const parseDateOnlyEnd = (value) => {
  if (!value) return null;
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return new Date(`${str}T23:59:59.999Z`);
  }
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return null;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
};

/**
 * Normalize an incoming entry date string (YYYY-MM-DD or ISO) to a Date object.
 * Date-only strings are stored at 12:00:00Z so timezone offsets never shift the calendar day.
 */
const normalizeEntryDate = (value) => {
  if (!value) return new Date();
  const str = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return new Date(`${str}T12:00:00.000Z`);
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? new Date() : d;
};

const toISODateString = (date) => {
  if (!date) return null;
  return new Date(date).toISOString().slice(0, 10);
};

/**
 * Build MongoDB filter query and normalized appliedFilters metadata.
 */
const buildEntryFilter = (userId, params = {}, options = {}) => {
  const { defaultToCurrentMonth = false } = options;
  const query = { user: userId };

  let filterType = params.filterType ? String(params.filterType).toLowerCase() : '';
  if (!filterType) {
    if (params.startDate || params.endDate) {
      filterType = 'custom';
    } else if (params.date) {
      filterType = 'date';
    } else if (params.month || params.year) {
      filterType = 'month';
    } else if (defaultToCurrentMonth) {
      filterType = 'month';
    } else {
      filterType = 'all';
    }
  }

  let startDate = null;
  let endDate = null;
  const now = new Date();

  if (filterType === 'month') {
    const year = Number(params.year) || now.getUTCFullYear();
    const month = Number(params.month) || now.getUTCMonth() + 1;
    startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
    endDate = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
  } else if (filterType === 'week') {
    const anchor = parseDateOnlyStart(params.weekDate || params.date) ||
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
    const dayOfWeek = anchor.getUTCDay(); // 0=Sun, 1=Mon...
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    startDate = new Date(anchor);
    startDate.setUTCDate(anchor.getUTCDate() + diffToMonday);
    startDate.setUTCHours(0, 0, 0, 0);

    endDate = new Date(startDate);
    endDate.setUTCDate(startDate.getUTCDate() + 6);
    endDate.setUTCHours(23, 59, 59, 999);
  } else if (filterType === 'date') {
    const targetDate = params.date || toISODateString(now);
    startDate = parseDateOnlyStart(targetDate);
    endDate = parseDateOnlyEnd(targetDate);
  } else if (filterType === 'custom') {
    startDate = parseDateOnlyStart(params.startDate);
    endDate = parseDateOnlyEnd(params.endDate);
  }

  if (startDate || endDate) {
    query.date = {};
    if (startDate) query.date.$gte = startDate;
    if (endDate) query.date.$lte = endDate;
  }

  // Type filter: expense | income | all
  const type = params.type ? String(params.type).toLowerCase() : 'all';
  if (type === 'expense' || type === 'income') {
    query.type = type;
  }

  // Category filter (supports single or comma-separated values)
  const categoryList = params.category
    ? String(params.category)
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean)
    : [];
  if (categoryList.length > 0 && !categoryList.includes('all')) {
    query.category = {
      $in: categoryList.map((c) => new RegExp(`^${escapeRegex(c)}$`, 'i')),
    };
  }

  // Expense For filter (supports single or comma-separated values)
  const expenseForList = params.expenseFor
    ? String(params.expenseFor)
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
  if (expenseForList.length > 0 && !expenseForList.includes('all')) {
    query.expenseFor = {
      $in: expenseForList.map((item) => new RegExp(`^${escapeRegex(item)}$`, 'i')),
    };
  }

  // Borrowed filter
  if (params.isBorrowed === true || params.isBorrowed === 'true') {
    query.isBorrowed = true;
  } else if (params.isBorrowed === false || params.isBorrowed === 'false') {
    query.isBorrowed = false;
  }

  // Keyword search (used in Edit Entry date search & Filter search)
  const search = params.search ? String(params.search).trim() : '';
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    query.$or = [
      { title: regex },
      { description: regex },
      { category: regex },
      { expenseFor: regex },
      { borrowedFrom: regex },
    ];
  }

  const appliedFilters = {
    filterType,
    startDate: toISODateString(startDate),
    endDate: toISODateString(endDate),
    type,
    categories: categoryList,
    expenseFor: expenseForList,
    isBorrowed:
      params.isBorrowed === true || params.isBorrowed === 'true'
        ? true
        : params.isBorrowed === false || params.isBorrowed === 'false'
        ? false
        : null,
    search: search || null,
  };

  return { query, appliedFilters };
};

/**
 * Compute totalIncome, totalExpense, balance, and totalBorrowed from entries array.
 */
const computeSummary = (entries = []) => {
  let totalIncome = 0;
  let totalExpense = 0;
  let totalBorrowed = 0;

  for (const entry of entries) {
    const amt = Number(entry.amount) || 0;
    if (entry.type === 'income') {
      totalIncome += amt;
    } else {
      totalExpense += amt;
    }
    if (entry.isBorrowed) {
      totalBorrowed += Number(entry.borrowedAmount) || 0;
    }
  }

  return {
    totalIncome: Number(totalIncome.toFixed(2)),
    totalExpense: Number(totalExpense.toFixed(2)),
    balance: Number((totalIncome - totalExpense).toFixed(2)),
    totalBorrowed: Number(totalBorrowed.toFixed(2)),
    count: entries.length,
  };
};

/**
 * Human-readable filter summary for export headers and emails.
 */
const formatFilterDescription = (appliedFilters = {}) => {
  const parts = [];
  const ft = appliedFilters.filterType || 'all';

  if (ft === 'all') {
    parts.push('Period: All Time');
  } else if (appliedFilters.startDate && appliedFilters.endDate) {
    parts.push(`Period (${ft}): ${appliedFilters.startDate} to ${appliedFilters.endDate}`);
  } else if (appliedFilters.startDate) {
    parts.push(`From: ${appliedFilters.startDate}`);
  } else if (appliedFilters.endDate) {
    parts.push(`To: ${appliedFilters.endDate}`);
  }

  if (appliedFilters.type && appliedFilters.type !== 'all') {
    parts.push(`Type: ${appliedFilters.type}`);
  }
  if (appliedFilters.categories && appliedFilters.categories.length > 0) {
    parts.push(`Category: ${appliedFilters.categories.join(', ')}`);
  }
  if (appliedFilters.expenseFor && appliedFilters.expenseFor.length > 0) {
    parts.push(`Expense For: ${appliedFilters.expenseFor.join(', ')}`);
  }
  if (appliedFilters.isBorrowed !== null && appliedFilters.isBorrowed !== undefined) {
    parts.push(`Borrowed: ${appliedFilters.isBorrowed ? 'Yes' : 'No'}`);
  }
  if (appliedFilters.search) {
    parts.push(`Search: "${appliedFilters.search}"`);
  }

  return parts.join(' | ');
};

module.exports = {
  normalizeEntryDate,
  buildEntryFilter,
  computeSummary,
  formatFilterDescription,
};
