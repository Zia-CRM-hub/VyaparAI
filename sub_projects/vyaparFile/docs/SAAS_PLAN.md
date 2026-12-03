# VyaparFile: from prototype to a nominal-price SaaS

Goal: let any salaried person or small vyapari file income tax and GST with a few clear steps, for a nominal fee.

## Honest starting point

The prototype guides, computes and prepares data. It cannot submit. Real filing needs one of:

| Route | What it is | Effort |
|---|---|---|
| **Guided self-filing** (today) | User logs in to the portal and enters our figures | None, works now |
| **JSON upload** | We generate the official ITR utility JSON; user uploads it on the portal | Medium. Needs the exact schema per form and CA-verified output |
| **ERI licence (income tax)** | Register as an e-Return Intermediary with the Income Tax Department; file via API with the user's authorisation | High. Application, security audit, ongoing compliance |
| **GSP partnership (GST)** | Become a GST Suvidha Provider partner (or use an existing GSP's API) to file GSTR-1/3B | Medium to high. Per-call costs |

Recommended order: JSON upload first (cheap, valuable), a GSP partner for GST, and ERI later when volume justifies it.

## Phases

| Phase | Scope | Exit criteria |
|---|---|---|
| 0. Prototype (done) | Browser-only tool, Form 16 reader, engine, guides | Tests pass; demo-able |
| 1. Trust | CA review of every rule in TAX_RULES.md; Form 16 reader tested on 30+ real documents from different payroll vendors; accessibility and Hindi | Signed review record |
| 1b. Lead capture (done in prototype) | Name + OTP-verified phone before filing, saved to a Google Sheet via Apps Script | Backend deployed from the business Google account; see backend/SETUP.md |
| 2. Accounts and saved returns | Sign-in (phone OTP), multi-year drafts, encrypted storage, consent screens, delete-my-data | Security checklist passed |
| 3. Payments | Razorpay or Cashfree checkout, GST invoice for our own fee, coupons, refunds | Paid test mode end to end |
| 4. JSON export | ITR-1 and ITR-4 utility JSON, GSTR-1/3B offline utility JSON | Files accepted by the portal validators |
| 5. Business features | Invoice and purchase import (CSV, Tally, Zoho), GSTR-2B matching, reminders on WhatsApp via VyaparSaathi | Pilot with 20 vyaparis |
| 6. Filing partners | GSP integration; ERI application | Live filing for pilot users |
| 7. CA marketplace | Optional paid review by a CA before filing; CA dashboard with many clients | Revenue-share model agreed |

## Pricing (placeholder, test with users)

| Plan | Price | Includes |
|---|---|---|
| Free | 0 | Calculator, regime comparison, Form 16 reading, guides |
| Salaried | 199 per return | Saved returns, PDF summary, reminders, JSON export |
| Business | 499 per month | GST workings monthly, ITR-4, imports, 3 team members |
| CA | Custom | Multi-client dashboard, review workflow |

Why nominal pricing can work: the product is mostly software and templates; costs are cloud, OTP/WhatsApp messages, payment fees and support. Add a CA-review upsell (for example 999) for people who want a human check.

## Architecture for the SaaS

- **Frontend**: keep the React app; move to a Vite or Next.js build when accounts arrive. The engine in `app/engine.js` stays pure and shared.
- **Backend**: reuse VyaparAI's stack (Next.js, Prisma, PostgreSQL). Tables: `User`, `TaxProfile`, `Return` (fy, form, status, encrypted payload), `GstPeriod`, `Document` (Form 16 files, encrypted), `Subscription`, `Payment`, `AuditLog`.
- **Tenancy**: every row has `userId` (and `tenantId` for CA accounts). Row-level security as in MeasureMate.
- **Form 16 reading**: keep client-side parsing as the default. If server-side OCR is added for scanned PDFs, process in memory, store nothing without consent, and delete after the run.
- **Secrets**: PAN, Aadhaar-linked data and bank details encrypted with per-user keys; never logged; never sent to analytics.
- **Rules as data**: move slabs, rates and due dates from code to a versioned JSON per financial year so a CA can update them without a code change, with a review status per version (same gate as VyaparSaathi rules).

## Compliance and risk

1. **Not tax advice**: keep the disclaimer; use "prepare" and "guide", not "file for you", until the licence exists.
2. **DPDP Act 2023**: explicit consent, purpose limitation, deletion on request, breach process. PAN and income data are sensitive in practice.
3. **Liability**: wrong rules cost users money. Keep the CA review gate, show assumptions, and let users see every number.
4. **Never store the user's income tax or GST portal password.** Guided self-filing means they type it on the government site only.
5. **Terms and privacy policy**, grievance officer, and a clear refund policy before charging.

## Metrics to watch

Form 16 read success rate (fields found per upload), step drop-off, share choosing the cheaper regime, support questions per 100 users, and paid conversion per plan.

## Open decisions

- Hindi and regional languages: which first? (Hindi, then Marathi, Gujarati, Tamil.)
- Hosting: India region (data residency preference) on a VPS or managed cloud.
- Whether to bundle with VyaparAI's main subscription or sell separately.
