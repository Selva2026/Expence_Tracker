require('dotenv').config();

const assert = require('assert');
const http = require('http');
const mongoose = require('mongoose');
const app = require('../src/app');
const connectDB = require('../src/config/db');
const { getTransporter } = require('../src/utils/mailer');
const User = require('../src/models/User');
const Entry = require('../src/models/Entry');

const requestJson = (baseUrl, path, { method = 'GET', token, body } = {}) =>
  new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const url = new URL(path, baseUrl);

    const req = http.request(
      url,
      {
        method,
        headers: {
          ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const raw = Buffer.concat(chunks);
          const contentType = res.headers['content-type'] || '';
          if (contentType.includes('application/json')) {
            resolve({ status: res.statusCode, headers: res.headers, data: JSON.parse(raw.toString('utf8')) });
          } else {
            resolve({ status: res.statusCode, headers: res.headers, buffer: raw });
          }
        });
      }
    );

    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });

const run = async () => {
  let server;
  const testEmail = `smoketest_${Date.now()}@example.com`;
  let createdUserId = null;

  try {
    console.log('1. Connecting to MongoDB Atlas...');
    await connectDB();

    console.log('2. Verifying Nodemailer SMTP credentials...');
    const transporter = getTransporter();
    await transporter.verify();
    console.log('   Nodemailer SMTP verified successfully!');

    server = app.listen(0);
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    console.log('3. Testing /api/health...');
    const health = await requestJson(baseUrl, '/api/health');
    assert.strictEqual(health.status, 200);
    assert.strictEqual(health.data.database, 'connected');

    console.log('4. Testing Register + First Login (Welcome) + Second Login (Time Greeting)...');
    const reg = await requestJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Selva Test', email: testEmail, password: 'Password123!' },
    });
    assert.strictEqual(reg.status, 201);
    createdUserId = reg.data.user.id;

    const firstLogin = await requestJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: testEmail, password: 'Password123!', clientHour: 9 },
    });
    assert.strictEqual(firstLogin.status, 200);
    assert.strictEqual(firstLogin.data.isNewUser, true);
    assert.ok(firstLogin.data.greetingMessage.startsWith('Welcome'), 'First login must welcome new user');

    const secondLogin = await requestJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: testEmail, password: 'Password123!', clientHour: 9 },
    });
    assert.strictEqual(secondLogin.status, 200);
    assert.strictEqual(secondLogin.data.isNewUser, false);
    assert.strictEqual(secondLogin.data.greetingMessage, 'Good Morning, Selva Test!');

    const token = secondLogin.data.token;

    console.log('5. Testing User Profile update...');
    const profileUpdate = await requestJson(baseUrl, '/api/user/profile', {
      method: 'PUT',
      token,
      body: { phone: '9876543210', monthlyBudget: 25000, currency: 'INR' },
    });
    assert.strictEqual(profileUpdate.status, 200);
    assert.strictEqual(profileUpdate.data.user.phone, '9876543210');

    console.log('6. Creating Income, Expense, and Borrowed Expense entries...');
    const today = new Date().toISOString().slice(0, 10);

    const incomeRes = await requestJson(baseUrl, '/api/entries', {
      method: 'POST',
      token,
      body: {
        type: 'income',
        date: today,
        category: 'Salary',
        expenseFor: 'Self',
        title: 'Monthly Salary',
        amount: 50000,
        description: 'December salary',
      },
    });
    assert.strictEqual(incomeRes.status, 201);

    const expRes = await requestJson(baseUrl, '/api/entries', {
      method: 'POST',
      token,
      body: {
        type: 'expense',
        date: today,
        category: 'Food',
        expenseFor: 'Family',
        title: 'Dinner',
        amount: 1200,
        isBorrowed: true,
        borrowedAmount: 500,
        borrowedFrom: 'Arun',
        description: 'Family dinner',
      },
    });
    assert.strictEqual(expRes.status, 201);
    const expenseId = expRes.data.entry._id;

    console.log('7. Testing Filters (date + category + expenseFor + search)...');
    const filtered = await requestJson(
      baseUrl,
      `/api/entries?filterType=date&date=${today}&category=Food&expenseFor=Family&search=Dinner`,
      { token }
    );
    assert.strictEqual(filtered.status, 200);
    assert.strictEqual(filtered.data.entries.length, 1);
    assert.strictEqual(filtered.data.summary.totalExpense, 1200);
    assert.strictEqual(filtered.data.summary.totalBorrowed, 500);

    console.log('8. Testing Entry Update (Edit)...');
    const updated = await requestJson(baseUrl, `/api/entries/${expenseId}`, {
      method: 'PUT',
      token,
      body: { amount: 1500, title: 'Family Dinner Updated' },
    });
    assert.strictEqual(updated.status, 200);
    assert.strictEqual(updated.data.entry.amount, 1500);

    console.log('9. Testing Dashboard (Total Income, Total Expense, Balance, Category Report)...');
    const dash = await requestJson(baseUrl, '/api/dashboard', { token });
    assert.strictEqual(dash.status, 200);
    assert.strictEqual(dash.data.summary.totalIncome, 50000);
    assert.strictEqual(dash.data.summary.totalExpense, 1500);
    assert.strictEqual(dash.data.summary.balance, 48500);
    assert.strictEqual(dash.data.categoryReport.length, 2);

    console.log('10. Testing Excel & PDF Export generation (download mode)...');
    const excelRes = await requestJson(baseUrl, '/api/export', {
      method: 'POST',
      token,
      body: { filterType: 'month', format: 'excel', delivery: 'download' },
    });
    assert.strictEqual(excelRes.status, 200);
    assert.ok(excelRes.buffer.length > 1000, 'Excel buffer should be non-empty');

    const pdfRes = await requestJson(baseUrl, '/api/export', {
      method: 'POST',
      token,
      body: { filterType: 'month', format: 'pdf', delivery: 'download' },
    });
    assert.strictEqual(pdfRes.status, 200);
    assert.ok(pdfRes.buffer.toString('utf8', 0, 4) === '%PDF', 'PDF output must start with %PDF');

    console.log('11. Testing Entry Delete & Filter Metadata...');
    const meta = await requestJson(baseUrl, '/api/entries/meta', { token });
    assert.strictEqual(meta.status, 200);
    assert.ok(meta.data.expenseForList.includes('Family'));

    const delRes = await requestJson(baseUrl, `/api/entries/${expenseId}`, {
      method: 'DELETE',
      token,
    });
    assert.strictEqual(delRes.status, 200);

    console.log('\nALL SMOKE TESTS PASSED SUCCESSFULLY!');
  } finally {
    if (createdUserId) {
      await Entry.deleteMany({ user: createdUserId });
      await User.deleteOne({ _id: createdUserId });
    }
    if (server) {
      server.close();
    }
    await mongoose.disconnect();
  }
};

run().catch((err) => {
  console.error('SMOKE TEST FAILED:', err);
  process.exit(1);
});
