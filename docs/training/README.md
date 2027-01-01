# The Crescent Lifestyle: staff training guide

**For version 1.10.1.** This guide is for the person who trains and onboards staff. It walks through every part of the
app step by step, with a screenshot for each step, and ends with a practice day, sign-off checklists and answers to
common problems.

How to read the screenshots:

- A **red outline** marks the button or field to press next.
- Every name, email address, phone number and amount in them is made-up sample data (addresses end in `.example`).
  Your screens will show your own staff, guests and prices.
- Menus change with each person's role, so the left-hand menu in a screenshot may be longer or shorter than the
  trainee's.

## Contents

- [Before you train](#before-you-train)
- [Who uses what](#who-uses-what)
- [Suggested training plan](#suggested-training-plan)
- [Module 1: The basics (everyone)](#module-1-the-basics-everyone)
- [Module 2: Point of Sale](#module-2-point-of-sale)
- [Module 3: Front office](#module-3-front-office)
- [Module 4: Kitchen](#module-4-kitchen)
- [Module 5: Stock](#module-5-stock)
- [Module 6: Billing and finance](#module-6-billing-and-finance)
- [Module 7: Managers](#module-7-managers)
- [Module 8: Administrators](#module-8-administrators)
- [Practice day](#practice-day)
- [Sign-off checklists](#sign-off-checklists)
- [Problems and questions](#problems-and-questions)

---

## Before you train

### Use a training copy, not the live system

Everything done in the app is permanent and is recorded in the audit log: sales, voids, closed till sessions, goods
received, staff accounts and roster rows cannot be deleted (only an Admin or General Manager can delete a stock
item). Train on a **separate training server** so that practice
sales and practice mistakes never mix with real takings.

1. Install a second server on a spare computer, following [INSTALL.md](../../INSTALL.md) (Windows or Linux). Use a
   different first administrator, for example `trainer@yourdomain`.
2. Sign in as that administrator and prepare it the way the trainees will find the real system:
   - **Settings:** company name, address, VAT and exchange rates ([Module 8](#81-company-settings)).
   - **Inventory:** stock counts for the items the trainees will sell. A new install has every quantity at zero,
     and the app will not sell stock it does not have.
   - **Staff Roster:** a few shifts, so waiters can be picked on the till.
   - **User Management:** one account per trainee, with the role they will have on the live system, and POS
     terminals for Cashiers and Receptionists ([Module 8](#82-add-a-staff-account)).
   - **Bookings:** two or three sample guests staying today, so room charges and the guest ledger have something to
     show.
3. Connect the receipt printer if you will train on printing ([INSTALL.md, Receipt printer](../../INSTALL.md#receipt-printer-pos-80c-80mm)).

When training is over, give each person their **own account on the live server**. Never share accounts: every
action is logged against the person who is signed in.

### What to bring to each session

- A computer or tablet per trainee, on the same network as the training server.
- The training server's address (shown by the installer under **Client addresses**).
- Each trainee's email and a first password. Trainees change it themselves in [Module 1](#15-change-your-password).
- For POS training: some play money in USD, ZAR and BWP, so trainees can practise counting the drawer.

---

## Who uses what

Each role sees only its own pages in the left-hand menu. ✓ means the role can open the page.

A **Director** has the same access and powers as a General Manager (including approving a staff discount). An **Accountant**, a **Treasurer** and a **Finance Manager** have the same access as Finance. The Finance Manager can give the second approval on a requisition, and the Treasurer and the Finance Manager pay out and account for approved requisitions (see Requisitions). Only an Admin can give someone a role, under **User Management**.

| Page | Admin | General Manager | Director | Receptionist | Cashier | Chef/Kitchen | Butler/Events | Butcher/Cafe | Finance | Accountant | Treasurer | Finance Manager |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Dashboard | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Bookings | ✓ | ✓ | ✓ | ✓ | | | ✓ | | | | | |
| Guest Ledger | ✓ | ✓ | ✓ | ✓ | | | | | ✓ | ✓ | ✓ | ✓ |
| Point of Sale | ✓ | ✓ | ✓ | ✓ ¹ | ✓ ¹ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Sales (void and return) | ✓ | ✓ | ✓ | | | | | | | | | |
| Transactions | ✓ | ✓ | ✓ | | | | | | | | | |
| Z-Reports | ✓ | ✓ | ✓ | | | | | | ✓ | ✓ | ✓ | ✓ |
| Kitchen | ✓ | ✓ | ✓ | | | ✓ | | | | | | |
| Inventory | ✓ | ✓ | ✓ | | | ✓ | | ✓ | ✓ | ✓ | ✓ | ✓ |
| Goods Receiving | ✓ | ✓ | ✓ | | | ✓ | | ✓ | ✓ | ✓ | ✓ | ✓ |
| Stock Issuing ⁴ | ✓ | ✓ | ✓ | | | ✓ | | ✓ | ✓ | ✓ | ✓ | ✓ |
| Suppliers ⁵ | ✓ | ✓ | ✓ | | | ✓ | | ✓ | ✓ | ✓ | ✓ | ✓ |
| Requisitions ⁷ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Staff Roster | ✓ | ✓ ² | ✓ ² | ✓ | | | | | ✓ | ✓ | ✓ | ✓ |
| Billing | ✓ | ✓ | ✓ | ✓ | | | | | ✓ | ✓ | ✓ | ✓ |
| Quotations | ✓ | ✓ | ✓ | ✓ | | | | | ✓ | ✓ | ✓ | ✓ |
| Analytics | ✓ | ✓ | ✓ | | | | | | ✓ | ✓ | ✓ | ✓ |
| Reports | ✓ | ✓ | ✓ | | | | | | ✓ | ✓ | ✓ | ✓ |
| Expenses ³ | ✓ | ✓ | ✓ | | | | | | ✓ | ✓ | ✓ | ✓ |
| Customer Accounts ⁶ | ✓ | ✓ | ✓ | | | | | | ✓ | ✓ | ✓ | ✓ |
| Audit Logs | ✓ | ✓ | ✓ | | | | | | | | | |
| Training Guide | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| User Management | ✓ | | | | | | | | | | | |
| Settings | ✓ | | | | | | | | | | | |

¹ Cashiers and Receptionists can only use the POS terminals an administrator has ticked for them.
² Only Admins, General Managers and Directors can log shifts and enter hours worked; the others can only view the roster.
³ Finance can capture and edit expenses; only Admins and General Managers can delete one.
⁴ Finance can see what was issued; Admin, General Manager, Chef/Kitchen and Butcher/Cafe can also issue stock and close issues.
⁵ Admin, General Manager and Finance keep the register; Chef/Kitchen and Butcher/Cafe can look suppliers up. Only Admins and General Managers can delete a supplier.
⁶ Admin, General Manager and Finance open accounts and record payments; only Admins and General Managers can delete an account (one with no activity) or a payment. Any till can charge to an account.
⁷ Everyone can raise a requisition and sees their own. The General Manager, Finance, Accountant, Director, Treasurer, Finance Manager and Admin see all of them, but only the role whose turn it is can approve.

Other rules worth telling trainees early:

- Cashiers sell only. They cannot change the menu, and they cannot void or refund a sale: a manager does that.
- Only the person who opened a till session, or a manager, can close it.
- Stock cannot go below zero.

## Suggested training plan

Run Module 1 with everyone together, then split by role. Times include hands-on practice.

| Session | Who | Modules | Time |
|---|---|---|---|
| 1 | Everyone | [1 The basics](#module-1-the-basics-everyone) | 30 min |
| 2 | Cashiers, Receptionists, waiters, anyone working a till | [2 Point of Sale](#module-2-point-of-sale) | 60 to 90 min |
| 3 | Receptionists, Butler/Events | [3 Front office](#module-3-front-office) | 60 min |
| 4 | Chef/Kitchen | [4 Kitchen](#module-4-kitchen) | 20 min |
| 5 | Chef/Kitchen, Butcher/Cafe, Finance | [5 Stock](#module-5-stock) | 45 min |
| 6 | Finance, Receptionists | [6 Billing and finance](#module-6-billing-and-finance) | 60 min |
| 7 | General Managers, Admins | [7 Managers](#module-7-managers) | 60 min |
| 8 | Admins | [8 Administrators](#module-8-administrators) | 45 min |
| 9 | Everyone, in their roles | [Practice day](#practice-day), then [sign-off](#sign-off-checklists) | 2 hours |

---

## Module 1: The basics (everyone)

**Goal:** the trainee can sign in, find their way around, change their password and sign out safely.

### 1.1 Sign in

1. Open the browser and go to the server address the trainer gives you.
2. Type your **Email** and **Password**. The eye icon shows the password while you type.
3. Press **Sign in**.

![Sign-in screen](images/sign-in.png)

### 1.2 Forgot your password

1. On the sign-in screen press **Forgot password?**.
2. Enter your email and press **Request password reset**.
3. An administrator is told and sets a new password for you ([Module 8](#84-password-reset-requests)). They give it to
   you in person; then you change it ([1.5](#15-change-your-password)).

![Password reset request sent](images/forgot-password-sent.png)

### 1.3 Find your way around

The **menu** on the left lists the pages your role may open, grouped as Front Office, Operations, Finance and Admin.
The small button under the logo folds the menu away to give more room.

The **bar at the top** always shows:

![Top bar](images/header.png)

| Item | What it means |
|---|---|
| **Online** / **Offline** | Whether the computer can reach the server. See [Offline](#the-top-bar-says-offline). |
| Name and role | Who is signed in. Check it is you before you start. |
| **My activity** | Everything you have done in the app ([1.6](#16-my-activity)). |
| **Change password** | Change your own password ([1.5](#15-change-your-password)). |
| **Sign out** | Always sign out when you leave the computer. |
| Bell | Guest notifications the app has recorded, such as booking and payment confirmations. |
| Red triangle and number | Stock items at or below their minimum level ([Module 5](#51-low-stock-alerts)). |

### 1.4 The Dashboard

The Dashboard opens after sign-in. The four cards sum up the day: money taken, confirmed reservations, open POS tickets
and stock warnings. Under them, the reservation list can be searched and filtered by department, facility and status.

![Dashboard](images/gm-dashboard.png)

### 1.5 Change your password

Do this the first time you sign in, and whenever you think someone may know your password.

1. Press **Change password** in the top bar.
2. Enter your **Current password**, then the **New password** twice (at least 8 characters).
3. Press **Update password**.

![Change password](images/change-password.png)

### 1.6 My activity

**My activity** lists every action you have taken: sign-ins, sales, bookings and so on. You can search it and export it
as CSV. It is a good way to check that something you did was saved.

![My activity](images/my-activity.png)

### 1.7 Automatic sign-out

If nobody touches the app for **15 minutes** it signs you out, to protect the account on shared computers. In the last
minute a box asks **Still there?**: press **Stay signed in** to carry on, or **Sign out now**.

> **Trainer tip:** make each trainee sign in, change their password, open My activity and sign out. Check the name
> in the top bar is theirs.

---

## Module 2: Point of Sale

**Who:** Cashiers, Receptionists, waiters and anyone who takes money.
**Goal:** the trainee can open a till, sell in any currency, print a receipt, charge a meal to a room, take payment for
a stay, sell entrance tickets to walk-in and drive-in visitors, and close the till with a correct count.

The resort has nine POS terminals: **Restaurant, Cafe Bar, Butchery, Conferencing, Suite Room Rate, Entrance
Gate, Pool, Boma and Mini Island.** Cashiers and Receptionists see only the terminals they have been given.

### 2.1 Open a till session

Every shift starts by opening a session on the terminal, with the cash already in the drawer (the float).

1. Go to **Point of Sale** and pick the terminal at the top (for example **Cafe Bar**).
2. Count the drawer and type the opening cash for each currency (**Opening cash (USD)**, **(ZAR)**, **(BWP)**). Leave
   a currency blank if there is none.
3. Press **Open POS session**.

![Open a POS session](images/pos-open-session.png)

The bar above the menu now reads *Cafe Bar session opened by ...*. Nothing can be sold on a closed terminal.

![An open terminal](images/pos-terminal.png)

### 2.2 Ring up a sale

1. Find items by searching or by category, and press **+ ADDCART** on each. Use **-** and **+** in the cart to change
   the quantity.
2. Optional: type cooking notes or special requests under an item (**Add cooking specs / notes...**).
3. In **Clerk Waiter ID**, pick the person serving the guest. Their name prints on the receipt as *Served by*.
4. Type the **Table or location** and, if you like, the **Customer Name**.
5. Check the **Currency** and choose the **Payment** method: Cash, Card or Mobile Pay.
6. For cash, type the **Amount Tendered**. The app shows the **Change** to give back.
7. Press **Transmit Ticket Order**.

In this example two coffees and a croissant come to $32.50; the guest pays $40 cash and gets $7.50 change:

![A cash sale ready to send](images/pos-cart-cash.png)

**Staff purchase at the Butchery.** Staff buy Butchery items at half price, with a manager's approval.

1. On the **Butchery** terminal tick **Staff purchase (50% off)** and choose the **Staff member buying**.
2. The ticket stays at full price until a manager approves. The manager (an **Admin** or **General Manager**, not the person ringing the sale) types their own email and password in the approval box and the cashier presses **Ask manager to approve**. A cashier never needs to know a manager's password.
3. Once approved, every Butchery item drops to half price. The ticket shows the **Cart Subtotal** at full price, the **Staff discount (50%, approved by …)** line, and the **Gross Order Ticket** at half.
4. The **receipt** lists the items at their menu price, then the **Subtotal**, the **Staff discount 50%** and the **Total**, and says who the purchase was for and who approved it.

An approval is for one staff member, can be used once and lapses after 30 minutes. It needs a connection to the server, so a till working offline cannot give the discount. The approval and the sale are both written to the audit log. Untick the box (or clear the ticket) to go back to full price.

### 2.3 Receipt and tax invoice

After the sale the receipt opens.

- **Print receipt** prints it on the 80 mm receipt printer.
- **View A4 Tax Invoice** shows a full-page invoice with the company's VAT and TIN numbers. Press **Download PDF** to
  save or email it.
- **Close** goes back to the till. The last sale stays at the bottom of the cart (*Retrieval*) with **Receipt** and
  **Invoice** buttons, in case the guest asks again.

![Receipt](images/pos-receipt.png)

![A4 tax invoice](images/pos-invoice-a4.png)

**A stock item is missing from a terminal?** Stock of the Restaurant, Cafe or Butchery departments that has no selling
price is listed under the menu as **In inventory, but cannot be sold yet**. Open **Inventory**, switch to **List view**,
press **Update** on the item and enter its **Selling price (USD)**. To price several at once, tick them and change their
selling price. The item then joins the menu.

![Stock waiting for a selling price](images/pos-stock-without-price.png)

### 2.4 Take payment in Rand or Pula

1. Before sending the order, change **Currency** to ZAR, BWP or another cash currency ([Module 8](#81-company-settings)). Prices are converted at the rate set by the
   administrator.
2. Type the amount tendered in that currency. The change is worked out in the same currency.

Here two croissants cost P231.20; the guest pays P250 and gets P18.80 change:

![A sale in Botswana Pula](images/pos-cart-bwp.png)

> Count the drawer per currency. At closing time the app expects each currency separately.

### 2.5 Charge a meal to a guest's room

On the **Restaurant** terminal a meal can go on the guest's bill instead of being paid now.

1. Add the items and any cooking notes (here *Medium rare, no mushrooms*).
2. Pick the waiter.
3. Tick **To Room?** under **Ticket Route**.
4. In **Room suite ledger**, pick the guest and room (only guests staying now are listed).
5. Press **Validate Room Charge**.

![Charging a meal to Suite 105](images/pos-room-charge.png)

The charge appears on the guest's folio ([3.3](#33-guest-ledger-the-guests-bill)) and their invoice in Billing.

**Charge it to a customer account instead.** Regular customers who settle at the end of the month have a customer
account ([6.6](#66-customer-accounts)). On any terminal except Entrance Gate and Suite Room Rate:

1. Add the items, as usual.
2. Tick **To Customer Account?** under **Ticket Route**.
3. In **Customer account**, pick the customer. Only active accounts are listed.
4. Press **Charge to Customer Account**. There is no payment method and nothing is paid at the till.
5. The receipt reads **CUSTOMER ACCOUNT - NOT YET PAID** and has a line for the customer's **signature**. Have them sign it, and keep it.

![Charging a meal to a customer account](images/accounts-pos-charge.png)

If the charge would take the customer over their credit limit, or the account is on hold or closed, the till says so
and nothing is printed or recorded: ask the customer to settle, or ask a manager. A charge needs a connection to the server
([2.9](#29-when-the-server-cannot-be-reached)).
Restaurant orders, room charges and table orders alike, also appear on the Kitchen board ([Module 4](#module-4-kitchen)).

### 2.6 Take payment for a stay

The **Suite Room Rate** terminal lists every booking that still owes money, instead of a menu.

1. Pick the **Suite Room Rate** terminal and open its session.
2. Find the guest (search, or filter by department or facility) and press **ADD TICKET** on their booking.
3. Choose the payment method and currency.
4. Press **Transmit Ticket Order**.

![Unpaid stays on the Suite Room Rate terminal](images/pos-suite-room-rate.png)

![Taking payment for a stay](images/pos-stay-payment.png)

### 2.7 Sell entrance tickets at the gate

The **Entrance Gate** terminal sells day-visitor tickets instead of a menu: **Adult**, **Child (9-17 yrs)** and
**Child (under 9)**, which is free. Visitors either walk in or drive in. For a car, the ticket records the vehicle's
registration number, so the gate can tell which car a ticket belongs to.

1. Pick **Entrance Gate** and open its session ([2.1](#21-open-a-till-session)).
2. Press **+** on each ticket type once per visitor. The **Entrance Ticket** panel on the right adds them up.
3. Choose the **Payment Method** and the **Gate Clerk** selling the ticket.
4. Under **Arrival**, leave **Walk-in** for visitors on foot. For visitors in a car, press **Drive-in** and type the
   **Vehicle Reg Number** as it reads on the number plate.
5. Optional: type a **Customer / Group Name**, for example the family's surname.
6. Check the **Currency**. For cash, type the **Amount Tendered**; the change is shown.
7. Press **Charge ... & Issue Ticket**. When only under-9s are coming in, the button reads **Issue Free Entry Pass**.

In this example a family of two adults and a teenager walks in and pays $13 with a $20 note:

![Entrance tickets for a walk-in family](images/entrance-walk-in.png)

Here two adults and a toddler drive in and pay by card. The registration number is filled in:

![Entrance tickets for a drive-in, with the vehicle's registration number](images/entrance-drive-in.png)

The receipt shows how the visitors arrived and, for a drive-in, the registration number. The registration number is
also printed on the A4 tax invoice.

![Entrance receipt for a drive-in](images/entrance-receipt.png)

After each ticket the panel goes back to **Walk-in** with an empty registration number, ready for the next visitors.
**Clear** does the same without selling.

> **Rules to stress:** a drive-in ticket cannot be issued without the registration number. Type only letters, digits,
> spaces and hyphens; capitals and extra spaces are fixed automatically, so `b 482  dkt` is saved as `B 482 DKT`. To
> find a car's ticket later, a manager searches the registration number in Sales or Transactions, with or without
> spaces ([7.2](#72-void-a-sale-or-take-items-back)).

### 2.8 Close the till at the end of the shift

1. On the terminal press **Close session**.
2. Count **all** the cash in the drawer, including the opening float, and type the total for each currency in
   **Cash counted (USD / ZAR / BWP)**, and for any other currency the Administrator has marked as cash at the tills.
3. If something is off, say why in **Notes**.
4. Press **Submit count and close**, then confirm.

![Closing the session with a cash count](images/pos-close-session.png)

The **Z-report** for the session opens. It shows the sales, voids and returns, the expected and counted cash per
currency and the difference (**Balanced**, **Short** or **Over**), the payments by method and the items sold. Download
it as **PDF** or **XLSX** for the cash-up envelope.

![Z-report](images/z-report.png)

In this example the drawer was $2.50 short in USD; the cashier wrote that in the notes. The terminal now shows as
closed until the next session is opened.

![The terminal after closing](images/z-report-after-close.png)

> **Rules to stress:** only the person who opened the session, or a manager, can close it. A cashier who made a
> mistake on a sale asks a manager to void it or take items back ([Module 7](#72-void-a-sale-or-take-items-back));
> they never "fix" it by ringing up a negative sale or by adjusting the count.

### 2.9 When the server cannot be reached

On a computer with the Crescent **client** installed ([INSTALL.md](../../INSTALL.md#working-offline)), a power cut or
network fault does not stop the till. A yellow banner reads **Working offline**, with the number of changes waiting.

1. Carry on selling at the till that is open. Receipts print as usual.
2. If you must close, do it as usual. The Z-report that shows is **provisional**; the real one appears once the
   server has the sales.
3. If you are signed out, sign in again with your own password. This works only if you signed in on this computer
   while connected in the last 7 days.
4. Leave the computer switched on and connected to the network. When the server is back, the banner turns blue
   (**Sending ... saved changes**) and then disappears. Nothing needs to be pressed.

Some things need the server and show a message instead: opening a till, charging a meal to a room or a customer account, taking payment for a
stay, voids and returns, and changes to bookings, stock or staff.

> **Rules to stress:** never delete the saved data or uninstall the client while the banner says changes are waiting.
> A manager checks **Offline · check** sales in Sales: they arrived after their till was closed, or stock had run out
> meanwhile, and the sale details say what to look at.

---

## Module 3: Front office

**Who:** Receptionists; Butler/Events for bookings.
**Goal:** the trainee can take a booking, find and update it, read a guest's bill, settle it, and prepare a quotation.

### 3.1 Make a booking

1. Go to **Bookings** and press **New Strategic Booking**.
2. Fill in the guest: **Guest Primary Name**, **Email Address** and **Contact Phone Number**.
3. Choose the **Service Division**: Accommodation, Conferencing, Meals, Weddings, Parties, Photo Shoot, Pool, Boma,
   Mini Island, Cafe or Restaurant.
4. In **Location Details / Spec Notes** say what is booked, for example *Suite 105*, *Conference Hall A, 40 delegates*
   or *Table 4 at 19:00*.
5. Pick the **Assigned Staff Host**, if any.
6. Set **Check-In / Start** and **Check-Out / End**, the **Pricing (USD Base)** and the **Billing Currency**.
7. Press **Confirm Booking & Alerts**.

![New booking form](images/booking-form.png)

The booking is saved as **Confirmed**, and a green banner records a confirmation notice for the guest. The app does
not send email itself, so confirm with the guest the way the resort normally does. Press **Acknowledge Alert** to
clear the banner.

![Booking confirmed](images/booking-confirmation.png)

### 3.2 Find and update bookings

Bookings show as cards or, with the button on the right, as a list. Search by guest, email, facility or booking ID,
and filter by department, facility or status.

To change a booking's status, use the status menu on its card: **Pending**, **Confirmed**, **Completed** (the guest has
left or the event is over) or **Cancelled**. Cancelled bookings are left out of revenue.

![Bookings as cards](images/bookings-grid.png)

![Bookings as a list](images/bookings-list.png)

### 3.3 Guest Ledger: the guest's bill

The **Guest Ledger** shows each guest's folio: the room or event price, POS charges put on the room, what has been paid
and what is still owed. The cards at the top count in-house guests, money collected, money outstanding and fully paid
folios. **Unpaid**, **Partial** and **Fully paid** filter the list.

1. Click a guest's row. Their folio opens on the right with every charge listed.
2. **POS Receipt** and **Tax Invoice** print or save the bill.

![A guest's folio](images/guest-ledger-folio.png)

### 3.4 Settle a guest's bill at check-out

1. With the folio open, press **Settle Guest Balance on POS**.
2. Check the balance, then choose the **Settlement payment mode** and the **Billing currency**.
3. Press **Confirm Settlement**.

![Settling the folio](images/folio-settle.png)

> Take the money **once**: either here or in Billing ([6.1](#61-invoices)). Both clear the same balance.

### 3.5 Quotations

Use a quotation to give a customer prices before they book, for example for a conference or wedding.

1. Go to **Quotations**.
2. Enter the **Customer name**, and email and phone if you have them. Choose the **Currency** and **Valid until** date.
3. Add lines: pick from **Add from price list**, or type a **Description**, **Qty** and **Unit price**. **Add line**
   adds another.
4. Write any **Notes / terms** to print on the quotation, such as deposit terms.
5. Press **Save quotation**.

![New quotation](images/quotation-form.png)

The quotation gets a number (for example *QUO-CRES-2026-0001*) and appears under **Saved quotations**. Click it to see
the lines.

- **PDF** downloads it to send to the customer.
- The status menu tracks it: **Draft**, **Sent**, **Accepted** or **Declined**.
- **Edit** changes it, unless it has been accepted.

![Saved quotation](images/quotation-saved.png)

### 3.6 The staff roster (view)

Receptionists and Finance can see who is on which shift under **Staff Roster**. Managers add shifts
([7.1](#71-staff-roster)).

---

## Module 4: Kitchen

**Who:** Chef/Kitchen.
**Goal:** the trainee can move orders through the kitchen board and knows what each column means.

The **Kitchen** board shows every order placed on the **Restaurant** terminal, both table orders and room charges.
Each card shows the order number, the table or room, the waiter, the items, cooking notes (yellow) and how long ago it
came in.

| Column | Meaning | Buttons on the card |
|---|---|---|
| **Pending** | New order, not started | **Start preparing**, **Pause** |
| **Processing** | Being cooked | **Ready for collection**, **Pause** |
| **Ready for Collection** | Plated, waiting for the waiter | **Mark collected**, **Send back** (to Processing) |
| **Paused** | On hold (guest asked to wait, item missing) | **Resume** |

1. When you start an order press **Start preparing**.
2. When it is ready press **Ready for collection**. The card shows who marked it ready and when.
3. When the waiter takes it press **Mark collected**. The order leaves the board.

![New orders waiting](images/kitchen-pending.png)

![An order ready for collection](images/kitchen-board.png)

> Read the yellow notes aloud during training: they carry the guest's cooking requests.

### 4.1 Daily Stock Count

Below the board, **Daily Stock Count: Kitchen** lists the Restaurant stock items with the quantity on record.

1. Count what is on the shelves and type each quantity in **Counted**. Items left blank are not counted. The **Difference** shows at once: *Matches*, or a shortage (red) or surplus.
2. Add a note if there is a reason (for example *spoiled in the cold room*).
3. Leave **Set stock to the counted quantities** ticked to correct the stock to your count, or untick it to record the difference only.
4. Press **Record count**. It gets a number such as *SC-00001* and is written to the audit log.

The banner shows whether the stock has been counted today and by whom. **Recent counts** lists the last five with every difference. A count cannot be edited or deleted. The **Cafe Bar** and **Butchery** terminals have the same count: press **Open Daily Stock Count** above the menu. Finance can read counts but not record one.

---

## Module 5: Stock

**Who:** Chef/Kitchen, Butcher/Cafe, Finance and managers.
**Goal:** the trainee can read stock alerts, check stock levels and record a delivery.

### 5.1 Low stock alerts

The red triangle in the top bar counts items at or below their minimum level. Press it to open the alert list: each
alert shows the current stock and the safety limit. **Locate SKU** finds the item in Inventory.

![Low stock alerts](images/low-stock-alerts.png)

### 5.2 Inventory

**Inventory** lists every stock item with its supplier, cost, selling price and a stock bar against its minimum level. Search by
name, SKU or supplier, and filter by department, supplier and stock status (**Healthy**, **Critical (at/below
minimum)**, **Out of stock**).

![Items at or below their minimum](images/inventory-critical.png)

The buttons on each card make quick corrections after a stock check: **-1** takes one unit off (breakage, spoilage),
**Delivery +5** adds five. Use them for corrections only. Record real deliveries under Goods Receiving
([5.3](#53-goods-receiving)), so there is a delivery record with a supplier and a cost.

**Generate Purchase Order** drafts an order for every low item, with suggested quantities, to help decide what to
order.

![Draft purchase order](images/purchase-order.png)

> **Careful:** **Dispatch & Update Stock** adds the order quantities to stock straight away, as if the goods had
> already arrived. In training, press **Close Draft**. On the live system, record the delivery in Goods Receiving when
> it arrives, and do not also dispatch the purchase order, or the stock is counted twice. **Bulk Intake +10** in the
> alert list also adds stock immediately.

To add a new stock item press **Add Strategic SKU**, fill in the name, SKU, division, opening stock, minimum level
(**Alert Floor Trigger**), **Unit Measure** (kgs, units, liters, bottles, boxes or cases), cost, **Selling Price (USD)** and supplier, and press **Commit SKU & Register Alert**. Many items at once can be
loaded with **Import XLSX**; **Template** downloads the spreadsheet layout to fill in.

**Selling on a terminal.** An item in the **Restaurant**, **Cafe** or **Butchery** division is sold at that division's POS
terminal (**Restaurant**, **Cafe Bar** or **Butchery**), so its **Selling Price** is required. The item appears on that
terminal's product list as soon as it is saved, at that price, and each sale takes it off the shelf. Items in other
divisions are not sold at a till, so their price is optional. An item added without a price earlier does not appear on a
terminal until you give it one: press **Update** on the item and enter the selling price.

![A new Cafe item on the Cafe Bar terminal](images/pos-stock-item-on-terminal.png)

![Adding a stock item](images/inventory-add-item.png)

**Selling price, and the View, Update and Delete buttons.** In the table view (the list icon beside the filters) each
item shows its **Selling price** and an **Actions** column:

- **View** (eye) shows everything about the item: cost, selling price and margin, stock value, what the tills have sold,
  and every issue of it to the Kitchen or Cafe Bar ([5.4](#54-issuing-stock-to-the-kitchen-and-cafe-bar)).
- **Update** (pencil) changes the name, SKU, department, supplier, unit, alert level, cost and selling price. Stock
  itself is changed by receiving, issuing or the **-1** and **+5** buttons, not here.
- **Delete** (bin) is described below.

When a menu item at a till sells from the stock item, its menu price is the selling price: changing it here changes it
at the till as well. An item that is not on the menu keeps the price as a list price only.

**Changing many selling prices at once.** Tick the box beside each item, or the box in the heading to tick the whole
page. A bar appears: choose **Set to a price (USD)**, **Increase by a percentage** or **Decrease by a percentage**,
enter the amount and press **Apply to selected**. Confirm the box that lists how many items change. Items that have no
price yet are skipped by a percentage change. The change is written to the audit log (**Bulk Selling Price**).

![Bulk selling price](images/inventory-actions.png)

**Deleting a stock item.** An Admin or General Manager can remove an item that was added by mistake or is no longer
used. Press **Delete** on the item and confirm; the box shows how much stock it still has. Other roles do not see the
button. A few rules:

- It cannot be undone, and the deletion is written to the audit log (**Delete SKU**).
- An item that a menu item sells from has a greyed-out **Delete**. Delete that menu item on its Point of Sale
  terminal first; its stock item stays in Inventory and can then be deleted.
- Past deliveries and sales keep their records. A delivery that was being captured for the item fails with a message,
  and the line must be removed.

### 5.3 Goods receiving

Record every delivery when it arrives, with the supplier's delivery note in hand.

1. Go to **Goods Receiving**.
2. Enter the **Supplier**, the **Delivery note / invoice no.** and the **Date received**.
3. For each item delivered, choose the **Item**, then enter the **Quantity** and either the **Unit cost (USD)** or the
   **Total cost (USD)** for the line. Whichever you type, the other is worked out: copy the line total from the
   supplier's invoice, or the price per unit from the price list. **Add line** adds another item. An item that is not
   listed must be added under Inventory first.
4. Add **Notes** if needed (damaged goods, short delivery).
5. Check the **Total cost** at the bottom (the sum of the line totals) against the supplier's note and press **Receive goods**.

![Recording a delivery](images/receive-goods.png)

The delivery gets a GRN number and the stock goes up at once. **Received goods** below keeps the history; search it by
GRN, supplier or item. A delivery cannot be deleted, so check the lines before pressing the button.

![Delivery recorded](images/received-goods-list.png)

### 5.4 Issuing stock to the Kitchen and Cafe Bar

**Who:** Admin, General Manager, Chef/Kitchen and Butcher/Cafe issue stock. Finance can see the issues.

Stock that leaves the store to make meals and drinks is issued, so that stock on hand stays right and nothing
disappears unexplained.

1. Go to **Stock Issuing** (under Operations). Under **Issue stock**, choose **Issue to**: **Kitchen** or **Cafe Bar**. **For**
   fills in as *Meal production* or *Beverage production*; change it if needed.
2. Check the **Date** and enter who **Collected** the stock.
3. Choose each **Item** (the list shows what is in stock) and the **Quantity**. **Add line** adds another item. The cost
   of the stock issued is shown below.
4. Press **Issue stock** and confirm. The stock comes off the shelf at once, and the issue gets a number such as
   *ISS-CRES-00001*. You cannot issue more than is in stock.

When the shift or the batch is finished, **close** the issue:

1. Click the issue to open it and press **Close this issue**.
2. For each item enter how much came **Returned** to the store and how much was **Wasted** (spoiled, spilt, dropped).
   Whatever is left is recorded as **Used**.
3. Press **Close issue** and confirm. Returned stock goes back on the shelf. A closed issue cannot be changed.

![Stock Issuing](images/stock-issuing.png)

- The two boxes above the list total each destination's **Issued**, **Used** and **Wasted** cost for the period and
  filters chosen. Filter by date, destination, status (**Open** or **Closed**) or search; **Export CSV** saves the lines.
- An issue made by mistake: close it with everything **Returned**.
- Every issue and closing is written to the audit log (**Issue Stock**, **Close Stock Issue**), and **View** on an item in
  Inventory lists its issues.
- Issuing needs a connection to the server, like Goods Receiving: a client computer that is **Offline** cannot issue
  stock ([2.9](#29-when-the-server-cannot-be-reached)).

### 5.5 Supplier Management

**Who:** Admin, General Manager and Finance keep the register. Chef/Kitchen and Butcher/Cafe can look suppliers up.

**Suppliers** (under Operations) is the register of the companies that supply the resort: who to call, what they supply
and the payment terms agreed.

1. Under **Register a supplier**, enter the **Supplier name**, choose what they supply, the **Payment terms** and
   the contact details, then press **Register supplier**. Names are unique, so a name already in the register is refused.
2. Names already used on stock items or deliveries but not yet in the register are listed under **Not yet registered**.
   Press **Register** beside one to start its form with the name filled in.
3. The table shows each supplier's stock items (with how many are low), deliveries and the value received. Search, or
   filter by category and status, and **Export CSV** saves the list.

![Supplier Management](images/suppliers.png)

- **View** shows the supplier's details, the stock items they supply and their latest deliveries.
- **Edit** changes the details. If you rename a supplier, its stock items take the new name and the old name is kept, so
  earlier deliveries still count.
- **Deactivate** marks a supplier you no longer use. Its history stays, and the supplier is no longer suggested when you add
  stock or record a delivery.
- **Delete** is for a supplier registered by mistake. A supplier with stock items or deliveries cannot be deleted; deactivate
  it instead.
- Registering, editing and deleting are written to the audit log, and need a connection to the server.

---


### Requisitions

Use **Requisitions** (Operations menu) to ask for something to be bought.

1. Press **New requisition**. Enter a **title**, the **department**, the date it is **needed by**, the **priority** and **why it is needed**.
2. Add each item with its quantity, unit and estimated cost each. The estimated total updates as you type.
3. Press **Submit for approval**. The requisition gets a number such as REQ-00001.

Every requisition is approved in the same order:

1. **General Manager**
2. **Finance or Finance Manager** (either one)
3. **Accountant or Director** (either one can give the final approval)

Open a requisition to see the steps, who approved each one and their notes. An approver opens the **Needs my action** tab, reads the request, and presses **Approve**, **Flag for clarification** or **Reject**.

- **Approve** signs the step. The approver's name, role and the time appear with a **QR code**, their digital signature. Scan it with a phone camera to open a page that checks it against the Crescent system: a valid code shows who approved, as what, and when; a made-up or altered one fails.
- **Flag for clarification** asks the person who raised the requisition a question (you must write it). The requisition stops until they answer. The requester sees it under **Needs my action**, types an answer and presses **Send answer**. It then goes back to the approver who asked, who approves (and it moves on to the next approver) or rejects.
- **Reject** needs a reason and ends the requisition.

You cannot approve, flag or reject your own request, and a step cannot be skipped. A General Manager's own requisition starts at Finance.

**Changing a requisition.** The person who raised it can press **Edit this requisition** until the first approver has approved it. Once an approver has signed, it is locked, except when it is flagged: then the requester presses **Change the requisition and answer**, edits it and sends the answer together. A change cancels the approvals already given (their QR codes then show **Superseded**) and the requisition starts again with the first approver, because they approved something different. Answering without changing anything keeps the approvals.

**Paying out and accounting for it.** After the last approval a requisition shows **Approved**. The **Treasurer** or the **Finance Manager** (never the person who raised it, and a Finance Manager never one they approved themselves) then:

1. Presses **Record disbursement** under **Needs my action**: the amount paid (no more than approved), the method, the reference (transfer, cheque or mobile payment number; not needed for cash) and the date. The requisition becomes **Disbursed**.
2. Once the money has been used, presses **Record acquittal**: the amount **spent** (with the receipts or invoices that support it) and the amount **returned**. Spent plus returned must equal what was paid out. The requisition becomes **Acquitted** and is closed.

Every step is audited. An approved requisition can be downloaded as a PDF at any point; once paid out or acquitted, the PDF also shows the disbursement and the acquittal. The requisition's progress (three approvals, disbursement, acquittal) is shown at the top of each requisition. Managers also see a **Requisitions** section on the Dashboard: what needs their action, what is in approval, what is approved and waiting to be paid out, what has been paid out and still needs acquitting, and what has been acquitted. Requisitions need a connection to the server.

## Module 6: Billing and finance

**Who:** Finance, Receptionists (invoices) and managers.
**Goal:** the trainee can settle a guest invoice, raise an invoice by hand, read Z-reports and run reports.

### 6.1 Invoices

When a meal is charged to a room, the app raises a **Draft** invoice for that guest with the room price and the POS
charges, and adds later charges to it. **Billing** lists all invoices; search them and filter by department, facility
and status. **Export ... as PDF / XLSX** exports the list.

To settle an invoice:

1. Click the invoice on the left.
2. Check the lines and the total.
3. In **Amount due**, choose the invoice currency and payment method. For cash, enter the cash received.
4. Press **Execute Settlement Payout**.

![A draft invoice](images/billing-invoice.png)

The invoice is marked paid (**Cleared**) and the guest's folio is cleared too. **Download PDF** or **Download XLSX**
gives the customer a copy.

![A paid invoice](images/billing-paid.png)

To raise an invoice by hand, press **Compile Room Ledger Invoice**, pick the guest's check-in (or type a recipient),
choose the currency, add the lines, and press **Synthesize Ledger Draft**.

![Compiling an invoice by hand](images/billing-compile.png)

### 6.2 Z-reports

**Z-Reports** lists every closed till session: terminal, cashier, when it closed, receipts, net sales and the cash
result (**Balanced**, **Short** or **Over**, with the amount). Filter by date, terminal, cashier or cash result, and
**View**, download as **PDF** or **XLSX**. Check every Short or Over against the cashier's note.

![Z-report list](images/z-reports-list.png)

### 6.3 Analytics

**Analytics** shows revenue by service and department over time. Filter by department, facility and status, choose the
period on the chart, and export with **Export Excel Formats**. The two buttons at the top open the daily revenue trend
and the consolidated revenue reports.

![Analytics](images/analytics.png)

### 6.4 Reports

1. Go to **Reports** and choose the period: **Today**, **Last 7 days**, **Last 30 days**, **This month**, **Last
   month**, **This year**, **All time**, or your own **From** and **To** dates.
2. Find the report. Some can be narrowed, for example by department or point of sale.
3. Press **View** to read it on screen, **PDF** to download it, or **Excel** for a spreadsheet.

Reports cover revenue, departments, POS terminals, sales (with voids, returns and payment methods), Z-reports,
invoices, quotations, bookings, stock, goods received, stock issuing and the staff roster with hours.

**Stock reports.** Under **Stock** there are two reports on stock issued to the Kitchen and Cafe Bar ([5.4](#54-issuing-stock-to-the-kitchen-and-cafe-bar)). Choose a **Destination** to narrow either one to the Kitchen or the Cafe Bar.

- **Stock Issuing** lists every issue in the period (who collected it, its status and cost) with its items, and totals the cost issued, used and wasted for each destination.
- **Stock Usage and Wastage** shows, by item and over time, what was used and what was wasted, with the percentage wasted. Only **closed** issues are counted, because stock that is still out has not yet been recorded as used, returned or wasted. Close issues first for complete figures.

![Reports](images/reports.png)

![The Sales Report](images/report-sales.png)

![The Z-Report Summary](images/report-z-summary.png)

![The Stock Usage and Wastage Report](images/report-stock-usage.png)

### 6.5 Expenses

**Who:** Admin, General Manager and Finance. The page is under **Admin** in the left-hand menu; other roles do not see it.

Use **Expenses** to record what the resort spends and to see where the money goes.

**Capture an expense**

1. Go to **Expenses**. Under **Capture an expense**, enter the **Date** the cost was incurred.
2. Choose the **Category** (for example *Utilities*) and the **Department / cost centre** that carries the cost.
3. Enter the **Supplier / payee** and a **Description**.
4. Enter the **Amount** and its **Currency** (US dollars, Rand, Pula or a currency added in Settings). The page shows what it is recorded as in US
   dollars, using the rate in Settings at the time. That rate is kept with the expense.
5. Choose the **Payment method**, type the supplier's **Invoice / reference no.**, and set the **Status**:
   **Pending** (waiting for approval), **Approved**, or **Paid**.
6. Press **Save expense**. It gets a number such as *EXP-CRES-00001*, and your name is recorded as the person who
   captured it.

**Find and total expenses**

- **Find expenses** narrows the list by period (**This month**, **Last 30 days**, **This year**, **All time**, or your
  own **From** and **To** dates), **category**, **department** and **status**. The search box looks in the payee,
  description, reference and number. **Reset filters** goes back to this month.
- The figures above the list always follow the filters: **Total spend**, **Paid**, **Still to pay** (pending and approved)
  and the **Average expense**. Below them, **Spend by category**, **Spend by department** and **Spend by month** show
  where the money went. All totals are in US dollars.
- **Export CSV** saves the expenses shown.

![Expenses](images/expenses.png)

**Correct or remove an expense**

- **Edit** loads the expense into the form. Change what is wrong and press **Save changes**. The status menu in the list
  changes **Pending**, **Approved** and **Paid** without opening the form.
- **Delete** (Admin and General Manager only) asks you to confirm. Its number is not used again.
- Every capture, edit and deletion is written to the **Audit Logs**, with who did it and what changed.

> Expenses need a connection to the server. A client computer that is **Offline** cannot capture or change them
> ([2.9](#29-when-the-server-cannot-be-reached)): wait until it is back online.

### 6.6 Customer Accounts

**Who:** Admin, General Manager and Finance. The page is under **Finance** in the left-hand menu. Tills can charge to an account, but cashiers and
receptionists cannot see the accounts' details or balances.

Use **Customer Accounts** for customers who charge meals and drinks and pay later, usually at month end. Each account has a
balance: what has been charged to it at the tills, less the payments received.

**Open an account**

1. Go to **Customer Accounts** and press **New account**.
2. Enter the customer or company **name** (names are unique), whether it is an **Individual** or a **Company**, and the contact person, phone, email, address and tax number.
3. Set the **Credit limit (USD)**. Leave it blank for no limit. A till will not charge beyond it.
4. Choose the **Payment terms** (for example *Month end*) and press **Open account**. It gets a number such as *CA-00001*.

To **put an account on hold** (nothing can be charged until it is Active again) or **close** it, press **Edit** and change the **Status**.
An account with charges or payments is closed, not deleted.

**Follow the balances**

- The figures at the top show the **total owed to us**, the amount **older than 30 days**, and how many accounts are **over their credit limit**.
- The list shows each account's balance and how much of it is over 30 days. Payments settle the oldest charges first.
- **Open** shows the account's statement for a month: the opening balance, every charge (with the receipt number and what was bought), every payment, and the balance due. Use the arrows to move between months.

![An account's statement](images/accounts-statement.png)

**Record a payment**

1. Press **Payment** on the account. A window opens with every **order due**: its number, date, terminal, what was bought and what is still owing, with the **Balance due** underneath. Payments settle the oldest orders first.
2. Choose the **Payment method** and the **Currency** (it is recorded in US dollars at the rate in Settings).
3. Type the **Amount tendered**. It starts at the whole balance, so just press **Record payment** to clear the account. Type less for a part payment, or press **Pay in full** to put the balance back. The window shows how much is applied and the balance after.
4. If the customer hands over more than is owed, only the balance is taken and the window shows the **Change to give back**.
5. Add the deposit slip or transfer number as the **Reference**, then press **Record payment**. It gets a receipt number such as *AR-00001*, and the account shows *The account is cleared* when nothing is left.

![Recording a payment](images/accounts-payment.png)

A payment cannot be edited. If one was entered wrongly, an Admin or General Manager deletes it (**Delete** beside it on the statement) and it is recorded again.

**Month-end statements**

On the **Month-end statements** tab, pick the month. Every account that had a balance or activity is listed with its opening balance, charges, payments and balance due.
**Print** gives a page to send to the customer, and **Export CSV** saves the table.

![Month-end statements](images/accounts-month-end.png)

**Voids and returns.** A sale voided or returned in Sales comes off the account's balance. It is a credit for the customer, not a refund of cash.
Everything is written to the **Audit Logs**: opening, changing and deleting accounts, each charge, and each payment.

> Customer accounts need a connection to the server. A client computer that is **Offline** cannot charge to an account or change one ([2.9](#29-when-the-server-cannot-be-reached)).

---

## Module 7: Managers

**Who:** General Managers and Admins.
**Goal:** the trainee can log shifts, void and refund sales correctly, and check what happened.

### 7.1 Staff roster

1. Go to **Staff Roster** and press **Log Shift**.
2. Enter the **Staff Legal Name**, **Duty / Desig Role**, **Operational Wing** (department), **Shift Segment**,
   **Emergency Mobile** and **Base Hourly Rate (USD)**. The wings are Reception, Kitchen & Restaurant, Events &
   Weddings, Cafe Bar, The Crescent Butchery, Entrance Gate and Conferences.
3. Press **Commit Roster Row**.

![Logging a shift](images/roster-form.png)

Type the hours each person worked in **Hrs Registered**; the estimated pay updates. Roster rows cannot be deleted.

![The staff roster](images/roster-list.png)

### 7.2 Void a sale or take items back

**Sales** lists every sale from every terminal, with totals for sales, returns, voids and net sales, and a total per
terminal. Filter by date, terminal and status, search by receipt, customer, vehicle reg, item or cashier, and export to
PDF or Excel.

![Sales](images/sales-list.png)

**Return** gives back some items from a sale (the guest sent a drink back):

1. Press **Return** on the sale.
2. In **Return now**, enter how many of each item come back. The refund is shown.
3. Give a **Reason**.
4. Untick **Put the items back into stock** if they cannot be sold again.
5. Press **Process return** and confirm.

![Taking an item back](images/sales-return.png)

**Void** cancels the whole sale (rung up twice, or by mistake):

1. Press **Void** on the sale.
2. Give a **Reason**, and choose whether the items go back into stock.
3. Press **Void sale** and confirm.

![Voiding a sale](images/sales-void.png)

Neither can be undone. Both show on the sale, in Transactions, on the Z-report and in the audit log, with your name and
the reason. A sale that has had a return cannot be voided, and a payment for a stay can only be voided.

![Sales after a return and a void](images/sales-after.png)

### 7.3 Transactions

**Transactions** lists every sale, room charge, return and void in time order, with who did it, the payment and the
amount. Filter by date, terminal and type, and **Export CSV**.

![Transactions](images/transactions.png)

### 7.4 Audit logs

**Audit Logs** records every action by every user: sign-ins and sign-outs, sales, voids, settlements, closed sessions,
stock changes and user changes. Filter by user, department, action and role, or search. **Export CSV** saves what is
shown; **Insert Audit Note** adds a manual note, for example after a cash check. Entries cannot be edited or deleted.

![Audit logs](images/audit-logs.png)

---

## Module 8: Administrators

**Who:** Admins.
**Goal:** the trainee can set up the company, manage staff accounts and terminals, and handle password resets.

### 8.1 Company settings

1. Go to **Settings**.
2. Enter the **Company name**, **Company address**, **Contact number**, **Email**, **VAT number** and **TIN number**.
   The preview on the right shows how they print on receipts.
3. Set the **VAT rate (%)** and the exchange rates: **South African Rand (ZAR)** and **Botswana Pula (BWP)**, as units
   per 1 USD. Leave BWP blank to hide Pula.
4. Tick **Prices include VAT** if menu prices include VAT; receipts and invoices then show the VAT contained in the
   price. VAT is never added on top. Leave it unticked to charge and show no VAT.
5. Press **Save settings**.

![Company settings](images/settings.png)

Update the exchange rates whenever the resort changes them. Sales already made keep the rate they were made at.

**Adding a currency.** Under **Other currencies**, enter the three-letter **Currency code** (for example *ZMW*), the
**Currency name**, its **Symbol** and the **Rate (per 1 USD)**, which is how many of that currency make one US dollar. Tick
**Accept as cash at the tills** if cashiers may take it in the drawer, press **Add currency**, then **Save settings**.

- A cash currency appears in the till's **Currency** list, and every session asks for its opening cash and its count. A
  session that was already open when the currency was added asks for its count at closing too (type 0 if none).
- A currency without the cash tick can still be used for invoices, quotations and expenses.
- Change its rate in the table whenever it moves. Past sales, invoices and expenses keep the rate they were made at.
- A saved currency cannot be deleted, because past records refer to it. Untick **In use** to stop using it.

![Adding a currency](images/settings-currencies.png)

### 8.2 Add a staff account

1. Go to **User Management** and press **Add user**.
2. Enter the **Full name**, **Email** and a first **Password**, and choose the **Role**.
3. For a Cashier or Receptionist, tick the **POS terminals** they may use.
4. Press **Create user**. Give the person their password in private and ask them to change it at first sign-in.

![Adding a staff account](images/add-user.png)

The list shows each user's role (change it with the menu), terminals, last sign-in and status.

- **Reset** sets a new password.
- **Suspend** blocks a person who has left. Accounts are suspended, not deleted, so their history stays.

![Staff accounts](images/users-list.png)

### 8.3 Assign POS terminals

Press **Assign** in a Cashier's or Receptionist's **POS terminals** column. Tick the terminals and press **Save
terminals**. With nothing ticked, the person cannot sell.

![Assigning terminals](images/assign-terminals.png)

### 8.4 Password reset requests

When someone uses **Forgot password?**, their request appears at the top of User Management.

1. Check it is really them, in person or by phone.
2. Press **Set new password**, type a new password and press **Save password**.
3. Give them the password in private, and ask them to change it after signing in.

**Dismiss** removes a request you did not make or will not act on.

![A password reset request](images/users-reset-request.png)

![Setting a new password](images/reset-password.png)

---

## Practice day

Run this on the training server with each trainee in their own role. Each step lists what to check afterwards.
Swap the names for your own sample guests and stock.

| # | Who | Task | Check |
|---|---|---|---|
| 1 | Receptionist | Book Suite 105 for three nights from today for a sample guest, $480 in USD. Book a restaurant table for tonight. | Both bookings show **Confirmed** on the Dashboard. |
| 2 | Cashier | Open the Cafe Bar with a float of $100 and P200. Sell two coffees and a croissant for cash in USD, giving change. Print the receipt. | The receipt shows the right change and *Served by* the cashier. |
| 3 | Cashier | Sell a croissant for Pula cash. Sell another order by card. | Change is shown in Pula. |
| 4 | Cashier (gate) | Open the Entrance Gate. Sell tickets to a family walking in, for cash with change, and to a car of visitors driving in, by card with its registration number. | The drive-in receipt shows **Drive-in** and the registration number; the walk-in receipt shows **Walk-in** and no registration number. |
| 5 | Receptionist | On the Restaurant, charge a dinner with a cooking note to the Suite 105 guest. Ring up a table order paid by card. | The charge is on the guest's folio. |
| 6 | Chef | Start preparing the room-service order, mark it ready, then collected. Pause and resume the table order. | Each order moves to the right column. |
| 7 | Chef | Receive a delivery of two low items with a delivery note number. | Stock goes up; the low stock count falls. |
| 8 | Manager | Take one drink back from the table order (not back into stock) and void the card sale with a reason. | Both show in Sales, Transactions and Audit Logs. |
| 9 | Cashier | Close the Cafe Bar. Count the drawer and enter one currency $2.50 short, with a note. | The Z-report shows the void and **Short -2.50**. |
| 10 | Finance | Settle the Suite 105 guest's invoice by card. Run today's Sales Report and Z-Report Summary. | The folio shows **Fully paid**; the report totals match the Z-reports. |
| 11 | Receptionist | Prepare a conference quotation with two lines and deposit terms, and download the PDF. Mark it **Sent**. | The quotation has a number and the PDF opens. |
| 12 | Admin | Handle a password reset request and suspend a leaver's practice account. | The user cannot sign in while suspended. |

## Sign-off checklists

Tick each item when the trainee has done it alone, without help. Keep the signed copy on their staff file.

**Everyone**

- [ ] Signs in and checks their name in the top bar
- [ ] Changes their own password
- [ ] Opens My activity and finds their last action
- [ ] Knows the 15-minute automatic sign-out and signs out when leaving
- [ ] Knows what Offline means and what to do

**Cashier**

- [ ] Opens a session with the correct float in each currency
- [ ] Rings up a cash sale with change, a card sale and a sale in ZAR or BWP
- [ ] Picks the right clerk or waiter, and adds a note to an item
- [ ] Charges a sale to a customer account, gets the receipt signed, and knows what to do when the till refuses the charge
- [ ] At the Entrance Gate, issues tickets to walk-in and drive-in visitors, with the vehicle's registration number
- [ ] Prints a receipt and shows an A4 tax invoice
- [ ] Closes the session with a correct count and reads the Z-report
- [ ] Knows what to do when the banner says **Working offline**, and what cannot be done meanwhile
- [ ] Knows to call a manager for a wrong sale

**Receptionist** (Cashier items for their terminals, plus)

- [ ] Makes a booking and changes its status
- [ ] Charges a meal to a room
- [ ] Takes payment for a stay on Suite Room Rate
- [ ] Opens a guest's folio and settles it once
- [ ] Prepares and downloads a quotation

**Chef/Kitchen**

- [ ] Moves an order through Pending, Processing, Ready for Collection and collected
- [ ] Pauses and resumes an order, and sends one back
- [ ] Reads the low stock alerts
- [ ] Records a delivery in Goods Receiving
- [ ] Issues stock to the Kitchen, then closes the issue with returned and wasted quantities
- [ ] Knows not to dispatch a purchase order for goods that have not arrived

**Butcher/Cafe**

- [ ] Sells on their terminal and closes the session
- [ ] Checks stock levels and records a delivery
- [ ] Issues stock to the Cafe Bar and closes the issue
- [ ] Looks up a supplier's contact and payment terms in Suppliers

**Butler/Events**

- [ ] Makes an event booking with the right department and host
- [ ] Sells on a terminal

**Finance**

- [ ] Settles an invoice in the right currency and method
- [ ] Reviews Z-reports and follows up Short and Over
- [ ] Runs, views and downloads reports for a period
- [ ] Captures an expense, finds it again with the filters, and reads the totals by category and month
- [ ] Opens a customer account with a credit limit, records a payment against it and prints the month-end statement
- [ ] Runs the Stock Issuing and Stock Usage and Wastage reports for a month, and knows why open issues are left out of usage

**General Manager**

- [ ] Registers a supplier, renames one, and knows why a supplier with deliveries is deactivated, not deleted
- [ ] Logs a shift and enters hours
- [ ] Processes a return and a void with a reason
- [ ] Reads Transactions and Audit Logs
- [ ] Captures and corrects an expense, and deletes one entered by mistake
- [ ] Puts a customer account on hold, and explains why an account with charges is closed rather than deleted
- [ ] Closes a session that a cashier left open
- [ ] Finds the **Offline · check** sales in Sales and reads why they were flagged
- [ ] Deletes a stock item added by mistake, and knows why a menu item's stock cannot be deleted
- [ ] Updates an item's selling price, and changes the prices of several items together

**Admin**

- [ ] Updates company settings and exchange rates
- [ ] Adds a currency, and knows how to stop using one
- [ ] Creates a user, assigns terminals, resets a password and suspends a user

Trainee: __________________  Trainer: __________________  Date: __________

---

## Problems and questions

### I cannot see a page that a colleague can see

Pages depend on the role ([Who uses what](#who-uses-what)). If you need a page for your work, ask an administrator to
check your role.

### The terminal I need is not listed on Point of Sale

Cashiers and Receptionists only see the terminals assigned to them. An administrator adds it
([8.3](#83-assign-pos-terminals)).

### The top bar says Offline

The computer cannot reach the server. A yellow banner explains that changes are not saved until the connection
returns. Keep the page open, do not refresh it, and tell IT or a manager. Check the network cable or Wi-Fi first.

### A red banner says "Your last change was not saved"

The server did not accept the change, for example because someone else changed the same thing first or stock ran out.
The screen now shows the latest data. Check it and do the step again.

### The item cannot be sold because it is out of stock

Stock cannot go below zero. If the item is really there, record the delivery under Goods Receiving or ask someone
with Inventory access to correct the count.

### The gate will not issue a drive-in ticket

Type the vehicle's registration number under **Arrival**. It may hold only letters, digits, spaces and hyphens, up
to 20 characters. If the visitors came on foot after all, press **Walk-in**.

### "Close session" is greyed out

Only the person who opened the session, or a manager, can close it. Hover over the button to see who opened it.

### I made a mistake on a sale

Do not ring up another sale to cancel it. Ask a manager to void the sale or take the items back
([7.2](#72-void-a-sale-or-take-items-back)); they need the receipt number and the reason.

### My count does not match at closing

Count again, including the opening float, per currency. If it still differs, enter what is really in the drawer and
explain in **Notes**. The Z-report shows the difference and the manager follows it up.

### I was signed out by myself

Nobody touched the app for 15 minutes. Sign in again. Your saved work is still there.

### The receipt does not print

See [Receipt printer](../../INSTALL.md#receipt-printer-pos-80c-80mm) in INSTALL.md. Meanwhile, the last sale's
receipt can be shown again from the *Retrieval* box under the cart, or downloaded as an A4 invoice.

### Can I delete a staff member, a roster row, a delivery or an audit entry?

No, by design: they are part of the record. Suspend a staff account instead, and correct stock with a new delivery or
an inventory correction. The one exception is a stock item, which an Admin or General Manager can delete
([5.2](#52-inventory)) when nothing on the menu sells from it.

### I forgot my password

Use **Forgot password?** on the sign-in screen ([1.2](#12-forgot-your-password)) and see an administrator.

---

## Updating this guide

The screenshots are generated, not taken by hand. After a release changes the screens, run
[`capture/capture.sh`](capture/README.md) to remake them all on a throwaway copy of the app, then update any text
here that describes a changed screen.
