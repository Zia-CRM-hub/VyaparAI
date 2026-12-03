# VyaparFile

Guided **income tax and GST filing** for salaried people and small to medium vyaparis. A single-page React app: upload Form 16, see your tax under the old and new regime, and follow a step-by-step checklist to finish filing on the government portal.

**Status: v0.1 working prototype. Rules are DRAFT and need CA review before real use.** See [docs/TAX_RULES.md](docs/TAX_RULES.md).

## What it does today

| Path | Flow |
|---|---|
| Salaried | About you, **Form 16 upload (auto-read in the browser)**, other income, deductions, old vs new regime, review, filing guide for ITR-1 |
| Shop or business | Presumptive tax (s.44AD traders, s.44ADA professionals), other income, deductions, regime compare, review, ITR-4 filing guide |
| GST | GST profile, sales, purchases with ITC, GSTR-3B summary with set-off, filing guide with due dates. Composition scheme supported |

Also: ITR form suggestion (ITR-1/2/3/4) from your answers, due-date and late-fee banner, copy-to-clipboard portal figures, print or save as PDF, JSON export, password-protected Form 16 support, and a sample Form 16 so you can try it with no document.

## What it does not do (yet)

It does **not submit** returns. The income tax portal and GST portal only accept filings through the taxpayer's own login or a licensed intermediary (ERI for income tax, GSP for GST). The SaaS roadmap in [docs/SAAS_PLAN.md](docs/SAAS_PLAN.md) covers that.

It also does not cover capital gains, foreign assets, ITR-2/3 schedules, TDS returns, e-invoicing, or GSTR-9 annual returns.

## Run it

```bash
cd sub_projects/vyaparFile
npm start            # serves app/ on http://localhost:5180
npm test             # tax engine and Form 16 reader tests (node:test, no install needed)
```

`app/` is plain static files, so it can be hosted anywhere (GitHub Pages, Netlify, nginx). All libraries are bundled in `app/vendor/`, so it also works offline.

## Layout

```
app/index.html     page shell with a strict Content-Security-Policy (no inline scripts)
app/app.js         the UI (React 18 + htm, no build step) and encrypted storage
app/styles.css     design system, light and dark themes
app/engine.js      pure tax and GST engine (also runs in Node)
app/form16.js      Form 16 text reader (also runs in Node)
app/vendor/        bundled libraries (see below)
app/assets/        logo, banner and emblem images
app/config.js      deployment settings (the Google script URL goes here)
backend/           Google Apps Script for phone verification and the customer sheet (see backend/SETUP.md)
scripts/serve.js   local server that sends the recommended security headers
tests/             engine, Form 16 reader and encrypted-storage tests
docs/              TAX_RULES.md, SAAS_PLAN.md
```

Bundled libraries (no CDN at runtime): React 18.3.1 (MIT), ReactDOM 18.3.1 (MIT), htm 3.1.1 (Apache-2.0), pdf.js 3.11.174 (Apache-2.0). There is no `package-lock.json` because there are no npm dependencies; re-check these versions for security advisories before each release. pdf.js 3.11.174 is affected by CVE-2024-4367, which the app mitigates by opening PDFs with `isEvalSupported: false`; moving to pdf.js 4.2.67 or later is on the to-do list.

## Customer sign-up (name + verified phone)

Before the filing steps, the user enters a name and a mobile number and confirms it with a 6-digit OTP sent on WhatsApp or SMS. Verified customers are saved to a Google Sheet owned by vyaparaitraders@gmail.com through a Google Apps Script (`backend/Code.gs`). Only name, phone, channel, timestamps and consent are stored. Tax data is never sent. Setup: [backend/SETUP.md](backend/SETUP.md). Until the script URL is set in `app/config.js`, local runs use a test mode (code `123456`) and public sites keep the filing steps locked.

## Privacy and security

- Tax calculation happens in the browser. The Form 16 PDF is read on the device and never uploaded. Only the verified name and phone go to the Google Sheet.
- A strict Content-Security-Policy (meta tag, plus headers from `scripts/serve.js`) allows scripts and workers from this origin only, and requests to this origin plus `script.google.com` (the sign-up script): no CDNs, analytics or third-party fonts.
- Uploads must be genuine PDFs (signature checked) under 10 MB and 20 pages. PDFs open with script evaluation and XFA switched off.
- Data lives only in the browser tab (`sessionStorage`) by default. Users can add a passcode to keep it between visits: AES-256-GCM with a PBKDF2-SHA256 key (310,000 rounds), fresh salt and IV on every save, tamper-checked.
- After 15 minutes without activity the app clears the data (or locks it, if a passcode is set).
- PAN is masked on the review screen, in printouts and in the JSON export. Printouts are built with `textContent`, never HTML strings.
- **Security** page in the app explains this to users, with one-click delete.

When hosting, send the headers in `scripts/serve.js` (CSP with `frame-ancestors 'none'`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`) because a meta tag cannot set all of them. The SaaS version will need server-side encryption at rest, consent records and a security review; see the plan.
