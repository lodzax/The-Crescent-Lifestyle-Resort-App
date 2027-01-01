# Regenerating the training guide's screenshots

The screenshots in [`../images`](../images) are made by the scripts in this folder, not by hand. Run them again after
a release changes the screens, so the [staff training guide](../README.md) matches the app.

`capture.sh` does it all in one go:

1. Starts a **throwaway** MariaDB and app server on private ports (3399 and 8099), in a temporary folder. It never
   touches an installed Crescent server or its database.
2. Builds the app from this checkout and creates a training administrator with a random password.
3. Plays through a working day in a headless browser, with made-up staff, guests and suppliers (every address ends
   in `.example`), and saves a screenshot at each step.
4. Compresses the screenshots into `docs/training/images`, then stops both servers and deletes the temporary folder.

A full run takes about three minutes.

## What you need

Linux with:

- Node.js 20 or newer, with the app's dependencies installed (`npm ci` in the repository root).
- MariaDB's server tools on the PATH: `mariadbd`, `mariadb-install-db`, `mariadb` and `mariadb-admin` (for example
  the `mariadb` package on Arch or Manjaro, or `mariadb-server` on Debian and Ubuntu). No MariaDB service needs to be
  running; the script starts its own.
- `curl` and `setsid` (from util-linux).
- Python 3 with Pillow, to compress the images. Without it the screenshots are copied uncompressed, about four times
  larger.

Once, in this folder:

```bash
npm install
```

```bash
npx playwright-core install chromium
```

The second command downloads the headless browser. Skip it if Playwright's Chromium is already in
`~/.cache/ms-playwright`, or point `CAPTURE_CHROME` at a Chromium or Chrome binary.

## Run it

From the repository root:

```bash
docs/training/capture/capture.sh
```

To write the screenshots somewhere else, for example to compare them with the current ones first:

```bash
docs/training/capture/capture.sh /tmp/new-screenshots
```

If port 3399 or 8099 is taken, set `CAPTURE_DB_PORT` or `CAPTURE_APP_PORT`.

The script lists any image in the output folder that the run did not make. That is usually one the guide no longer
uses, so delete it once you have checked.

## The steps

Each step signs in as the role that does the work, the way a trainee would. They run in this order, each building on
the data the previous ones left:

