const nodemailer = require('nodemailer');

let transporter = null;

/**
 * Lazily create and cache the Nodemailer transporter with fast timeouts
 * so blocked SMTP ports fail quickly instead of hanging requests.
 */
const getTransporter = () => {
  if (transporter) return transporter;

  const user = process.env.EMAIL_USER;
  const pass = (process.env.EMAIL_PASS || '').replace(/\s+/g, '');

  if (!user || !pass) {
    throw new Error('EMAIL_USER and EMAIL_PASS must be configured in .env');
  }

  transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: {
      user,
      pass,
    },
  });

  return transporter;
};

/**
 * Send email via Brevo HTTP API (port 443 - works on Render Free Tier).
 */
const sendViaBrevo = async ({ to, subject, text, html, attachments }) => {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.EMAIL_USER || 'selvapandi2014@gmail.com';
  const senderName = process.env.APP_NAME || 'Expense Tracker';

  const body = {
    sender: { name: senderName, email: senderEmail },
    to: [{ email: to }],
    subject,
    htmlContent: html || `<pre>${text || ''}</pre>`,
    textContent: text,
  };

  if (attachments && attachments.length > 0) {
    body.attachment = attachments.map((att) => ({
      name: att.filename,
      content: Buffer.isBuffer(att.content)
        ? att.content.toString('base64')
        : Buffer.from(att.content).toString('base64'),
    }));
  }

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Brevo API error (${res.status}): ${errText}`);
  }

  return res.json();
};

/**
 * Send email via Resend HTTP API (port 443 - works on Render Free Tier).
 */
const sendViaResend = async ({ to, subject, text, html, attachments }) => {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM || 'Expense Tracker <onboarding@resend.dev>';

  const body = {
    from,
    to: [to],
    subject,
    html,
    text,
  };

  if (attachments && attachments.length > 0) {
    body.attachments = attachments.map((att) => ({
      filename: att.filename,
      content: Buffer.isBuffer(att.content)
        ? att.content.toString('base64')
        : Buffer.from(att.content).toString('base64'),
    }));
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Resend API error (${res.status}): ${errText}`);
  }

  return res.json();
};

/**
 * Send email via a custom HTTPS webhook (e.g., Google Apps Script Web App on port 443).
 */
const sendViaWebhook = async ({ to, subject, text, html, attachments }) => {
  const webhookUrl = process.env.EMAIL_WEBHOOK_URL;
  const payload = {
    secret: process.env.EMAIL_WEBHOOK_SECRET || '',
    to,
    subject,
    text,
    html,
    attachments: (attachments || []).map((att) => ({
      filename: att.filename,
      contentType: att.contentType,
      contentBase64: Buffer.isBuffer(att.content)
        ? att.content.toString('base64')
        : Buffer.from(att.content).toString('base64'),
    })),
  };

  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Email webhook error (${res.status}): ${errText}`);
  }

  return res.json().catch(() => ({ ok: true }));
};

/**
 * Send an email using HTTPS API (if configured) or Nodemailer SMTP.
 */
const sendEmail = async ({ to, subject, text, html, attachments }) => {
  if (process.env.EMAIL_WEBHOOK_URL) {
    return sendViaWebhook({ to, subject, text, html, attachments });
  }
  if (process.env.BREVO_API_KEY) {
    return sendViaBrevo({ to, subject, text, html, attachments });
  }
  if (process.env.RESEND_API_KEY) {
    return sendViaResend({ to, subject, text, html, attachments });
  }

  const mailer = getTransporter();
  const from = process.env.EMAIL_FROM || process.env.EMAIL_USER;

  try {
    return await mailer.sendMail({
      from,
      to,
      subject,
      text,
      html,
      attachments,
    });
  } catch (err) {
    if (
      err.code === 'ETIMEDOUT' ||
      err.code === 'ECONNREFUSED' ||
      err.code === 'ESOCKET' ||
      String(err.message).toLowerCase().includes('timeout')
    ) {
      throw new Error(
        'SMTP connection timed out. Cloud free tiers (like Render Free) block ports 465/587; configure BREVO_API_KEY or EMAIL_WEBHOOK_URL (HTTPS port 443) in environment variables.'
      );
    }
    throw err;
  }
};

/**
 * Send 6-digit OTP email (used for Forgot Password and Change Password).
 */
const sendResetOtpEmail = async ({ to, name, otp, purpose = 'Password Reset' }) => {
  const appName = process.env.APP_NAME || 'Expense Tracker';
  const subject = `${appName} - ${purpose} Verification Code`;
  const text = `Hi ${name || 'User'},\n\nYour ${purpose.toLowerCase()} verification code is: ${otp}\n\nThis code is valid for 15 minutes. If you did not request this, please ignore this email.\n\nRegards,\n${appName}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px;">
      <h2 style="color: #1f2937; margin-top: 0;">${purpose} Code</h2>
      <p style="color: #4b5563;">Hi <strong>${name || 'User'}</strong>,</p>
      <p style="color: #4b5563;">Use the 6-digit verification code below for ${purpose.toLowerCase()} in ${appName}:</p>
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
