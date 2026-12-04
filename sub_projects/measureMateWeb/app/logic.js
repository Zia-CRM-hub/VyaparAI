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

  // ---------- platform: features, permissions, insights (shared by the shop app, the super admin and the demo) ----------
  const FEATURES = [
    { key: "measurements", label: "Measurements", hint: "Customer measurements with version history" },
    { key: "orders", label: "Orders", hint: "Orders, delivery dates and the status pipeline" },
    { key: "payments", label: "Payments", hint: "Advances and payments (needs Orders)" },
    { key: "whatsapp", label: "WhatsApp messages", hint: "One-tap WhatsApp updates to customers" },
    { key: "print", label: "Print slips", hint: "Printable order slips" },
    { key: "export", label: "CSV export", hint: "Download customers and orders" },
    { key: "reports", label: "Reports", hint: "Collections, outstanding and top customers" },
    { key: "staff", label: "Staff access", hint: "Owner can add limited staff users" },
    { key: "manual", label: "User manual", hint: "Shows the in-app help guide to the shop's team" },
  ];
  const DEFAULT_OFF = ["reports", "manual"];                          // off until the super admin switches them on for a shop
  const PERMS = [
    { key: "payments", label: "Record and remove payments" },
    { key: "delete", label: "Delete customers and orders" },
    { key: "export", label: "Export CSV files" },
  ];
  const DEFAULT_LIMITS = { maxStaff: 3, maxCustomers: 0 };            // 0 = no limit
  const effectiveFeatures = (f) => { const o = {}; FEATURES.forEach((x) => { o[x.key] = !f || f[x.key] === undefined ? !DEFAULT_OFF.includes(x.key) : f[x.key] === true; }); o.payments = o.payments && o.orders; return o; };
  const defaultFeatures = () => effectiveFeatures({});
  const allFeatures = () => Object.fromEntries(FEATURES.map((x) => [x.key, true]));          // support mode sees everything
  const can = (sess, perm) => !!sess && (sess.role !== "staff" || (sess.perms || []).includes(perm));

  const addDays = (date, n) => { const d = new Date(date + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return ymd(d); };
  const liveSets = (db) => {
    const orders = db.orders || [], ids = new Set(orders.map((o) => o.id));
    return { customers: db.customers || [], measurements: db.measurements || [], orders, payments: (db.payments || []).filter((p) => ids.has(p.orderId)) };
  };

  // Headline numbers for one shop. The Apps Script backend computes the same figures (tests keep both in step).
  function shopStats(db, from) {
    const d = liveSets(db), billed = r2(d.orders.filter((o) => o.status !== "Cancelled").reduce((s, o) => s + orderTotal(o), 0)), cut = addDays(from, -29);
    const stamps = [...d.customers, ...d.measurements, ...d.orders, ...(db.payments || [])].map((x) => x.updatedAt || x.createdAt || "").filter(Boolean);
    return {
      customers: d.customers.length, measurements: d.measurements.length, orders: d.orders.length,
      active: d.orders.filter(isActive).length, overdue: d.orders.filter((o) => isOverdue(o, from)).length,
      billed, collected: r2(d.payments.reduce((s, p) => s + num(p.amount), 0)),
      collected30: r2(d.payments.filter((p) => String(p.date) >= cut && String(p.date) <= from).reduce((s, p) => s + num(p.amount), 0)),
      outstanding: r2(d.orders.filter((o) => o.status !== "Cancelled").reduce((s, o) => s + Math.max(0, orderBalance(o, d.payments)), 0)),
      lastActivity: stamps.sort().pop() || "",
    };
  }
  const sumStats = (list) => list.reduce((t, s) => { for (const k of ["customers", "measurements", "orders", "active", "overdue", "billed", "collected", "collected30", "outstanding"]) t[k] = r2((t[k] || 0) + num(s && s[k])); return t; }, {});

  // Collected (payments) and billed (new orders) for the last n months, oldest first.
  function monthly(db, n, from) {
    const d = liveSets(db), out = [];
    for (let i = n - 1; i >= 0; i--) { const dt = new Date(from.slice(0, 7) + "-01T00:00:00Z"); dt.setUTCMonth(dt.getUTCMonth() - i); out.push({ month: ymd(dt).slice(0, 7), collected: 0, billed: 0 }); }
    const at = (m) => out.find((x) => x.month === m);
    d.payments.forEach((p) => { const x = at(String(p.date).slice(0, 7)); if (x) x.collected = r2(x.collected + num(p.amount)); });
    d.orders.filter((o) => o.status !== "Cancelled").forEach((o) => { const x = at(String(o.createdAt || "").slice(0, 7)); if (x) x.billed = r2(x.billed + orderTotal(o)); });
    return out;
  }
  const byMethod = (db) => METHODS.map((m) => ({ method: m, amount: r2(liveSets(db).payments.filter((p) => p.method === m).reduce((s, p) => s + num(p.amount), 0)) }));
  const byStatus = (db) => STATUSES.map((s) => ({ status: s, count: (db.orders || []).filter((o) => o.status === s).length }));
  const nameOf = (db, id) => ((db.customers || []).find((c) => c.id === id) || {}).name || "Deleted customer";
  function topCustomers(db, n) {
    const d = liveSets(db), m = {};
    d.orders.filter((o) => o.status !== "Cancelled").forEach((o) => { const x = (m[o.customerId] = m[o.customerId] || { id: o.customerId, name: nameOf(db, o.customerId), orders: 0, billed: 0, paid: 0 }); x.orders++; x.billed = r2(x.billed + orderTotal(o)); x.paid = r2(x.paid + orderPaid(o, d.payments)); });
    return Object.values(m).sort((a, b) => b.billed - a.billed).slice(0, n || 10);
  }
  function outstandingOrders(db) {
    const d = liveSets(db);
    return d.orders.filter((o) => o.status !== "Cancelled").map((o) => ({ id: o.id, customer: nameOf(db, o.customerId), status: o.status, dueDate: o.dueDate, balance: orderBalance(o, d.payments) })).filter((x) => x.balance > 0).sort((a, b) => b.balance - a.balance);
  }
  function ledger(db) {
    const d = liveSets(db), byO = Object.fromEntries(d.orders.map((o) => [o.id, o]));
    return d.payments.map((p) => ({ id: p.id, orderId: p.orderId, customer: nameOf(db, byO[p.orderId].customerId), amount: num(p.amount), method: p.method, date: p.date, note: p.note || "" })).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : -1));
  }
  function customerSummary(db) {
    const d = liveSets(db);
    return d.customers.map((c) => {
      const os = d.orders.filter((o) => o.customerId === c.id), live = os.filter((o) => o.status !== "Cancelled"), billed = r2(live.reduce((s, o) => s + orderTotal(o), 0)), paid = r2(live.reduce((s, o) => s + orderPaid(o, d.payments), 0));
      return { id: c.id, name: c.name, phone: c.phone || "", orders: os.length, billed, paid, balance: r2(billed - paid), lastOrder: os.map((o) => String(o.createdAt || "").slice(0, 10)).sort().pop() || "" };
    });
  }

  return { FEATURES, PERMS, DEFAULT_LIMITS, effectiveFeatures, defaultFeatures, allFeatures, can, addDays, shopStats, sumStats, monthly, byMethod, byStatus, topCustomers, outstandingOrders, ledger, customerSummary, STATUSES, ACTIVE, METHODS, GARMENTS, num, r2, convert, convertValues, orderTotal, orderPaid, orderBalance, isActive, today, daysUntil, isOverdue, dashboard, latestMeasurements, history, searchCustomers, inr, phone10, waLink };
});
