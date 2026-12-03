# Tax rules encoded in VyaparFile (DRAFT)

Every rule below is implemented in `app/engine.js` and covered by `tests/engine.test.js`. **None has been reviewed by a Chartered Accountant.** Do not show this to real filers as advice until the review gate in the SaaS plan is passed. Rules are for **FY 2025-26 / AY 2026-27**.

## Income tax (individuals)

| Rule | Value used | Note |
|---|---|---|
| New regime slabs | 0-4L nil, 4-8L 5%, 8-12L 10%, 12-16L 15%, 16-20L 20%, 20-24L 25%, above 24L 30% | Default regime |
| New regime standard deduction | 75,000 (salary) | |
| New regime rebate 87A | Full rebate up to 60,000 if taxable income is 12 lakh or less; marginal relief just above 12 lakh | |
| Old regime slabs | Below 60: 0-2.5L nil, 5% to 5L, 20% to 10L, 30% above. 60-79: 3L nil. 80+: 5L nil | |
| Old regime standard deduction | 50,000 | |
| Old regime rebate 87A | Up to 12,500 if taxable income is 5 lakh or less | |
| Old-only deductions | 80C 1.5L, 80CCD(1B) 50k, 80D (25k/50k self, 25k/50k parents), 80TTA 10k / 80TTB 50k, 80E no cap, 80G as entered, exempt allowances (HRA/LTA from Form 16), professional tax | |
| Both regimes | 80CCD(2) employer NPS as entered (cap not enforced) | Cap is 14% of salary (new) / 10% (old) of basic |
| House property | Self-occupied interest up to 2L (old only). Let-out: 30% standard deduction; loss set off up to 2L in old regime, nil in new | |
| Surcharge | 10% above 50L, 15% above 1Cr, 25% above 2Cr, 37% above 5Cr (new regime capped at 25%) | **Marginal relief at thresholds not modelled** |
| Cess | 4% | |
| Presumptive | s.44AD 8% of turnover (6% digital); s.44ADA 50% of receipts | Turnover limits used for form suggestion only |
| Rounding | Taxable income and final tax rounded to nearest 10 | |

### Not modelled

Capital gains (including 112A/111A), special-rate income, TDS on salary variations, interest u/s 234A/B/C, late fee u/s 234F amount in the numbers, loss carry-forward, relief u/s 89, foreign tax credit, AMT, and deductions not listed above.

### ITR form suggestion

ITR-1 if salaried, total income up to 50 lakh, one house property, no capital gains, foreign assets, directorship or large agricultural income. ITR-4 for presumptive business under the same conditions and within turnover limits. Otherwise ITR-2 or ITR-3, which the guided flow does not cover.

## GST

| Rule | Value used |
|---|---|
| Rates offered | 0, 3, 5, 12, 18, 28, 40 % (12 and 28 kept for past periods; current structure is mainly 5, 18, 40 after the Sept 2025 reform) |
| Split | Same state: half CGST and half SGST. Other state: IGST |
| ITC set-off order | IGST credit against IGST, then CGST, then SGST. CGST credit against CGST, then IGST. SGST credit against SGST, then IGST |
| Composition | Flat percentage of turnover (1% / 5% / 6%), CMP-08 quarterly and GSTR-4 annual |
| Due dates shown | GSTR-1 on 11th, GSTR-3B on 20th (monthly), CMP-08 on 18th after quarter, GSTR-4 on 30 April |

Not modelled: blocked credits beyond the user's ITC tick, reverse charge, RCM, ITC reversal, late fee and interest, e-invoicing, HSN-wise summaries, GSTR-2B reconciliation.

## Review checklist for the CA

1. Confirm each slab, rebate and marginal-relief figure against the Finance Act 2025 and current CBDT notifications.
2. Check the Form 16 label patterns in `app/form16.js` against real Form 16s from at least five employers and software vendors (TRACES, Tally, Zoho, SAP formats differ).
3. Confirm the GST rate list and set-off order against the current notifications.
4. Confirm the due-date and late-fee text in the filing guide.
5. Sign off by recording the reviewer, date and version here before enabling real-user access.
