/* VyaparFile tax engine: pure functions, no I/O. Works in the browser (window.VF) and Node (module.exports).
 * Rules: FY 2025-26 / AY 2026-27 (Income-tax Act 1961 as amended by Finance Act 2025) and GST (rates after the Sept 2025 reform).
 * DRAFT: every rule here needs CA review before real use. See docs/TAX_RULES.md. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.VF = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const FY = { fy: "FY 2025-26", ay: "AY 2026-27" };
  const n = (v) => { const x = typeof v === "number" ? v : parseFloat(String(v == null ? "" : v).replace(/[^0-9.\-]/g, "")); return Number.isFinite(x) ? x : 0; };
  const round10 = (x) => Math.round(x / 10) * 10;
  const INF = Infinity;

  const NEW_SLABS = [[400000, 0], [800000, 0.05], [1200000, 0.1], [1600000, 0.15], [2000000, 0.2], [2400000, 0.25], [INF, 0.3]];
  const oldSlabs = (age) => (age >= 80 ? [[500000, 0], [1000000, 0.2], [INF, 0.3]] : age >= 60 ? [[300000, 0], [500000, 0.05], [1000000, 0.2], [INF, 0.3]] : [[250000, 0], [500000, 0.05], [1000000, 0.2], [INF, 0.3]]);

  function slabTax(income, slabs) {
    let tax = 0, prev = 0;
    for (const [limit, rate] of slabs) {
      if (income > prev) tax += (Math.min(income, limit) - prev) * rate;
      if (income <= limit) break;
      prev = limit;
    }
    return tax;
  }

  // Surcharge by total income. Marginal relief at the thresholds is NOT modelled (draft).
  function surchargeRate(income, regime) {
    if (income > 50000000) return regime === "new" ? 0.25 : 0.37;
    if (income > 20000000) return 0.25;
    if (income > 10000000) return 0.15;
    if (income > 5000000) return 0.1;
    return 0;
  }

  function businessIncome(b) {
    if (!b || b.kind === "none") return 0;
    const cash = n(b.cash), digital = n(b.digital);
    if (b.kind === "professional") return (cash + digital) * 0.5;               // s.44ADA
    return cash * 0.08 + digital * 0.06;                                          // s.44AD (6% on digital receipts)
  }

  function houseProperty(hp, regime) {
    if (!hp || hp.type === "none") return 0;
    const interest = n(hp.interest);
    if (hp.type === "self") return regime === "old" ? -Math.min(interest, 200000) : 0;
    const nav = Math.max(0, n(hp.rent) - n(hp.municipal));
    const income = nav * 0.7 - interest;                                           // 30% standard deduction
    return regime === "old" ? Math.max(income, -200000) : Math.max(income, 0);     // new regime: no loss set-off
  }

  function computeRegime(d, regime) {
    const age = n(d.age) || 30, s = d.salary || {}, o = d.other || {}, dd = d.ded || {};
    const gross = n(s.gross);
    const std = gross > 0 ? (regime === "new" ? 75000 : 50000) : 0;
    const exempt = regime === "old" ? n(s.exempt) + n(s.profTax) : 0;
    const salaryTaxable = Math.max(0, gross - exempt - std);
    const hp = houseProperty(d.hp, regime);
    const other = n(o.savings) + n(o.fd) + n(o.dividend) + n(o.misc);
    const biz = businessIncome(d.business);
    const gti = Math.max(0, salaryTaxable + hp + other + biz);

    const ded = { employerNps: Math.min(n(s.employerNps), gti) };                // 80CCD(2): both regimes
    if (regime === "old") {
      ded.c80 = Math.min(n(dd.c80), 150000);
      ded.nps1b = Math.min(n(dd.nps1b), 50000);
      ded.d = Math.min(n(dd.dSelf), age >= 60 ? 50000 : 25000) + Math.min(n(dd.dParents), dd.parentsSenior ? 50000 : 25000);
      ded.interest = Math.min(n(dd.interestDed), age >= 60 ? 50000 : 10000);     // 80TTA / 80TTB
      ded.eduLoan = n(dd.eduLoan);
      ded.donations = n(dd.donations);
    }
    const dedTotal = Math.min(Object.values(ded).reduce((a, b) => a + b, 0), gti);
    const taxable = Math.max(0, round10(gti - dedTotal));

    let tax = slabTax(taxable, regime === "new" ? NEW_SLABS : oldSlabs(age));
    let rebate = 0;
    if (regime === "new") {
      if (taxable <= 1200000) rebate = Math.min(tax, 60000);
      else if (tax > taxable - 1200000) rebate = tax - (taxable - 1200000);     // marginal relief just above 12 lakh
    } else if (taxable <= 500000) rebate = Math.min(tax, 12500);
    const afterRebate = tax - rebate;
    const sur = afterRebate * surchargeRate(taxable, regime);
    const cess = (afterRebate + sur) * 0.04;
    const total = round10(afterRebate + sur + cess);
    const paid = n(d.tds) + n(d.advanceTax) + n(d.selfAssessment);
    return {
      regime, gross, std, exempt, salaryTaxable, hp, other, biz, gti, ded, dedTotal, taxable,
      slabTax: Math.round(tax), rebate: Math.round(rebate), surcharge: Math.round(sur), cess: Math.round(cess), total,
      paid, payable: total - paid,                                                  // negative means refund
    };
  }

  function compareRegimes(d) {
    const oldR = computeRegime(d, "old"), newR = computeRegime(d, "new");
    const best = newR.total <= oldR.total ? "new" : "old";
    return { old: oldR, new: newR, best, saving: Math.abs(oldR.total - newR.total) };
  }

  // Which ITR form fits? Returns { form, reasons[] }. Draft guidance only.
  function itrForm(d, result) {
    const f = d.flags || {}, reasons = [];
    const incomeOver = result.gti > 5000000;
    if (incomeOver) reasons.push("Total income is above Rs 50 lakh");
    if (f.capitalGains) reasons.push("Capital gains (beyond Rs 1.25 lakh LTCG u/s 112A)");
    if (f.foreign) reasons.push("Foreign assets or foreign income");
    if (f.director) reasons.push("Company director or unlisted shares");
    if (f.agri) reasons.push("Agricultural income above Rs 5,000");
    if (d.hp && d.hp.count > 1) reasons.push("More than one house property");
    const biz = d.business && d.business.kind !== "none";
    if (biz) {
      const limit = d.business.kind === "professional" ? (n(d.business.digital) >= 0.95 * (n(d.business.cash) + n(d.business.digital)) ? 7500000 : 5000000) : (n(d.business.cash) <= 0.05 * (n(d.business.cash) + n(d.business.digital)) ? 30000000 : 20000000);
      if (n(d.business.cash) + n(d.business.digital) > limit) reasons.push("Receipts are above the presumptive-scheme limit");
      return { form: reasons.length ? "ITR-3" : "ITR-4 (Sugam)", reasons };
    }
    return { form: reasons.length ? "ITR-2" : "ITR-1 (Sahaj)", reasons };
  }

  // ---------- GST ----------
  const RATES = [0, 3, 5, 12, 18, 28, 40];
  const zero = () => ({ igst: 0, cgst: 0, sgst: 0 });
  function addTax(acc, taxable, rate, supply) {
    const t = (n(taxable) * n(rate)) / 100;
    if (supply === "inter") acc.igst += t; else { acc.cgst += t / 2; acc.sgst += t / 2; }
  }
  function computeGst(g) {
    if (g.scheme === "composition") {
      const turnover = n(g.compTurnover), rate = n(g.compRate) || 1, tax = (turnover * rate) / 100;
      return { scheme: "composition", turnover, rate, cash: { igst: 0, cgst: tax / 2, sgst: tax / 2 }, total: tax, form: "CMP-08 (quarterly) and GSTR-4 (annual)" };
    }
    const out = zero(), itc = zero();
    let taxableOut = 0, taxableIn = 0;
    (g.sales || []).forEach((s) => { taxableOut += n(s.taxable); addTax(out, s.taxable, s.rate, s.supply); });
    (g.purchases || []).forEach((p) => { if (p.eligible === false) return; taxableIn += n(p.taxable); addTax(itc, p.taxable, p.rate, p.supply); });
    const op = g.opening || {};
    itc.igst += n(op.igst); itc.cgst += n(op.cgst); itc.sgst += n(op.sgst);
    let i = itc.igst, c = itc.cgst, s = itc.sgst, pi = out.igst, pc = out.cgst, ps = out.sgst, u;
    // Set-off order: IGST credit -> IGST, CGST, SGST; CGST credit -> CGST, IGST; SGST credit -> SGST, IGST.
    u = Math.min(i, pi); i -= u; pi -= u; u = Math.min(i, pc); i -= u; pc -= u; u = Math.min(i, ps); i -= u; ps -= u;
    u = Math.min(c, pc); c -= u; pc -= u; u = Math.min(c, pi); c -= u; pi -= u;
    u = Math.min(s, ps); s -= u; ps -= u; u = Math.min(s, pi); s -= u; pi -= u;
    const cash = { igst: pi, cgst: pc, sgst: ps }, carry = { igst: i, cgst: c, sgst: s };
    const sum = (o) => o.igst + o.cgst + o.sgst;
    return { scheme: "regular", taxableOut, taxableIn, out, itc, cash, carry, outTotal: sum(out), itcTotal: sum(itc), total: sum(cash), carryTotal: sum(carry), form: "GSTR-1 and GSTR-3B" };
  }

  const inr = (x) => "₹" + Math.round(n(x)).toLocaleString("en-IN");
  return { FY, n, inr, NEW_SLABS, oldSlabs, slabTax, surchargeRate, businessIncome, houseProperty, computeRegime, compareRegimes, itrForm, RATES, computeGst };
});
