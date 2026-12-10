const Entry = require('../models/Entry');
const {
  buildEntryFilter,
  computeSummary,
  formatFilterDescription,
} = require('../utils/entryQuery');
const { generateExcelBuffer, generatePdfBuffer } = require('../utils/exportGenerator');
const { sendExportReportEmail } = require('../utils/mailer');

const buildReportPayload = async (user, params) => {
  const { query, appliedFilters } = buildEntryFilter(user._id, params);
  const entries = await Entry.find(query).sort({ date: -1, createdAt: -1 });
  const summary = computeSummary(entries);
  const format = String(params.format || 'excel').toLowerCase() === 'pdf' ? 'pdf' : 'excel';
  const dateStamp = new Date().toISOString().slice(0, 10);

  if (format === 'pdf') {
    const buffer = await generatePdfBuffer({ entries, summary, appliedFilters, user });
    return {
      format,
      formatLabel: 'PDF',
      filename: `expense-report-${dateStamp}.pdf`,
      contentType: 'application/pdf',
      buffer,
      summary,
      appliedFilters,
    };
  }

  const buffer = await generateExcelBuffer({ entries, summary, appliedFilters, user });
  return {
    format,
    formatLabel: 'Excel',
    filename: `expense-report-${dateStamp}.xlsx`,
    contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer,
    summary,
    appliedFilters,
  };
};

/**
 * POST /api/export
 * Supports all entry filters, format ('excel' | 'pdf'), and delivery ('email' | 'download' | 'both').
 */
const exportEntries = async (req, res, next) => {
  try {
    const params = { ...req.query, ...req.body };
    const delivery = String(params.delivery || 'email').toLowerCase();
    const recipientEmail = (params.recipientEmail || req.user.email || '').trim();

    const report = await buildReportPayload(req.user, params);

    if (delivery === 'download') {
      res.setHeader('Content-Type', report.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${report.filename}"`);
      return res.send(report.buffer);
    }

    if (!recipientEmail) {
      return res.status(400).json({
        success: false,
        message: 'Recipient email is required to send export via email.',
      });
    }

    const filterDescription = formatFilterDescription(report.appliedFilters);

    await sendExportReportEmail({
      to: recipientEmail,
      name: req.user.name,
      formatLabel: report.formatLabel,
      filterDescription,
      summary: report.summary,
      filename: report.filename,
      contentType: report.contentType,
      buffer: report.buffer,
    });

    const responseBody = {
      success: true,
      message: `${report.formatLabel} report sent to ${recipientEmail} successfully.`,
      format: report.format,
      filename: report.filename,
      recipientEmail,
      summary: report.summary,
      appliedFilters: report.appliedFilters,
    };

    if (delivery === 'both') {
      responseBody.contentType = report.contentType;
      responseBody.fileBase64 = report.buffer.toString('base64');
    }

    return res.status(200).json(responseBody);
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/export/download
 * Direct download endpoint for Excel or PDF reports.
 */
const downloadExport = async (req, res, next) => {
  try {
    const report = await buildReportPayload(req.user, req.query);
    res.setHeader('Content-Type', report.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${report.filename}"`);
    return res.send(report.buffer);
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  exportEntries,
  downloadExport,
};
