# MeasureMate platform: set up the back end (about 15 minutes)

One Google Apps Script serves **many shops**. You, the platform owner (vyaparaitraders@gmail.com), are the **super admin**: you create shops, hand each owner a Shop ID and access code, switch features on or off, and see every shop's numbers.

```
Browser (shop owner / staff / super admin)  --(signed token)-->  Google Apps Script
                                                                   |-- "MeasureMate Control" sheet: Shops, Users, Audit
                                                                   '-- one data sheet per shop: Customers, Measurements, Orders,
                                                                                               Payments, OrderLog, Shop
```

> This is a **separate script** from the VyaparFile phone-verification script. Create a new Apps Script project. Do not reuse the VyaparFile link.

## 1. Create the script (signed in as vyaparaitraders@gmail.com)

1. Open https://script.google.com, click **New project**, name it `MeasureMate Platform`.
2. Replace the editor contents with everything in `backend/Code.gs`.
3. **Project Settings** (gear): tick **Show "appsscript.json" manifest file**, open `appsscript.json` and replace it with `backend/appsscript.json`.
4. **Project Settings > Script properties**, add:

| Property | Value |
|---|---|
| `SUPER_CODE` | Your platform admin code. **At least 10 characters**, long and unique. Only you know it |

5. Pick the function **setup** and click **Run**. Approve the permissions (Google shows an "unverified app" screen for your own script: **Advanced > Go to MeasureMate Platform**). The log prints the link to the **MeasureMate Control** sheet.

> The scope list now includes Google Sheets only. Each shop's sheet is created by the script in your Drive.

## 2. Publish it as a web app

1. **Deploy > New deployment > Web app**.
2. **Execute as: Me**. **Who has access: Anyone**. (Every call needs a signed token or a valid code; the link alone shows nothing.)
3. **Deploy** and copy the **Web app URL** ending in `/exec`.

## 3. Connect the app

Paste the URL into `app/config.js` and redeploy the site:

```js
window.MM_CONFIG = { API_URL: "https://script.google.com/macros/s/AKfy.../exec" };
```

Open `platform-admin.html` on your site (for example `https://zia-crm-hub.github.io/VyaparAI/measuremate/platform-admin.html`) and enter your `SUPER_CODE`. This page is not linked from the shop site: share its address only with other super admins.

## 4. Create your first shop

1. **Shops > New shop**: name, owner, owner mobile, plan end date (optional), features, limits.
2. The app shows the **Shop ID** and the owner's **access code once**. Send it with the ready-made message (Copy, or WhatsApp).
3. At first sign-in the owner must choose their own code. After that, not even you can see it. If it is lost, use **New code** on the shop page.
4. The owner can add staff (if you left **Staff access** on) up to the limit you set. Each person gets their own code.

## What you control as super admin

| Area | What you can do |
|---|---|
| Shops | Create, edit profile, switch off, close, set a plan end date. Switching off signs everyone out at once; nothing is deleted |
| Access | Add owners or staff, reset any code, switch any person off |
| Features | Per shop: measurements, orders, payments, WhatsApp, print slips, CSV export, staff access, **reports** and **user manual** (these last two are **off by default** for every shop until you switch them on). Plus limits on staff users and customers |
| Insights | Overview, customers across shops, all payments, reports (monthly collections, balances, best customers) with CSV downloads |
| Support mode | Open a shop with every feature on, as the owner would see it, for 2 hours. Every use is written to the audit log |
| Backend | Links to the Control sheet and every shop's data sheet, plus the audit log |

## Security built in

| Control | Behaviour |
|---|---|
| Codes | Never stored. Only a salted HMAC fingerprint is kept (the secret is in Script Properties, outside any sheet). Codes are 8 characters from an alphabet without look-alikes (`ABCD-EFGH`); first-time codes must be replaced at first sign-in; codes are unique within a shop |
| Sign-in lock | 5 wrong tries lock that Shop ID (or the admin sign-in) for 10 minutes. Wrong shop and wrong code give the same message |
| Sessions | Signed token, 12 hours (support mode 2 hours); the app also signs out after 30 minutes idle. Changing or resetting a code, switching a person or shop off, or changing `SUPER_CODE` ends the affected sessions straight away |
| Isolation | The shop comes only from the signed token, never from the request. A shop user cannot name another shop. Admin actions are refused unless the token says super admin |
| Roles | Owner: everything in the shop. Staff: customers, measurements, orders, plus only the extras the owner ticks (payments, delete, export). Staff cannot see Team, Shop details or Reports |
| Validation | Every field is checked on the server; order totals are computed on the server |
| Sheets | Cells are plain text, so nothing typed by a user can run as a formula. Deleting only marks rows deleted |
| Audit | Sign-ins, shop and user changes, code resets, support access: who, what, when (no codes) |

## Things to know

- **Export** and **print** switches hide the buttons; they cannot stop someone who is allowed to read the data from copying it. Reading is controlled by the other features and by roles.
- **Redeploy after every change to `Code.gs`**: **Deploy > Manage deployments > Edit > New version**. Otherwise the live link runs old code.
- Overview figures are calculated when you press **Refresh figures** (one shop after another, so large platforms do not time out). Reports load shop data one by one on demand.
- Apps Script has daily quotas on a free Google account. Dozens of small shops are fine; beyond that or for per-record security, move to the full SaaS in `../measureMate` (see `INTEGRATION.md`).
- Customer names, phone numbers and measurements are personal data. Protect the Google account with 2-step verification, share the sheets with nobody, and look at shop data only when you need to.

## Upgrading from the single-shop version

If you already ran the older version (one `PASSCODE`, one sheet), keep its `SPREADSHEET_ID` property, paste the new `Code.gs`, set `SUPER_CODE`, run `setup`, then run **migrateLegacy** once. Your existing sheet becomes shop `S0001` with its data and ids intact, and the log shows an owner code. Then redeploy as a new version.

## Reading the sheets

| Tab (per shop) | Holds |
|---|---|
| Customers | Name, phone, email, address, notes |
| Measurements | One row per saved version (never edited). Values are JSON, e.g. `{"Chest":38,"Waist":32}` |
| Orders | Items (JSON), total, status, dates, notes |
| Payments | Amount, method, date, note |
| OrderLog | Every status change with time |
| Shop | Name, phone, address, slip footer |

| Tab (Control) | Holds |
|---|---|
| Shops | One row per shop: owner, status, plan end, features, limits, its sheet id, last figures |
| Users | One row per owner or staff: role, permissions, salted code fingerprint, active, last sign-in |
| Audit | Append-only log of changes |
