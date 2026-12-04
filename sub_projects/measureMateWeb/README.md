# MeasureMate Web

A light, no-install, **multi-shop** version of MeasureMate for tailors and boutiques: customers, versioned measurements, orders with a status pipeline, payments and printable slips. A **super admin** (you) creates shops, hands each owner a Shop ID and access code, switches features on or off per shop, and sees customers, payments and reports across every shop. React in the browser; records saved to Google Sheets owned by vyaparaitraders@gmail.com.

The older [`../measureMate`](../measureMate/) folder is the full multi-tenant SaaS (NestJS, PostgreSQL). This folder is the quick-start version that a single shop can use today with no server.

## What it does

| Area | Features |
|---|---|
| Customers | Add, edit, search by name or phone, notes, WhatsApp link |
| Measurements | Templates for shirt, trouser, kurta, blouse, suit, salwar, lehenga and custom. Inches or cm with automatic conversion. **Every save is a new version**; old versions stay in history |
| Orders | Several items per order, delivery and trial dates, advance payment, status pipeline (Received, Cutting, Stitching, Trial, Ready, Delivered, Cancelled) with history |
| Payments | Record payments by cash, UPI, card or bank. Balance is worked out automatically |
| Dashboard | Active, overdue, due in 3 days, ready to collect, balance to collect |
| Extras | Print order slip, WhatsApp status message, CSV export, light and dark theme, works on phones |

## Who uses it

| Person | Signs in with | Can do |
|---|---|---|
| Super admin (platform owner) | Platform admin code (`SUPER_CODE`) on the separate page `platform-admin.html` | Everything below, across all shops |
| Shop owner | Shop ID + access code | Everything in their shop that the super admin left on; adds staff |
| Staff | Shop ID + their own code | Customers, measurements, orders; plus only the extras the owner ticks |

The platform admin page is **not linked from the shop site**: share `.../platform-admin.html` with super admins privately. **Reports** and the in-app **User manual** are off for every shop until the super admin switches them on (Shops > the shop > Features and limits). Full guides for all four roles: [docs/USER_MANUAL.md](docs/USER_MANUAL.md).

Super admin console: **Overview** (shops, alerts, collections), **Shops** (create, switch on/off, plan end date, features and limits, people and codes, support mode), **Customers**, **Money** (all payments), **Reports** (CSV downloads), **Backend** (links to every Google Sheet, audit log). See [backend/SETUP.md](backend/SETUP.md).

## Two ways to run

- **Demo mode (default):** `app/config.js` has an empty `API_URL`. A sample platform (three shops) is saved in the visitor's browser. Platform admin code `super-demo-1` on `platform-admin.html`; shop `S0001` code `OWNER-2468` (owner) or `STAFF-1357` (staff). Nothing leaves the device.
- **Google Sheets mode:** deploy `backend/Code.gs` from vyaparaitraders@gmail.com, paste its URL in `app/config.js`. Follow [backend/SETUP.md](backend/SETUP.md).

## Run it

```bash
cd sub_projects/measureMateWeb
npm start        # http://localhost:5190
npm test         # logic, shop and platform tests (node:test, nothing to install)
```

## Layout

```
app/index.html    page shell with a strict Content-Security-Policy
app/app.js        shared UI, demo platform, sign-in, access codes, team panel, the shop app
app/admin.js      the super admin console
app/main.js       starts the app
app/platform-admin.html  separate, unlinked entry for super admins (sign-in asks for the admin code only)
docs/USER_MANUAL.md  user manual for super admin, owner, staff and customer
app/logic.js      pure logic: units, order maths, features, statistics, reports (also runs in Node)
app/styles.css    design system, light and dark
app/vendor/       bundled React, ReactDOM, htm (no CDN at runtime)
backend/Code.gs   Google Apps Script: codes, roles, shops, features, audit, Google Sheets storage
scripts/serve.js  local server that sends the recommended security headers
tests/            logic, shop-data and platform tests (against a stand-in for Google Sheets)
```

Bundled libraries: React 18.3.1 and ReactDOM 18.3.1 (MIT), htm 3.1.1 (Apache-2.0).

## Security notes

- Strict CSP: scripts only from this site; requests only to this site and `script.google.com`. No analytics or third-party fonts.
- Access codes are never stored, only salted HMAC fingerprints. First-time codes must be replaced at first sign-in. 5 wrong tries lock a Shop ID for 10 minutes.
- The shop always comes from the signed token. Shop users cannot reach another shop or any admin action. Switching a shop or person off, resetting a code, or changing `SUPER_CODE` ends sessions at once.
- Feature switches and staff permissions are enforced on the server for data (read and write). Hiding Print and Export buttons is a convenience, not a barrier.
- Every admin and user change is in an audit log; support mode is audited.
- The server validates every field, computes order totals itself, and never edits measurements (new version instead). Printed slips and exports are built from text, never HTML; CSV cells are guarded against spreadsheet formulas.
- Measurements and phone numbers are personal data: protect the Google account with 2-step verification.
- Google Sheets suits dozens of small shops. For scale or per-record database security, use the full SaaS in `../measureMate`; see [INTEGRATION.md](INTEGRATION.md).
