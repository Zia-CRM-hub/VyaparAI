const test = require("node:test"), assert = require("node:assert/strict");
const E = require("../app/engine.js"), { parseForm16, SAMPLE } = require("../app/form16.js");
const base = (o = {}) => ({ age: 30, salary: { gross: 0 }, hp: { type: "none" }, other: {}, business: { kind: "none" }, ded: {}, flags: {}, tds: 0, ...o });

test("new regime: income up to 12 lakh taxable pays nothing (87A)", () => {
  const r = E.computeRegime(base({ salary: { gross: 1275000 } }), "new"); // 12.75L - 75k std = 12L
  assert.equal(r.taxable, 1200000); assert.equal(r.total, 0);
});
test("new regime: 15 lakh salary", () => {
  const r = E.computeRegime(base({ salary: { gross: 1500000 } }), "new"); // taxable 14.25L
  // 0-4:0, 4-8: 20000, 8-12: 40000, 12-14.25: 33750 = 93750; cess 4% = 97500
  assert.equal(r.taxable, 1425000); assert.equal(r.slabTax, 93750); assert.equal(r.total, 97500);
});
test("new regime: marginal relief just above 12 lakh", () => {
  const r = E.computeRegime(base({ salary: { gross: 1280000 } }), "new"); // taxable 12.05L; tax 60750 -> limited to 5000
  assert.equal(r.taxable, 1205000); assert.equal(r.total, Math.round(5000 * 1.04 / 10) * 10);
});
test("old regime: 5 lakh taxable pays nothing, 80C is capped", () => {
  const r = E.computeRegime(base({ salary: { gross: 800000 }, ded: { c80: 400000 } }), "old"); // 8L-50k-1.5L = 6L
  assert.equal(r.ded.c80, 150000); assert.equal(r.taxable, 600000);
  assert.equal(r.slabTax, 12500 + 20000); // 2.5-5L @5% = 12,500 ; 5-6L @20% = 20,000
  assert.equal(r.total, Math.round(32500 * 1.04 / 10) * 10);
});
test("old regime: rebate when taxable is 5 lakh or less", () => {
  const r = E.computeRegime(base({ salary: { gross: 650000 }, ded: { c80: 100000 } }), "old"); // 6.5-0.5-1 = 5L
  assert.equal(r.taxable, 500000); assert.equal(r.total, 0);
});
test("senior citizen gets the higher old-regime basic exemption", () => {
  const a = E.computeRegime(base({ age: 65, other: { fd: 700000 } }), "old"), b = E.computeRegime(base({ age: 30, other: { fd: 700000 } }), "old");
  assert.ok(a.total < b.total);
});
test("surcharge applies above 50 lakh", () => {
  const r = E.computeRegime(base({ salary: { gross: 6000000 } }), "new");
  assert.ok(r.surcharge > 0);
});
test("house property: self-occupied interest only reduces old-regime tax", () => {
  const d = base({ salary: { gross: 1500000 }, hp: { type: "self", interest: 200000 } });
  assert.equal(E.computeRegime(d, "old").hp, -200000); assert.equal(E.computeRegime(d, "new").hp, 0);
});
test("presumptive income: 8% cash, 6% digital, 50% professional", () => {
  assert.equal(E.businessIncome({ kind: "trader", cash: 1000000, digital: 1000000 }), 140000);
  assert.equal(E.businessIncome({ kind: "professional", cash: 0, digital: 1000000 }), 500000);
});
test("compare picks the cheaper regime", () => {
  const c = E.compareRegimes(base({ salary: { gross: 1440000, exempt: 120000, profTax: 2400 }, ded: { c80: 150000, nps1b: 50000, dSelf: 25000 } }));
  assert.ok(["old", "new"].includes(c.best)); assert.equal(c.saving, Math.abs(c.old.total - c.new.total));
});
test("ITR form suggestion", () => {
  const d = base({ salary: { gross: 1000000 } }), r = E.computeRegime(d, "new");
  assert.match(E.itrForm(d, r).form, /ITR-1/);
  const d2 = base({ salary: { gross: 1000000 }, flags: { capitalGains: true } });
  assert.match(E.itrForm(d2, r).form, /ITR-2/);
  const d3 = base({ business: { kind: "trader", cash: 500000, digital: 500000 } });
  assert.match(E.itrForm(d3, E.computeRegime(d3, "new")).form, /ITR-4/);
});

test("GST: intra-state split, ITC set-off and carry forward", () => {
  const g = E.computeGst({ scheme: "regular", sales: [{ taxable: 100000, rate: 18, supply: "intra" }], purchases: [{ taxable: 40000, rate: 18, supply: "intra" }, { taxable: 10000, rate: 18, supply: "inter" }] });
  assert.equal(g.out.cgst, 9000); assert.equal(g.out.sgst, 9000);
  assert.equal(g.itc.cgst, 3600); assert.equal(g.itc.igst, 1800);
  // IGST credit 1800 -> CGST; CGST credit 3600 -> CGST; SGST credit 3600 -> SGST
  assert.deepEqual(g.cash, { igst: 0, cgst: 9000 - 1800 - 3600, sgst: 9000 - 3600 });
});
test("GST: excess credit is carried forward and ineligible ITC is ignored", () => {
  const g = E.computeGst({ scheme: "regular", sales: [{ taxable: 10000, rate: 5, supply: "inter" }], purchases: [{ taxable: 100000, rate: 18, supply: "inter" }, { taxable: 50000, rate: 18, supply: "inter", eligible: false }] });
  assert.equal(g.total, 0); assert.equal(g.carry.igst, 18000 - 500);
});
test("GST composition scheme", () => {
  const g = E.computeGst({ scheme: "composition", compTurnover: 2000000, compRate: 1 });
  assert.equal(g.total, 20000); assert.equal(g.cash.cgst, 10000);
});

test("Form 16 sample is read correctly", () => {
  const r = parseForm16(SAMPLE);
  assert.equal(r.values.gross, 1440000); assert.equal(r.values.exempt, 120000); assert.equal(r.values.profTax, 2400);
  assert.equal(r.values.c80, 150000); assert.equal(r.values.nps1b, 50000); assert.equal(r.values.employerNps, 40000); assert.equal(r.values.dSelf, 25000);
  assert.equal(r.values.tds, 118000); assert.equal(r.values.taxableIncome, 1002600);
  assert.equal(r.meta.pan, "ABCPS1234K"); assert.equal(r.meta.tan, "PNES12345A"); assert.equal(r.meta.ay, "2026-27");
});
test("Form 16 parser tolerates missing labels", () => {
  const r = parseForm16("nothing useful here");
  assert.equal(r.foundCount, 0); assert.deepEqual(r.values, {});
});
