# MeasureMate Web

A light, no-install version of MeasureMate for tailors and boutiques: customers, versioned measurements, orders with a status pipeline, payments and printable slips. React in the browser, records saved to **your own Google Sheet** (vyaparaitraders@gmail.com).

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

## Two ways to run

- **Demo mode (default):** `app/config.js` has an empty `API_URL`. Sample data is saved in the visitor's own browser. Passcode: `demo`. Nothing leaves the device.
- **Google Sheets mode:** deploy `backend/Code.gs` from vyaparaitraders@gmail.com, paste its URL in `app/config.js`. Follow [backend/SETUP.md](backend/SETUP.md).

## Run it

```bash
cd sub_projects/measureMateWeb
npm start        # http://localhost:5190
npm test         # logic and backend tests (node:test, nothing to install)
```

## Layout

```
app/index.html    page shell with a strict Content-Security-Policy
app/app.js        the UI (React 18 + htm, no build step) and the demo store
app/logic.js      pure logic: unit conversion, order maths, dashboard (also runs in Node)
app/styles.css    design system, light and dark
app/vendor/       bundled React, ReactDOM, htm (no CDN at runtime)
backend/Code.gs   Google Apps Script: passcode login, validated saves, Google Sheets storage
scripts/serve.js  local server that sends the recommended security headers
tests/            logic tests and backend tests (against a stand-in for Google Sheets)
```

Bundled libraries: React 18.3.1 and ReactDOM 18.3.1 (MIT), htm 3.1.1 (Apache-2.0).

## Security notes

- Strict CSP: scripts only from this site; requests only to this site and `script.google.com`. No analytics or third-party fonts.
- Every server call needs a signed token from the shop passcode. Five wrong passcodes lock sign-in for 10 minutes.
- The server validates every field, computes order totals itself, and never edits measurements (new version instead).
- Printed slips and exports are built from text, never HTML, and CSV cells are guarded against spreadsheet formulas.
- Measurements and phone numbers are personal data: protect the Google account with 2-step verification.
- This is a single-shop design (one passcode). Staff roles and multiple shops need the full SaaS in `../measureMate`; see [INTEGRATION.md](INTEGRATION.md).
