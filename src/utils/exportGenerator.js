const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const { formatFilterDescription } = require('./entryQuery');

const formatDateLabel = (dateVal) => {
  if (!dateVal) return '';
  return new Date(dateVal).toISOString().slice(0, 10);
};

/**
 * Generate an Excel (.xlsx) Buffer containing filtered entries and totals.
 */
const generateExcelBuffer = async ({ entries, summary, appliedFilters, user }) => {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Expense Tracker App';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Expense Report');

  // Report title & metadata
  sheet.mergeCells('A1:J1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = `Expense Tracker Report - ${user.name}`;
  titleCell.font = { size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(1).height = 28;

  sheet.mergeCells('A2:J2');
  const filterCell = sheet.getCell('A2');
  filterCell.value = `Filters: ${formatFilterDescription(appliedFilters)} | Generated: ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`;
  filterCell.font = { size: 10, italic: true, color: { argb: 'FF374151' } };
  filterCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF3F4F6' } };
  sheet.getRow(2).height = 20;

  // Summary banner row
  sheet.getRow(3).values = [
    'Total Income:',
    summary.totalIncome,
    'Total Expense:',
    summary.totalExpense,
    'Balance:',
    summary.balance,
    'Total Borrowed:',
    summary.totalBorrowed,
    'Entries:',
    summary.count,
  ];
  sheet.getRow(3).font = { bold: true };
  sheet.getRow(3).height = 20;

  sheet.addRow([]);

  // Table headers (row 5)
  const headers = [
    'Date',
    'Type',
    'Category',
    'Expense For',
    'Title',
    'Amount',
    'Borrowed?',
    'Borrowed Amount',
    'Borrowed From',
    'Description',
  ];

  const headerRow = sheet.addRow(headers);
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      top: { style: 'thin' },
      left: { style: 'thin' },
      bottom: { style: 'thin' },
      right: { style: 'thin' },
    };
  });
  headerRow.height = 22;

  for (const entry of entries) {
    const row = sheet.addRow([
      formatDateLabel(entry.date),
      (entry.type || 'expense').toUpperCase(),
      entry.category || '',
      entry.expenseFor || '-',
      entry.title || '',
      Number(entry.amount || 0),
      entry.isBorrowed ? 'Yes' : 'No',
      entry.isBorrowed ? Number(entry.borrowedAmount || 0) : 0,
      entry.isBorrowed ? entry.borrowedFrom || '-' : '-',
      entry.description || '',
    ]);

    row.getCell(6).numFmt = '#,##0.00';
    row.getCell(8).numFmt = '#,##0.00';
    row.getCell(2).font = {
      bold: true,
      color: { argb: entry.type === 'income' ? 'FF059669' : 'FFDC2626' },
    };
  }

  sheet.columns = [
    { width: 13 },
    { width: 11 },
    { width: 16 },
    { width: 18 },
    { width: 24 },
    { width: 14 },
    { width: 11 },
    { width: 16 },
    { width: 18 },
    { width: 32 },
  ];

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
};

/**
 * Generate a PDF Buffer containing filtered entries, category breakdown, and totals.
 */
const generatePdfBuffer = ({ entries, summary, appliedFilters, user }) =>
  new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 36, size: 'A4' });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', (err) => reject(err));

    // Title
    doc.fontSize(18).fillColor('#1d4ed8').text('Expense Tracker Report', { align: 'left' });
    doc
      .fontSize(10)
      .fillColor('#4b5563')
      .text(`User: ${user.name} (${user.email})`)
      .text(`Filters: ${formatFilterDescription(appliedFilters)}`)
      .text(`Generated: ${new Date().toISOString().slice(0, 19).replace('T', ' ')}`);

    doc.moveDown(0.8);

    // Summary Box
    const currency = user.currency || 'INR';
    doc
      .fontSize(11)
      .fillColor('#111827')
      .text(
        `Total Income: ${currency} ${summary.totalIncome.toFixed(2)}   |   ` +
          `Total Expense: ${currency} ${summary.totalExpense.toFixed(2)}   |   ` +
          `Balance: ${currency} ${summary.balance.toFixed(2)}`
      )
      .text(
        `Total Borrowed: ${currency} ${summary.totalBorrowed.toFixed(2)}   |   Entries: ${summary.count}`
      );

    doc.moveDown(0.8);
    doc
      .moveTo(36, doc.y)
      .lineTo(559, doc.y)
      .strokeColor('#d1d5db')
      .stroke();
    doc.moveDown(0.6);

    if (entries.length === 0) {
      doc.fontSize(11).fillColor('#6b7280').text('No entries found for the selected filters.');
      doc.end();
      return;
    }

    // Entries list
    doc.fontSize(12).fillColor('#1f2937').text('Transactions', { underline: true });
    doc.moveDown(0.4);

    entries.forEach((entry, index) => {
      if (doc.y > 740) {
        doc.addPage();
      }
      const dateStr = formatDateLabel(entry.date);
      const typeLabel = (entry.type || 'expense').toUpperCase();
      const amountColor = entry.type === 'income' ? '#059669' : '#dc2626';

      doc
        .fontSize(10)
        .fillColor('#111827')
        .text(
          `${index + 1}. [${dateStr}] ${entry.title} (${entry.category}${
            entry.expenseFor ? ` - For: ${entry.expenseFor}` : ''
          })`,
          { continued: true }
        )
        .fillColor(amountColor)
        .text(`   ${typeLabel}: ${currency} ${Number(entry.amount || 0).toFixed(2)}`);

      if (entry.isBorrowed) {
        doc
          .fontSize(9)
          .fillColor('#b45309')
          .text(
            `   Borrowed: ${currency} ${Number(entry.borrowedAmount || 0).toFixed(2)} from ${
              entry.borrowedFrom || 'N/A'
            }`
          );
      }
      if (entry.description) {
        doc.fontSize(9).fillColor('#4b5563').text(`   Note: ${entry.description}`);
      }
      doc.moveDown(0.25);
    });

    doc.end();
  });

module.exports = {
  generateExcelBuffer,
  generatePdfBuffer,
};
