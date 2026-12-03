/* MeasureMate logic: pure functions, no I/O. Works in the browser (window.MM) and Node (module.exports). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MM = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const STATUSES = ["Received", "Cutting", "Stitching", "Trial", "Ready", "Delivered", "Cancelled"];
  const ACTIVE = ["Received", "Cutting", "Stitching", "Trial", "Ready"];
  const METHODS = ["cash", "upi", "card", "bank", "other"];
  const GARMENTS = {
    Shirt: ["Neck", "Chest", "Waist", "Hip", "Shoulder", "Sleeve length", "Shirt length", "Cuff"],
    Trouser: ["Waist", "Hip", "Thigh", "Knee", "Bottom", "Inseam", "Length", "Rise"],
    Kurta: ["Chest", "Waist", "Hip", "Shoulder", "Sleeve length", "Kurta length", "Neck", "Armhole"],
    Blouse: ["Bust", "Waist", "Shoulder", "Sleeve length", "Blouse length", "Armhole", "Front neck", "Back neck"],
    "Suit / Blazer": ["Chest", "Waist", "Hip", "Shoulder", "Sleeve length", "Jacket length", "Neck", "Bicep"],
    "Salwar / Churidar": ["Waist", "Hip", "Thigh", "Knee", "Calf", "Ankle", "Length"],
    "Lehenga / Skirt": ["Waist", "Hip", "Length"],
    Custom: [],
  };
  const num = (v) => { const x = typeof v === "number" ? v : parseFloat(String(v == null ? "" : v).replace(/[^0-9.\-]/g, "")); return Number.isFinite(x) ? x : 0; };
  const r2 = (x) => Math.round(x * 100) / 100;

  const convert = (value, from, to) => (from === to ? num(value) : from === "cm" ? r2(num(value) / 2.54) : r2(num(value) * 2.54));
  const convertValues = (values, from, to) => { const o = {}; for (const k in values) if (values[k] !== "" && values[k] != null) o[k] = convert(values[k], from, to); return o; };

  const orderTotal = (o) => r2((o.items || []).reduce((s, i) => s + num(i.qty) * num(i.rate), 0));
  const orderPaid = (o, payments) => r2((payments || []).filter((p) => p.orderId === o.id).reduce((s, p) => s + num(p.amount), 0));
  const orderBalance = (o, payments) => r2(orderTotal(o) - orderPaid(o, payments));
  const isActive = (o) => ACTIVE.includes(o.status);

  const ymd = (d) => d.toISOString().slice(0, 10);
  const today = () => { const d = new Date(); return ymd(new Date(d.getTime() - d.getTimezoneOffset() * 60000)); };    // local date
  const daysUntil = (date, from) => Math.round((Date.parse((date || from) + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86400000);
  const isOverdue = (o, from) => isActive(o) && !!o.dueDate && daysUntil(o.dueDate, from) < 0;

  function dashboard(db, from) {
    const orders = db.orders || [], active = orders.filter(isActive);
    const balanceDue = r2(orders.filter((o) => o.status !== "Cancelled").reduce((s, o) => s + Math.max(0, orderBalance(o, db.payments)), 0));
    return {
      customers: (db.customers || []).length,
      active: active.length,
      overdue: active.filter((o) => isOverdue(o, from)),
      dueSoon: active.filter((o) => { const n = daysUntil(o.dueDate, from); return n >= 0 && n <= 3; }),
      ready: orders.filter((o) => o.status === "Ready"),
      balanceDue,
      byStatus: STATUSES.reduce((m, s) => ((m[s] = orders.filter((o) => o.status === s).length), m), {}),
    };
  }

  // Latest version of each garment for one customer, newest first.
  function latestMeasurements(measurements, customerId) {
    const best = {};
    (measurements || []).filter((m) => m.customerId === customerId).forEach((m) => { if (!best[m.garment] || m.version > best[m.garment].version) best[m.garment] = m; });
    return Object.values(best).sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  }
  const history = (measurements, customerId, garment) => (measurements || []).filter((m) => m.customerId === customerId && m.garment === garment).sort((a, b) => b.version - a.version);

  function searchCustomers(list, q) {
    const s = String(q || "").trim().toLowerCase(), digits = s.replace(/\D/g, "");
    if (!s) return list;
    return list.filter((c) => c.name.toLowerCase().includes(s) || (digits.length >= 3 && String(c.phone || "").replace(/\D/g, "").includes(digits)) || String(c.id).toLowerCase() === s);
  }

  const inr = (x) => "₹" + Math.round(num(x)).toLocaleString("en-IN");
  const phone10 = (p) => String(p || "").replace(/\D/g, "").slice(-10);
  const waLink = (phone, text) => (phone10(phone).length === 10 ? "https://wa.me/91" + phone10(phone) + "?text=" + encodeURIComponent(text) : "");

  return { STATUSES, ACTIVE, METHODS, GARMENTS, num, r2, convert, convertValues, orderTotal, orderPaid, orderBalance, isActive, today, daysUntil, isOverdue, dashboard, latestMeasurements, history, searchCustomers, inr, phone10, waLink };
});
