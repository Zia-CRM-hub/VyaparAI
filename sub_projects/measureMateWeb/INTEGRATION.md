# Integration with VyaparAI and the full MeasureMate

MeasureMate Web is a standalone multi-shop front end. It uses the same concepts as the full MeasureMate in `../measureMate` so data can move across later.

| MeasureMate Web | Full MeasureMate / VyaparAI | Notes |
|---|---|---|
| Customers tab | Customers and households (VyaparAI phase 2) | Add households and branches when moving |
| Measurements (versioned, immutable) | Measurement templates and revisions | Same rule: edits create a new revision. Garment templates here can seed the system templates |
| Orders and status pipeline | Orders and production workflow (phase 3) | Statuses map to the order workflow in `packages/validation` |
| Payments | Payments (phase 3) | Methods: cash, UPI, card, bank, other |
| Shop details | Tenant settings and branding | |
| Shops, Users (owner/staff), features, limits | Tenants, users, roles, feature flags (phase 1) | Already modelled the same way: shop = tenant, owner/staff = roles, per-shop feature switches |
| One Google Sheet per shop | PostgreSQL with row-level security | Export each tab as CSV and import per tenant |

## Moving from Google Sheets to the full platform

1. Download each tab as CSV (File > Download in Google Sheets). Ignore rows where `deleted` is `Y`.
2. Import Customers first, then Measurements (use `customerId` to link), then Orders and Payments.
3. IDs such as `C0001` are kept as external references so printed slips still match.

## Rules

1. `app/logic.js` stays pure so it can be shared with the full platform.
2. Customer data never goes to third-party services except the shop's own Google account.
3. Each person gets their own access code; never share one code between people.
4. The `Shops`, `Users` and `Audit` tabs of the Control sheet map to tenants, users and audit events when migrating.
