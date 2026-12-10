const nodemailer = require('nodemailer');

let transporter = null;

/**
 * Lazily create and cache the Nodemailer transporter using Gmail app password.
 */
const getTransporter = () => {
  if (transporter) return transporter;

  const user = process.env.EMAIL_USER;
  const pass = (process.env.EMAIL_PASS || '').replace(/\s+/g, '');

  if (!user || !pass) {
    throw new Error('EMAIL_USER and EMAIL_PASS must be configured in .env');
  }

  transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user,
      pass,
    },
  });

  return transporter;
};

/**
 * Send an email via configured Nodemailer transport.
 * @param {object} options
 * @param {string} options.to
 * @param {string} options.subject
 * @param {string} [options.text]
 * @param {string} [options.html]
 * @param {Array} [options.attachments]
 */
const sendEmail = async ({ to, subject, text, html, attachments }) => {
  const mailer = getTransporter();
  const from = process.env.EMAIL_FROM || process.env.EMAIL_USER;

  return mailer.sendMail({
    from,
    to,
    subject,
    text,
    html,
    attachments,
  });
};

/**
 * Send 6-digit OTP reset password email.
 */
const sendResetOtpEmail = async ({ to, name, otp }) => {
  const appName = process.env.APP_NAME || 'Expense Tracker';
  const subject = `${appName} - Password Reset Verification Code`;
  const text = `Hi ${name || 'User'},\n\nYour password reset verification code is: ${otp}\n\nThis code is valid for 15 minutes. If you did not request a password reset, please ignore this email.\n\nRegards,\n${appName}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
      <h2 style="color: #1f2937; margin-top: 0;">Password Reset Code</h2>
      <p style="color: #4b5563;">Hi <strong>${name || 'User'}</strong>,</p>
      <p style="color: #4b5563;">Use the 6-digit verification code below to reset your ${appName} password:</p>
      <div style="background: #f3f4f6; padding: 16px; text-align: center; border-radius: 8px; margin: 20px 0;">
        <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #2563eb;">${otp}</span>
      </div>
      <p style="color: #6b7280; font-size: 13px;">This code expires in <strong>15 minutes</strong>. If you did not request this, you can safely ignore this email.</p>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
};

/**
 * Send exported report (Excel or PDF) as an email attachment.
 */
const sendExportReportEmail = async ({
  to,
  name,
  formatLabel,
  filterDescription,
  summary,
  filename,
  contentType,
  buffer,
}) => {
  const appName = process.env.APP_NAME || 'Expense Tracker';
  const subject = `${appName} - Your ${formatLabel} Expense Report`;
  const text = [
    `Hi ${name || 'User'},`,
    '',
    `Attached is your ${formatLabel} report.`,
    `Filters: ${filterDescription}`,
    `Total Income: ${summary.totalIncome.toFixed(2)}`,
    `Total Expense: ${summary.totalExpense.toFixed(2)}`,
    `Balance: ${summary.balance.toFixed(2)}`,
    `Entries: ${summary.count}`,
    '',
    `Regards,`,
    appName,
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
      <h2 style="color: #1f2937; margin-top: 0;">${appName} - ${formatLabel} Report</h2>
      <p style="color: #4b5563;">Hi <strong>${name || 'User'}</strong>,</p>
      <p style="color: #4b5563;">Your requested <strong>${formatLabel}</strong> report is attached to this email.</p>
      <div style="background: #f9fafb; padding: 14px; border-radius: 8px; border: 1px solid #e5e7eb; margin: 16px 0;">
        <p style="margin: 4px 0; color: #374151;"><strong>Applied Filters:</strong> ${filterDescription}</p>
        <p style="margin: 4px 0; color: #059669;"><strong>Total Income:</strong> ${summary.totalIncome.toFixed(2)}</p>
        <p style="margin: 4px 0; color: #dc2626;"><strong>Total Expense:</strong> ${summary.totalExpense.toFixed(2)}</p>
        <p style="margin: 4px 0; color: #2563eb;"><strong>Balance:</strong> ${summary.balance.toFixed(2)}</p>
        <p style="margin: 4px 0; color: #374151;"><strong>Total Entries:</strong> ${summary.count}</p>
      </div>
      <p style="color: #6b7280; font-size: 12px;">Generated automatically by ${appName}.</p>
    </div>
  `;

  return sendEmail({
    to,
    subject,
    text,
    html,
    attachments: [
      {
        filename,
        content: buffer,
        contentType,
      },
    ],
  });
};

module.exports = {
  getTransporter,
  sendEmail,
  sendResetOtpEmail,
  sendExportReportEmail,
};