| Script | Signs in as | Screenshots |
|---|---|---|
| `01-seed.cjs` | (API) | None: creates the staff accounts, roster and stock counts |
| `02-admin.cjs` | Admin | Sign-in, forgot password, settings, users, terminals, password reset |
| `03-front-office.cjs` | General Manager, Receptionist | Roster, top bar, change password, my activity, bookings |
| `04-point-of-sale.cjs` | Cashier, Receptionist | Opening a till, sales in USD and BWP, receipt, invoice, room charge, stay payment |
| `05-entrance-gate.cjs` | Cashier (gate) | Entrance tickets for a walk-in and a drive-in, with the receipt |
| `06-kitchen-and-stock.cjs` | Chef/Kitchen | Kitchen board, low stock alerts, inventory, purchase order, goods receiving |
| `07-sales-corrections.cjs` | General Manager | A return and a void |
| `08-close-and-finance.cjs` | Receptionist, Finance, Cashier | Guest folio, quotation, invoice settlement, closing a till, Z-report |
| `09-manager-views.cjs` | General Manager | Dashboard, transactions, Z-reports, analytics, reports, audit logs |
| `17-dashboard-terminal-sales.cjs` | Admin, Finance, Cashier | The Dashboard's Total Sales card for each POS terminal: totals checked against the sales on the server, the period buttons, and that a cashier sees none (fails if one is wrong). `CAPTURE_ONLY="01 02 03 04 05 17" capture.sh` runs chosen steps |
| `18-typed-quantities.cjs` | Reception, Admin | Units typed into a cart line at the till (Enter, leaving the box, 0 removes) and quantities typed into the inventory Quick audit in card and list views, including the refusal to remove more than is in stock |
| `19-butchery-weights.cjs` | Admin | Meat sold by weight at the Butchery till: a decimal weight under a kilo, price per kg, stock taken off to the gram, the weight on the receipt, and part returns by weight (whole grams only) |
| `20-daily-stock-count.cjs` | Chef/Kitchen, Butcher/Cafe, Finance, Cashier | The Daily Stock Count on the Kitchen view and the Butchery terminal: variances, setting stock to the count or leaving it, numbering and audit, and the server rules (Finance and unassigned cashiers refused, wrong-department items, negative or sub-gram counts, no edit or delete) |
| `21-cafe-drinks-markup.cjs` | Admin | The Drinks category on the Cafe form and the weekend-only 25% markup at the Cafe Bar terminal: the menu keeps the base price; the cart line is the menu price on weekdays and 25% more on Saturday and Sunday, following the till clock across midnight (Wednesday, Saturday, Sunday, Monday); a real sale is accepted by the server and stored with its sale day |
| `22-butchery-staff-discount.cjs` | Butcher/Cafe, Admin, Finance | The 50% staff discount at the Butchery terminal with manager approval: full price until a manager signs in (wrong password and non-managers refused), then the subtotal, discount line and halved ticket total, the receipt with subtotal, discount and approver, audit entries, and the server rules (no self-approval, one staff member, single use, true staff price only, Butchery items only, 50% only)
| `23-requisitions.cjs` | Cashier, General Manager, Finance, Accountant, Director | Requisitions: a cashier raises one on screen, the General Manager approves and signs it on screen (QR shown), the approved requisition downloads as a PDF, the public signature check accepts real codes and refuses forged ones, flagging and answering, then the API checks the order General Manager, Finance, Accountant or Director; no skipping, no self-approval, rejection needs a reason, cancelling, visibility, forged sync writes refused, and the audit trail. |
| `24-requisition-payout.cjs` | Cashier, General Manager, Finance, Director, Treasurer, Finance Manager | Changing a requisition: edit until the first approver approves (on screen), a flagged one changed with the answer voids the earlier approvals (old QR shows Superseded) while an answer alone keeps them; then the Treasurer pays out (on screen) and the Finance Manager acquits (on screen) with every rule checked (roles, amounts, references, receipts, spent plus returned); and the Requisitions section on the manager dashboard. |
| `16-customer-accounts.cjs` | Finance, Receptionist, General Manager | Customer Accounts: opening accounts, charging a meal at the Restaurant till, the credit limit and held accounts (also checked on the server), payments and receipts, the month-end statements and printed page, voids, and role limits (fails if one is wrong) |
| `10-expenses.cjs` | Finance, General Manager | Expenses: capture, edit, filters, totals, delete and role limits (the step also checks them and fails if one is wrong) |
| `11-stock-issuing.cjs` | General Manager, Finance, Chef | Inventory selling price, View/Update, bulk selling price, and Stock Issuing to the Kitchen and Cafe Bar (the step checks the rules and fails if one is wrong) |
| `12-stock-reports.cjs` | General Manager, Finance | The Stock Issuing and Stock Usage and Wastage reports: figures checked in the Excel download, preview and PDF (fails if one is wrong) |
| `13-suppliers.cjs` | General Manager, Chef/Kitchen, Receptionist | Supplier Management: register, rename (stock items follow), deactivate, delete rules, role rules on the server, and the roster wing options (fails if one is wrong) |
| `14-stock-on-terminals.cjs` | General Manager | A stock item added to the Restaurant, Cafe or Butchery appears on its own POS terminal only, needs a selling price (stock without one is listed as not yet sellable), follows a change of department, and the Unit Measure list offers units (fails if one is wrong) |
| `15-currencies.cjs` | Admin, General Manager | Adding a currency under Settings: offered at the tills, expenses and session counts; server rules; switching it off (fails if one is wrong) |

`lib.cjs` holds the shared helpers: signing in and out, opening a page from the menu, taking a screenshot, and
`mark()`, which draws the red outline around the button the guide tells the trainee to press.

## When a step fails

The step prints which action timed out, for example a button it could not find. That usually means a screen
changed: a label was renamed or a field moved. Fix the selector in that step, update the guide's text to match the
new screen, and run `capture.sh` again from the start; the steps depend on each other, so they always run together on
a fresh database.

If you change what a step does, for example a different guest or amount, check the guide: its text quotes some of
the sample values, such as the $32.50 café sale, the P231.20 Pula sale, the $13 entrance tickets and the $2.50
cash shortage.
