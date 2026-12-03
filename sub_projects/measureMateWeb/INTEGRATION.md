# Integration with VyaparAI and the full MeasureMate

MeasureMate Web is a standalone, single-shop front end. It uses the same concepts as the full MeasureMate in `../measureMate` so data can move across later.

| MeasureMate Web | Full MeasureMate / VyaparAI | Notes |
|---|---|---|
| Customers tab | Customers and households (VyaparAI phase 2) | Add households and branches when moving |
| Measurements (versioned, immutable) | Measurement templates and revisions | Same rule: edits create a new revision. Garment templates here can seed the system templates |
| Orders and status pipeline | Orders and production workflow (phase 3) | Statuses map to the order workflow in `packages/validation` |
| Payments | Payments (phase 3) | Methods: cash, UPI, card, bank, other |
| Shop details | Tenant settings and branding | |
| Passcode and token | Users, roles, tenants (phase 1) | Replace the single passcode with real logins and roles |
| Google Sheet | PostgreSQL with row-level security | Export each tab as CSV and import |

## Moving from Google Sheets to the full platform

1. Download each tab as CSV (File > Download in Google Sheets). Ignore rows where `deleted` is `Y`.
2. Import Customers first, then Measurements (use `customerId` to link), then Orders and Payments.
3. IDs such as `C0001` are kept as external references so printed slips still match.

## Rules

1. `app/logic.js` stays pure so it can be shared with the full platform.
2. Customer data never goes to third-party services except the shop's own Google account.
3. Do not add staff logins by sharing one passcode more widely than necessary; move to the full platform for roles.
