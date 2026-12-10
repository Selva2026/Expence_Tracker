# Expense Tracker Backend (Node.js + Express + MongoDB)

## Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure `.env` (already pre-configured with MongoDB Atlas, JWT, and Gmail Nodemailer settings).
3. Start the server:
   ```bash
   npm run dev
   ```
4. Run smoke tests:
   ```bash
   npm test
   ```

## API Endpoints

### Health
- `GET /api/health`

### Authentication (`/api/auth`)
- `POST /api/auth/register` `{ name, email, password, phone?, currency? }`
- `POST /api/auth/login` `{ email, password, clientHour? }` -> Returns JWT `token`, `user`, `isNewUser`, and `greetingMessage` (welcome message on first login, time-based greeting on returning logins)
- `POST /api/auth/forgot-password` `{ email }` -> Sends 6-digit OTP via Nodemailer
- `POST /api/auth/verify-reset-otp` `{ email, otp }`
- `POST /api/auth/reset-password` `{ email, otp, newPassword }`
- `POST /api/auth/logout` (Protected)

### User & Settings (`/api/user`) (Protected)
- `GET /api/user/profile`
- `PUT /api/user/profile` (JSON or `multipart/form-data` with `profileImage` file)
- `PUT /api/user/change-password` `{ currentPassword, newPassword }`

### Entries (`/api/entries`) (Protected)
- `POST /api/entries` `{ type: 'expense'|'income', date, category, expenseFor, title, amount, isBorrowed, borrowedAmount, borrowedFrom, description }`
- `GET /api/entries` Query params:
  - `filterType`: `all | month | week | date | custom`
  - `month`, `year` (for `month`)
  - `weekDate` (for `week`)
  - `date` (for `date`)
  - `startDate`, `endDate` (for `custom`)
  - `category` (single or comma-separated)
  - `expenseFor` (single or comma-separated)
  - `type` (`all | expense | income`)
  - `isBorrowed` (`true | false`)
  - `search` (keyword search)
- `GET /api/entries/meta` -> Distinct `categories`, `expenseForList`, `borrowedFromList`
- `GET /api/entries/:id`
- `PUT /api/entries/:id`
- `DELETE /api/entries/:id`

### Dashboard (`/api/dashboard`) (Protected)
- `GET /api/dashboard` (defaults to current month, supports all `/api/entries` filters) -> Returns `summary` (`totalIncome`, `totalExpense`, `balance`, `totalBorrowed`), `categoryReport`, `expenseForReport`, and `recentEntries`

### Export (`/api/export`) (Protected)
- `POST /api/export` `{ ...filters, format: 'excel'|'pdf', delivery: 'email'|'download'|'both', recipientEmail? }`
- `GET /api/export/download` (same query filters + `format=excel|pdf`)
"# Expence_Tracker" 
