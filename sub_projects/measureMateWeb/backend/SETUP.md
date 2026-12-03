# MeasureMate: save records to your Google Sheet (about 15 minutes)

MeasureMate stores every customer, measurement, order and payment in a Google Sheet owned by **vyaparaitraders@gmail.com**. You can open the sheet any time to view, filter or back up your data.

```
Shop's browser (MeasureMate app)  --(passcode, records)-->  Google Apps Script  -->  Google Sheet "MeasureMate Data"
                                                                                       tabs: Customers, Measurements, Orders,
                                                                                             Payments, OrderLog, Shop
```

> This is a **separate script** from the VyaparFile phone-verification script. Create a new Apps Script project for MeasureMate. Do not reuse the VyaparFile web app link.

## 1. Create the script (signed in as vyaparaitraders@gmail.com)

1. Open https://script.google.com and click **New project**. Name it `MeasureMate Backend`.
2. Replace the editor contents with everything in `backend/Code.gs`.
3. Click the gear (**Project Settings**), tick **Show "appsscript.json" manifest file**, return to the editor, open `appsscript.json` and replace it with `backend/appsscript.json`.
4. In **Project Settings > Script properties**, add:

| Property | Value |
|---|---|
| `PASSCODE` | The shop passcode your staff will type to sign in. At least 6 characters. Use something not easy to guess |

5. Pick the function **setup** in the toolbar and click **Run**. Approve the permissions (for your own script Google shows an "unverified app" screen: **Advanced > Go to MeasureMate Backend**). The log prints a link to the new Google Sheet **MeasureMate Data**.

## 2. Publish it as a web app

1. **Deploy > New deployment > Web app**.
2. **Execute as: Me (vyaparaitraders@gmail.com)**. **Who has access: Anyone**. (The passcode protects your data. The link alone shows nothing.)
3. Click **Deploy** and copy the **Web app URL** ending in `/exec`.

## 3. Connect the app

Open `app/config.js` and paste the URL:

```js
window.MM_CONFIG = { API_URL: "https://script.google.com/macros/s/AKfy.../exec" };
```

Redeploy the site. The demo banner disappears and the app now reads and writes your sheet. Sign in with your `PASSCODE`.

## What is stored where

| Tab | Holds |
|---|---|
| Customers | Name, phone, email, address, notes |
| Measurements | One row per saved version (never edited, only added). Values are stored as JSON, e.g. `{"Chest":38,"Waist":32}` |
| Orders | Items (JSON), total, status, delivery and trial dates, notes |
| Payments | Amount, method, date, note for each order |
| OrderLog | Every status change with time |
| Shop | Shop name, phone, address, slip footer |

Deleting in the app only marks a row as deleted (column `deleted` = Y). Nothing is lost, and you can restore a row by clearing that cell.

## Safety built in

| Control | Setting |
|---|---|
| Sign-in | Shop passcode. 5 wrong tries lock sign-in for 10 minutes |
| Session | A signed token valid for 12 hours, kept in the browser tab (or on the device if "keep me signed in" is ticked). The app also signs out after 30 minutes idle |
| Validation | Every field is checked on the server: names, phone, dates, amounts, statuses. Unknown fields are ignored |
| Formulas | Sheet cells are plain text, so nothing a customer name contains can run as a formula |
| Measurements | Immutable. A change creates a new version, so history is never lost |

## Running it responsibly

- Customer names, phone numbers and body measurements are personal data. Keep the Google account secured with 2-step verification and share the sheet only with people who need it.
- Change `PASSCODE` in Script properties if a staff member leaves. Existing sign-ins expire within 12 hours.
- After changing `Code.gs`, use **Deploy > Manage deployments > Edit > New version**, otherwise the live link keeps running the old code.
- Google Sheets is fine for a single shop with a few thousand records. If you grow beyond that, or need separate logins per staff member and per shop, the next step is a proper database (see `INTEGRATION.md`).
- Limits: Apps Script allows a limited number of runs per day for a free Google account. A single busy shop is well within it.
