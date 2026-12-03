# Integration with VyaparAI

VyaparFile is standalone today (static React page, no backend). This maps its parts to VyaparAI domains and phases. The registry entry is in `src/lib/sub-projects.ts`.

| VyaparFile piece | VyaparAI domain | Phase | How |
|---|---|---|---|
| GST sales and purchases | Orders / Payments | 3 | Fill the GSTR-3B sales table from paid orders (taxable value by rate and state). Today the user types them |
| `computeGst` | Payments / Reports | 3 | Pure function; import as a shared package |
| Presumptive turnover (cash vs digital) | Payments | 3 | Aggregate payments by method for the financial year |
| Turnover gauge and due dates | VyaparSaathi | 3 | Saathi rules already know GST and ITR dates; reuse them for reminders |
| Filing checklist and Done tracking | Notifications | 3 | Store checklist state per tenant as `ComplianceTask` |
| Form 16 reader | Documents | 3 | Keep client-side; store the file only with consent |
| Tax profiles, saved returns, subscriptions | Identity / Subscription | 8 | New tables per `docs/SAAS_PLAN.md`; pricing plans reuse the platform subscription model |
| Rule catalogue (slabs, rates) | Platform admin | 4 | Versioned JSON with CA review status, shown to super admin |

## Rules for integration

1. `engine.js` and `form16.js` stay pure with no I/O so they can run in the browser, in Node, and on a server worker.
2. Draft rules must not reach real users until `docs/TAX_RULES.md` records a CA review.
3. Tenant data never leaves the tenant. Filing documents are encrypted per user.
4. Nothing is submitted to a government portal from this project until an ERI or GSP route is in place.
