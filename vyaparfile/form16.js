/* Form 16 reader: turns the text of a Form 16 (Part A + Part B) into income and deduction fields.
 * Runs fully in the browser; the PDF never leaves the device. Best effort: always show the result for the user to confirm.
 * Works in the browser (window.VF16) and Node (module.exports). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.VF16 = factory();
})(typeof self !== "undefined" ? self : this, function () {
  // An "amount" token has a comma, a decimal part, or 4+ digits (and is not a bare year like 2025).
  const TOKEN = /\d[\d,]*(?:\.\d{1,2})?/g;
  const isAmount = (t) => {
    if (/[,.]/.test(t)) return true;
    const v = parseInt(t, 10);
    return t.length >= 4 && !(v >= 1990 && v <= 2100 && t.length === 4);
  };
  const toNum = (t) => parseFloat(t.replace(/,/g, ""));

  // Find a label and read the amounts that follow it (within `span` characters). mode "first" or "last" of the first two amounts.
  function after(text, label, { mode = "first", span = 180 } = {}) {
    const m = label.exec(text);
    if (!m) return null;
    let tail = text.slice(m.index + m[0].length, m.index + m[0].length + span);
    const stop = tail.search(/[A-Za-z]{4,}/);                       // the next label ends this row
    if (stop >= 0) tail = tail.slice(0, stop);
    const amounts = (tail.match(TOKEN) || []).filter(isAmount).slice(0, 2).map(toNum);
    if (!amounts.length) return null;
    return mode === "last" ? amounts[amounts.length - 1] : amounts[0];
  }

  const FIELDS = [
    ["gross", "Gross salary", /(?:total\s+amount\s+of\s+salary\s+received\s+from\s+current\s+employer|salary\s+as\s+per\s+provisions\s+contained\s+in\s+section\s+17\s*\(\s*1\s*\)(?:\s+of\s+the\s+income[- ]tax\s+act,?\s*1961)?)/i, "first"],
    ["exempt", "Exempt allowances u/s 10 (HRA, LTA)", /total\s+amount\s+of\s+exemption\s+claimed\s+under\s+section\s+10/i, "first"],
    ["std", "Standard deduction u/s 16(ia)", /standard\s+deduction\s+under\s+section\s+16\s*\(\s*ia\s*\)/i, "first"],
    ["profTax", "Professional tax u/s 16(iii)", /tax\s+on\s+employment\s+under\s+section\s+16\(iii\)/i, "first"],
    ["c80", "80C (PF, LIC, ELSS ...)", /under\s+section\s+80C(?!\w)|\(\s*80C\s*\)/i, "last"],
    ["nps1b", "80CCD(1B) NPS", /80CCD\s*\(\s*1B\s*\)/i, "last"],
    ["employerNps", "80CCD(2) employer NPS", /80CCD\s*\(\s*2\s*\)/i, "last"],
    ["dSelf", "80D health insurance", /under\s+section\s+80D(?!\w)|\(\s*80D\s*\)/i, "last"],
    ["interestDed", "80TTA / 80TTB savings interest", /80TT[AB]/i, "last"],
    ["tds", "Total tax deducted (TDS)", /total\s+(?:amount\s+of\s+)?tax\s+deducted(?:\s+and\s+deposited)?|total\s+tds/i, "first"],
    ["taxableIncome", "Total taxable income (check)", /total\s+taxable\s+income/i, "last"],
  ];

  function parseForm16(raw) {
    const text = String(raw || "").replace(/\s+/g, " ");
    const out = { values: {}, found: {}, meta: {} };
    for (const [key, , re, mode] of FIELDS) {
      const v = after(text, re, { mode });
      if (v != null) { out.values[key] = v; out.found[key] = true; } else out.found[key] = false;
    }
    const pan = text.match(/\b[A-Z]{3}P[A-Z]\d{4}[A-Z]\b/), tan = text.match(/\b[A-Z]{4}\d{5}[A-Z]\b/);
    const ay = text.match(/assessment\s+year\s*[:\-]?\s*(\d{4}\s*-\s*\d{2,4})/i), fy = text.match(/(?:financial|previous)\s+year\s*[:\-]?\s*(\d{4}\s*-\s*\d{2,4})/i);
    if (pan) out.meta.pan = pan[0];
    if (tan) out.meta.tan = tan[0];
    if (ay) out.meta.ay = ay[1].replace(/\s/g, "");
    if (fy) out.meta.fy = fy[1].replace(/\s/g, "");
    const emp = text.match(/name\s+and\s+address\s+of\s+the\s+employer[^A-Za-z0-9]{0,20}([A-Za-z0-9 .,&'()\-]{3,60}?)(?:\s{2,}|\s+(?:name\s+and\s+address|PAN|TAN)|$)/i);
    const nm = text.match(/name\s+and\s+address\s+of\s+the\s+employee[^A-Za-z0-9]{0,20}([A-Za-z .]{3,40}?)(?:\s+(?:name\s+and\s+address|PAN|TAN|Assessment)|$)/i);
    if (emp) out.meta.employer = emp[1].trim();
    if (nm) out.meta.name = nm[1].trim();
    out.foundCount = Object.values(out.found).filter(Boolean).length;
    out.total = FIELDS.length;
    return out;
  }

  // Sample used by the "Try a sample Form 16" button so the flow can be shown without a real document.
  const SAMPLE = `FORM NO. 16 Part A Certificate under section 203 of the Income-tax Act, 1961 for tax deducted at source on salary
Name and address of the Employer Sunrise Technologies Pvt Ltd, Pune  PAN of the Deductor AABCS1234F  TAN of the Deductor PNES12345A
Name and address of the Employee Rahul Sharma  PAN of the Employee ABCPS1234K  Assessment Year 2026-27  Period with the Employer From 01-Apr-2025 To 31-Mar-2026
Summary of tax deducted at source Total (Rs.) 1,18,000.00 Total amount of tax deducted and deposited 1,18,000.00
Part B (Annexure) Details of Salary Paid and any other income and tax deducted
1. Gross Salary (a) Salary as per provisions contained in section 17(1) 14,40,000.00 (e) Total 14,40,000.00
2. Less: Allowance to the extent exempt under section 10 Total amount of exemption claimed under section 10 1,20,000.00
Standard deduction under section 16(ia) 50,000.00 Tax on employment under section 16(iii) 2,400.00
Deductions under Chapter VI-A: (a) Deduction in respect of life insurance premia, contributions to provident fund etc. under section 80C 1,50,000.00 1,50,000.00
(b) Deduction in respect of contribution by taxpayer to pension scheme under section 80CCD (1B) 50,000.00 50,000.00
(c) Deduction in respect of contribution by employer to pension scheme under section 80CCD (2) 40,000.00 40,000.00
(d) Deduction in respect of health insurance premia under section 80D 25,000.00 25,000.00
Total taxable income 10,02,600.00`;

  return { parseForm16, FIELDS, SAMPLE };
});
