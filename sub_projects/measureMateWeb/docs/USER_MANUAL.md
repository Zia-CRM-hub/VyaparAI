# MeasureMate user manual

Four short guides. Pick yours:

1. [Super admin (platform owner)](#1-super-admin-guide-platform-owner)
2. [Shop owner (shop admin)](#2-shop-owner-guide-shop-admin)
3. [Staff user](#3-staff-user-guide)
4. [Customer](#4-customer-guide)

## Before you start

- **Shop site:** `https://zia-crm-hub.github.io/VyaparAI/measuremate/` (owners and staff).
- **Platform admin page:** a separate address that is **not linked from the shop site**. The super admin shares it privately: `.../measuremate/platform-admin.html`. Do not post it publicly.
- **Demo mode.** Until the backend is connected (see [../backend/SETUP.md](../backend/SETUP.md)), the site runs on sample data kept in your own browser. Demo codes: platform admin `super-demo-1`; shop `S0001` with `OWNER-2468` (owner) or `STAFF-1357` (staff).
- **Signing in.** Super admin: the admin code, on the platform admin page. Owner and staff: **Shop ID** (like `S0001`) plus **access code** (like `ABCD-EFGH`). Capitals, dashes and spaces do not matter.
- Five wrong tries lock that sign-in for 10 minutes. You are signed out after 30 minutes without activity. Work is saved as you go.
- **Two things are off for every shop until the super admin switches them on:** the **Reports** tab and the in-app **User manual**. If you cannot see them, that is why.

---

## 1. Super admin guide (platform owner)

You create shops, give owners their sign-in, choose each shop's features, and see everything. Nothing you do deletes data.

### Sign in

1. Open the **platform admin page** (shared with you privately). It asks for the admin code only.
2. Enter the code you set as **SUPER_CODE** in Apps Script and press **Sign in**.

To change the admin code, edit **SUPER_CODE** in the Apps Script project settings. Every admin session ends at once.

### Overview tab

- Tiles: shops, customers, active orders, money collected (30 days and all time), money still to collect.
- **Needs attention** lists shops that are switched off, whose plan ends within 14 days or has ended, with many overdue orders, or where nobody has signed in for 30 days. Click one to open it.
- The shop table shows each shop's numbers. **Refresh figures** recalculates them, one shop at a time.

### Create a shop and hand it over

1. **Shops > New shop** (or **Create a shop** on Overview).
2. Enter shop name, owner name, owner mobile (used for WhatsApp), optional owner email and optional **plan ends on** date.
3. Choose the **features** and **limits** (staff users allowed, customer limit; 0 means none or no limit). New shops start with **Reports** and **User manual** off.
4. Press **Create shop and show owner code**. This makes the shop's own private Google Sheet.
5. The next screen shows the **Shop ID** and the owner's **access code, once only**. Press **Copy message** or **Send on WhatsApp** and send it at once.
6. The owner signs in and must choose their own code. After that nobody, including you, can see it.

> The code cannot be shown again. If it is lost, open the shop and press **New code** next to the owner.

### Manage a shop (Shops > click the shop)

| Section | What it does |
|---|---|
| Open the shop (support mode) | Work inside the shop as its owner with every feature on, for 2 hours. A bar reminds you; **Back to platform admin** leaves it. Every use is recorded. |
| Open its Google Sheet | Opens the shop's raw data in Google Sheets. |
| Access control | **Switch off**: everyone in the shop is signed out at once and cannot sign in. **Close shop**: the same, for a shop that has left. **Switch on** restores it. **Plan ends on**: sign-in stops after that date. |
| Features and limits | Tick or untick: measurements, orders, payments, WhatsApp, print slips, CSV export, **reports**, staff access, **user manual**. Payments need Orders. Save; it takes effect the next time the shop opens or refreshes the app. Switching something off hides it and keeps the data. |
| Team and access codes | Add owners or staff, edit staff permissions, **New code** (old code stops, person signed out), **Switch off / on** a person. |
| Shop profile | Name, owner details, your private notes. |
| Recent activity | Latest audit entries for this shop. |

#### Enabling Reports or the User manual for a shop

1. Shops > the shop > **Features and limits**.
2. Tick **Reports** and/or **User manual**.
3. **Save features and limits**. The shop sees the change when it next opens or refreshes the app.

### Customers, Money and Reports tabs

- **Customers**: customers from every shop with orders, amount billed and balance. Search by name or phone, filter by shop, download CSV.
- **Money**: every payment across shops. Filter by shop, method, dates or customer; see totals; download CSV.
- **Reports**: all shops or one. Money in over six months, collected and still-to-collect by shop, how customers pay, orders by status, best customers, biggest balances, three CSV downloads.
- The first time you open these tabs the app loads each shop in turn; a blue bar shows progress.

### Backend tab

- **Google Sheets**: links to the **MeasureMate Control** sheet (shops, users, audit) and to every shop's data sheet.
- **Audit log**: who did what and when (sign-ins, shop and user changes, code resets, support mode). Filter by shop; CSV download. Codes are never in the log.

> Customer details are personal data. Open shop data only when you need to, and protect the Google account with 2-step verification.

---

## 2. Shop owner guide (shop admin)

You run one shop. You see everything the platform has switched on for it, and you can add staff.

### First sign-in

1. Open the shop site. Enter your **Shop ID** and the **access code** you were sent. Tick *Keep me signed in* only on your own device.
2. Choose **your own access code**: at least 8 letters and numbers, with at least one of each. Type it twice. Remember it: it cannot be looked up.

### Daily work

| Tab | Use it to |
|---|---|
| Home | See active orders, overdue, due in 3 days, ready to collect and balance to collect. Tap a tile or row to open it. |
| Customers | Search by name or phone. **Add customer** with name, mobile, email, address, notes. Open a customer to see measurements and orders, edit, WhatsApp, or delete (only if there are no orders). |
| Measurements | Inside a customer: **Add** or **Update (new version)**. Choose the garment and inches or cm. Every save is a new version; old versions stay in History. |
| Orders | **New order**: pick the customer, add items (garment, quantity, rate), delivery and trial dates, optional advance and how it was paid. Open an order to change status (Received, Cutting, Stitching, Trial, Ready, Delivered, Cancelled), add payments, **Print slip** or send a **WhatsApp update**. |
| Reports | *Only if the super admin has switched Reports on for your shop.* Totals, money in over six months, how customers pay, best customers, balances to collect. |
| Settings | Shop details for slips, team, exports, your access code, the user manual (if enabled), theme and sign out. |

Tabs or buttons you cannot see are switched off for your shop. Ask MeasureMate support to enable them.

### Add and manage staff

1. **Settings > Team and access codes > Add person**. Enter the name.
2. Tick what they may also do: **record and remove payments**, **delete customers and orders**, **export CSV**. Customers, measurements and orders are always allowed.
3. **Create and show code**. Send the Shop ID and code with **Copy message** or **WhatsApp**. It is shown once.
4. Later: **Edit** permissions, **New code** (they are signed out and get a fresh code), **Switch off** when someone leaves.

You can add as many staff as your plan allows; an error appears at the limit.

### Keep it safe

- Never share your code. Give each person their own.
- Change yours under **Settings > My access code** if you think someone has seen it.
- **Sign out** on shared devices.

---

## 3. Staff user guide

You work in one shop with your own code. Your owner decides what you can do.

1. Open the shop site. Enter the **Shop ID** and the code your owner sent.
2. Choose your own code (8+ letters and numbers, at least one of each). Use it from now on.

### What you can do

- **Customers**: add and edit; search; WhatsApp them (if switched on).
- **Measurements**: save and update. Updating makes a new version; nothing is overwritten.
- **Orders**: create orders, change the status as work moves along, edit dates and notes, print slips (if switched on).
- **Payments** and **delete** appear only if the owner allowed them. If a button is missing, ask the owner.

### What you will not see

Team, shop details and reports. CSV export appears only if the owner allowed it. This is normal.

### Good habits

- Confirm measurements with the customer before saving.
- Update the order status each time work moves on, so WhatsApp updates are accurate.
- Forgot your code? Ask the owner for **New code**. If someone else knows it, change it under **Settings > My access code**.
- Sign out when you leave the counter.

---

## 4. Customer guide

Customers need no account and no app. This is what to expect from the shop.

- **Your details** (name, mobile, address, notes) and **measurements** are kept by the shop so your next order fits. A new measurement is saved as a new version; the old one is kept.
- **Order slip**: a printed slip with your order number, items, delivery date, total, amount paid and balance.
- **WhatsApp updates**: if the shop sends them, you may get a message when your order is received, ready for a trial or ready to collect, with the balance to pay. Reply or call the shop with questions.
- **Payments** (cash, UPI, card or bank) are recorded against your order. Ask for the slip or a message showing what you have paid.
- **Privacy**: only the shop's own team can see your details. You can ask the shop to correct them.
- Never share an OTP or password with anyone who says they are from MeasureMate. Customers are never asked for one.

---

## Quick answers

| Problem | What to do |
|---|---|
| "That Shop ID or access code is not right" | Check the Shop ID (like `S0001`) and the code. Five wrong tries lock sign-in for 10 minutes. |
| "This shop is switched off" or "plan has ended" | Contact MeasureMate support. Your data is safe. |
| I forgot my code | Staff: ask the owner for **New code**. Owner: ask the platform admin. Admin: edit SUPER_CODE in Apps Script. |
| I cannot see Reports or the User manual | They are off until the super admin enables them for your shop. |
| Another feature is missing | It may be switched off for your shop, or not allowed for your role. |
| "Please sign in again" | Your session ended (idle, code changed, or access changed). Sign in again. |
| Figures look old (admin) | Press **Refresh figures** on Overview. |
