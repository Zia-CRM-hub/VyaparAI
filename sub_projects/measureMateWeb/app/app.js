/* MeasureMate: customers, versioned measurements, orders and payments for tailors and boutiques.
 * React 18 + htm, no build step. Data lives in a Google Sheet through backend/Code.gs, or in this browser in demo mode. */
const { useState, useEffect, useMemo, useRef } = React;
const cssObj = (s) => Object.fromEntries(s.split(";").filter((x) => x.includes(":")).map((x) => { const i = x.indexOf(":"); return [x.slice(0, i).trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase()), x.slice(i + 1).trim()]; }));
const h = (type, props, ...kids) => React.createElement(type, props && typeof props.style === "string" ? { ...props, style: cssObj(props.style) } : props, ...kids);
const html = htm.bind(h);
const { inr, num, STATUSES, GARMENTS, METHODS } = MM;
const CFG = window.MM_CONFIG || {};
const DEMO = !CFG.API_URL;                      // no Google script yet: run on sample data stored in this browser only
const SESSION_KEY = "mm-session-v2", STASH_KEY = "mm-admin-stash-v1";

/* ---------- icons, toast ---------- */
const ICON = {
  home: "M3 11l9-8 9 8 M5 10v10h14V10 M10 20v-6h4v6", users: "M16 11a4 4 0 10-8 0 4 4 0 008 0z M4 21a8 8 0 0116 0", ruler: "M3 17L17 3l4 4L7 21z M7 13l2 2 M10 10l2 2 M13 7l2 2",
  bag: "M6 7h12l1 14H5z M9 7a3 3 0 016 0", gear: "M12 15a3 3 0 100-6 3 3 0 000 6z M19 12a7 7 0 00-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 00-2-1.2L14.2 3h-4l-.4 2.7a7 7 0 00-2 1.2l-2.3-1-2 3.4 2 1.5A7 7 0 005 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-1a7 7 0 002 1.2l.4 2.7h4l.4-2.7a7 7 0 002-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z",
  plus: "M12 5v14 M5 12h14", check: "M5 12l5 5 9-10", arrow: "M5 12h14 M13 6l6 6-6 6", back: "M19 12H5 M11 6l-6 6 6 6", search: "M11 18a7 7 0 100-14 7 7 0 000 14z M21 21l-5-5",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z", trash: "M4 7h16 M10 11v6 M14 11v6 M6 7l1 13h10l1-13 M9 7V4h6v3",
  print: "M7 9V3h10v6 M7 17H5a2 2 0 01-2-2v-4a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2h-2 M7 14h10v7H7z", sun: "M12 8a4 4 0 100 8 4 4 0 000-8z M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4",
  moon: "M20 14.5A8.5 8.5 0 119.5 4a7 7 0 0010.5 10.5z", refresh: "M20 11a8 8 0 10-2.3 5.7 M20 4v7h-7", alert: "M12 9v4 M12 17h.01 M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  info: "M12 21a9 9 0 100-18 9 9 0 000 18z M12 8h.01 M11 12h1v5h1", lock: "M5 11h14v10H5z M8 11V7a4 4 0 018 0v4", out: "M9 21H5V3h4 M16 17l5-5-5-5 M21 12H9", download: "M12 4v12 M7 11l5 5 5-5 M5 20h14", msg: "M4 5h16v11H9l-5 4z", chart: "M4 20V10 M10 20V4 M16 20v-7 M22 20H2", shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4", shop: "M3 9l2-5h14l2 5 M4 9v11h16V9 M9 20v-6h6v6", lock2: "M5 11h14v10H5z",
};
const Icon = ({ n: name, size = 18 }) => html`<svg class="ic" width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d=${ICON[name]} /></svg>`;
const toastBus = { push: null };
const toast = (msg, kind = "ok") => { if (toastBus.push) toastBus.push(msg, kind); };
function ToastHost() {
  const [list, setList] = useState([]);
  useEffect(() => { toastBus.push = (msg, kind) => { const id = Math.random(); setList((l) => [...l, { id, msg, kind }]); setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 3800); }; return () => { toastBus.push = null; }; }, []);
  return html`<div class="toasts" role="status" aria-live="polite">${list.map((t) => html`<div key=${t.id} class=${"toast " + (t.kind === "ok" ? "" : t.kind)}><${Icon} n=${t.kind === "ok" ? "check" : "alert"} size=${16} />${t.msg}</div>`)}</div>`;
}

/* ---------- messages ---------- */
const ERR = { invalid_token: "Please sign in again.", wrong_code: "That Shop ID or access code is not right.", locked: "Too many wrong tries. Please wait 10 minutes.", not_configured: "The platform is not set up yet. See backend/SETUP.md.", network: "No connection. Please check your internet and try again.", server_error: "Something went wrong. Please try again.", not_found: "That record no longer exists.", has_orders: "This customer has orders, so it cannot be deleted.", immutable: "Measurements cannot be changed. Save a new version instead.", bad_entity: "Unknown record type.", bad_request: "Unknown request.",
  shop_suspended: "This shop is switched off. Please contact MeasureMate support.", shop_archived: "This shop is closed. Please contact MeasureMate support.", shop_expired: "This shop's plan has ended. Please contact MeasureMate support.", user_disabled: "Your access has been switched off. Please ask the shop owner.", must_change_code: "Please set your own access code first.",
  feature_off: "This feature is not switched on for your shop.", not_allowed: "You do not have permission to do that.", limit_customers: "Your shop has reached its customer limit. Please contact MeasureMate support.", limit_staff: "You have reached the staff limit for your plan.", code_taken: "Please choose a different code.", invalid_code: "Use at least 8 letters and numbers, different from the old code." };
const FIELD = { name: "name", phone: "phone number", email: "email", customerId: "customer", garment: "garment", unit: "unit", values: "measurements (numbers only)", items: "items (garment, quantity, rate)", dueDate: "due date", trialDate: "trial date", status: "status", orderId: "order", amount: "amount", method: "payment method", date: "date", note: "note", notes: "notes", address: "address", shop_name: "shop name", role: "role", perms: "permissions", features: "features", limits: "limits", expiresOn: "expiry date", ownerName: "owner name", ownerPhone: "owner phone number", ownerEmail: "owner email", shopId: "shop" };
const errMsg = (code) => ERR[code] || (/^invalid_/.test(code || "") ? "Please check the " + (FIELD[code.slice(8)] || code.slice(8)) + "." : ERR.server_error);
const AUTH_LOST = ["invalid_token", "user_disabled", "shop_suspended", "shop_archived", "shop_expired"];       // the server ended this session

/* ---------- demo store (a sample platform kept in this browser: a super admin, three shops, codes) ---------- */
const DEMO_CODES = { super: "super-demo-1", owner: "OWNER-2468", staff: "STAFF-1357" };
const ALL_PERMS = MM.PERMS.map((x) => x.key);
const Demo = {
  KEY: "mm-demo-v2",
  shopData(v) {
    const t = MM.today(), add = (n) => MM.addDays(t, n), stamp = (n) => add(n) + "T10:00:00.000Z";
    const c = (id, name, phone, notes) => ({ id, name, phone, email: "", address: "", notes, createdAt: stamp(-70), updatedAt: stamp(-70), deleted: "" });
    const m = (id, cid, garment, version, unit, values, note) => ({ id, customerId: cid, garment, version, unit, values, note, createdAt: stamp(-30), updatedAt: stamp(-30), deleted: "" });
    const o = (id, cid, items, status, due, ago, notes) => ({ id, customerId: cid, items, total: MM.orderTotal({ items }), status, dueDate: add(due), trialDate: "", notes, createdAt: stamp(-ago), updatedAt: stamp(-ago), deleted: "" });
    const p = (id, oid, amount, method, ago, note) => ({ id, orderId: oid, amount, method, date: add(-ago), note, createdAt: stamp(-ago), updatedAt: stamp(-ago), deleted: "" });
    const log = (os) => os.flatMap((x) => [{ orderId: x.id, from: "", to: "Received", at: x.createdAt }, ...(x.status !== "Received" ? [{ orderId: x.id, from: "Received", to: x.status, at: x.createdAt }] : [])]);
    if (v === 1) {
      const os = [o("O0001", "C0001", [{ garment: "Blouse", qty: 2, rate: 650, measurementId: "M0002" }], "Stitching", -1, 12, "Boat neck, hook back"), o("O0002", "C0002", [{ garment: "Shirt", qty: 3, rate: 800, measurementId: "M0003" }, { garment: "Trouser", qty: 1, rate: 1100, measurementId: "M0004" }], "Trial", 2, 6, ""), o("O0003", "C0003", [{ garment: "Salwar / Churidar", qty: 2, rate: 700, measurementId: "" }], "Ready", 5, 3, ""), o("O0004", "C0001", [{ garment: "Kurta", qty: 1, rate: 1800, measurementId: "" }], "Delivered", -20, 48, "")];
      return { seq: { C: 3, M: 4, O: 4, P: 4 }, shop: { name: "Demo Tailors", phone: "", address: "", footer: "Thank you for your order" },
        customers: [c("C0001", "Priya Nair", "+919876543210", "Prefers silk. Likes extra seam allowance."), c("C0002", "Rahul Mehta", "+919812345678", ""), c("C0003", "Anita Rao", "", "Regular customer")],
        measurements: [m("M0001", "C0001", "Blouse", 1, "in", { Bust: 34, Waist: 28, Shoulder: 14, "Sleeve length": 12, "Blouse length": 15 }, "First fitting"), m("M0002", "C0001", "Blouse", 2, "in", { Bust: 34.5, Waist: 28.5, Shoulder: 14, "Sleeve length": 12, "Blouse length": 15 }, "Slightly looser waist"), m("M0003", "C0002", "Shirt", 1, "in", { Neck: 15.5, Chest: 40, Waist: 34, Shoulder: 17.5, "Sleeve length": 25, "Shirt length": 29 }, ""), m("M0004", "C0002", "Trouser", 1, "in", { Waist: 34, Hip: 40, Thigh: 24, Bottom: 16, Inseam: 31, Length: 41 }, "")],
        orders: os, payments: [p("P0001", "O0001", 500, "cash", 12, "Advance"), p("P0002", "O0002", 1500, "upi", 6, "Advance"), p("P0003", "O0004", 1800, "card", 20, "Full payment"), p("P0004", "O0003", 400, "cash", 3, "Advance")], log: log(os) };
    }
    if (v === 2) {
      const os = [o("O0001", "C0001", [{ garment: "Lehenga / Skirt", qty: 1, rate: 9500, measurementId: "" }], "Cutting", 9, 5, "Bridal, zardozi border"), o("O0002", "C0002", [{ garment: "Suit / Blazer", qty: 1, rate: 7200, measurementId: "" }], "Delivered", -10, 40, ""), o("O0003", "C0002", [{ garment: "Shirt", qty: 4, rate: 950, measurementId: "" }], "Received", 6, 1, "")];
      return { seq: { C: 2, M: 0, O: 3, P: 3 }, shop: { name: "Royal Boutique", phone: "", address: "", footer: "Visit again" },
        customers: [c("C0001", "Meera Kapoor", "+919845012345", "Wedding in two weeks"), c("C0002", "Vikram Singh", "+919900112233", "")], measurements: [],
        orders: os, payments: [p("P0001", "O0001", 4000, "bank", 5, "Advance"), p("P0002", "O0002", 7200, "upi", 38, "Paid in full"), p("P0003", "O0003", 1000, "cash", 1, "Advance")], log: log(os) };
    }
    return { seq: { C: 1, M: 0, O: 0, P: 0 }, shop: { name: "Old Town Stitchers", phone: "", address: "", footer: "" }, customers: [c("C0001", "Test Customer", "", "")], measurements: [], orders: [], payments: [], log: [] };
  },
  seed() {
    const now = new Date().toISOString(), F = MM.defaultFeatures(), user = (id, shopId, name, role, code, perms) => ({ id, shopId, name, role, perms, code, active: "Y", mustChange: "", ver: 1, createdAt: now, lastLoginAt: "" });
    const shop = (id, name, ownerName, status, features, limits, notes) => ({ id, name, ownerName, ownerPhone: "", ownerEmail: "", status, expiresOn: "", features, limits, notes, createdAt: now, updatedAt: now });
    return {
      shops: [shop("S0001", "Demo Tailors", "Asha Verma", "active", { ...F, reports: true, manual: true }, { maxStaff: 3, maxCustomers: 0 }, "Pilot shop: reports and user manual switched on"), shop("S0002", "Royal Boutique", "Kiran Shah", "active", { ...F, measurements: false, whatsapp: false, export: false }, { maxStaff: 1, maxCustomers: 0 }, "Measurements switched off on this plan."), shop("S0003", "Old Town Stitchers", "Imran Qureshi", "suspended", F, { maxStaff: 3, maxCustomers: 0 }, "Suspended: renewal pending")],
      users: [user("U0001", "S0001", "Asha Verma", "owner", "OWNER2468", ALL_PERMS), user("U0002", "S0001", "Ramesh (staff)", "staff", "STAFF1357", []), user("U0003", "S0002", "Kiran Shah", "owner", "BOUTIQUE7391", ALL_PERMS), user("U0004", "S0003", "Imran Qureshi", "owner", "OLDTOWN5520", ALL_PERMS)],
      audit: [{ at: now, actor: "super", action: "shop_create", shopId: "S0001", detail: "Demo Tailors" }],
      data: { S0001: this.shopData(1), S0002: this.shopData(2), S0003: this.shopData(3) },
    };
  },
  load() { try { const d = JSON.parse(localStorage.getItem(this.KEY)); if (d && d.shops && d.data) return d; } catch {} const d = this.seed(); this.store(d); return d; },
  store(d) { try { localStorage.setItem(this.KEY, JSON.stringify(d)); } catch {} },
  reset() { try { localStorage.removeItem(this.KEY); } catch {} },
  newCode() { const abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", b = crypto.getRandomValues(new Uint8Array(8)); return Array.from(b, (x) => abc[x % abc.length]).join(""); },
  show: (c) => c.slice(0, 4) + "-" + c.slice(4),
  pub: (u) => ({ id: u.id, name: u.name, role: u.role, perms: u.perms, active: u.active === "Y", mustChange: u.mustChange === "Y", lastLoginAt: u.lastLoginAt, createdAt: u.createdAt }),
  session(role, shop, user, perms, features) { return { ok: true, role, shopId: shop ? shop.id : "", userId: user ? user.id : role === "super" ? "SUPER" : "SUPPORT", ...(shop ? { shopName: shop.name, features, perms, name: user ? user.name : "Support", mustChange: !!(user && user.mustChange === "Y") } : {}) }; },
  tok(role, shopId, user) { return "demo:" + role + ":" + shopId + ":" + (user ? user.id : "-") + ":" + (user ? user.ver : 0); },
  auth(b, d) {
    const f = String(b.token || "").split(":"); if (f[0] !== "demo") return { err: "invalid_token" };
    if (f[1] === "super") return { role: "super", shopId: "", userId: "SUPER" };
    const shop = d.shops.find((x) => x.id === f[2]); if (!shop) return { err: "invalid_token" };
    if (f[1] === "support") return { role: "support", shopId: shop.id, userId: "SUPPORT", shop, features: MM.allFeatures(), perms: ALL_PERMS };
    const user = d.users.find((x) => x.id === f[3]); if (!user || user.shopId !== shop.id || String(user.ver) !== f[4]) return { err: "invalid_token" };
    if (user.active !== "Y") return { err: "user_disabled" };
    if (shop.status !== "active") return { err: "shop_" + shop.status };
    if (shop.expiresOn && shop.expiresOn < MM.today()) return { err: "shop_expired" };
    return { role: user.role, shopId: shop.id, userId: user.id, shop, user, features: MM.effectiveFeatures(shop.features), perms: user.role === "owner" ? ALL_PERMS : user.perms };
  },
  call(action, b) {
    const d = this.load(), norm = (v) => String(v == null ? "" : v).toUpperCase().replace(/[\s\-]/g, ""), now = new Date().toISOString(), exp = Math.floor(Date.now() / 1000) + 43200;
    if (action === "login") {
      const sid = String(b.shopId || "").trim().toUpperCase();
      if (!sid) { if (String(b.code) !== DEMO_CODES.super) return { ok: false, error: "wrong_code" }; return { ...this.session("super"), token: "demo:super:-:-:0", exp }; }
      const shop = d.shops.find((x) => x.id === sid), user = shop && d.users.find((x) => x.shopId === sid && norm(b.code) && x.code === norm(b.code));
      if (!user) return { ok: false, error: "wrong_code" };
      if (shop.status !== "active") return { ok: false, error: "shop_" + shop.status };
      if (user.active !== "Y") return { ok: false, error: "user_disabled" };
      user.lastLoginAt = now; d.audit.push({ at: now, actor: user.role + ":" + user.id, action: "login", shopId: sid, detail: "" }); this.store(d);
      return { ...this.session(user.role, shop, user, user.role === "owner" ? ALL_PERMS : user.perms, MM.effectiveFeatures(shop.features)), token: this.tok(user.role, sid, user), exp };
    }
    const a = this.auth(b, d); if (a.err) return { ok: false, error: a.err };
    const actor = a.role === "super" || a.role === "support" ? a.role : a.role + ":" + a.userId, sup = a.role === "super" || a.role === "support", log = (act, sid, detail) => d.audit.push({ at: now, actor, action: act, shopId: sid || "", detail });
    if (action === "check") return a.role === "super" ? this.session("super") : this.session(a.role, a.shop, a.user, a.perms, a.features);
    if (a.role === "super") return this.admin(action, b, d, log, now);
    if (a.user && a.user.mustChange === "Y" && action !== "changeCode") return { ok: false, error: "must_change_code" };
    const live = (l) => l.filter((x) => x.deleted !== "Y"), data = d.data[a.shopId], hasP = (k) => sup || a.perms.includes(k), team = () => d.users.filter((u) => u.shopId === a.shopId);
    if (action === "changeCode") {
      if (!a.user) return { ok: false, error: "not_allowed" }; const next = norm(b.code);
      if (a.user.code !== norm(b.current)) return { ok: false, error: "wrong_code" };
      if (next.length < 8 || !/[A-Z]/.test(next) || !/\d/.test(next) || next === a.user.code) return { ok: false, error: "invalid_code" };
      if (team().some((u) => u.id !== a.user.id && u.code === next)) return { ok: false, error: "code_taken" };
      a.user.code = next; a.user.ver += 1; a.user.mustChange = ""; log("code_change", a.shopId, a.user.id); this.store(d); return { ok: true, token: this.tok(a.user.role, a.shopId, a.user), exp };
    }
    if (action.startsWith("team")) {
      if (a.role === "staff") return { ok: false, error: "not_allowed" }; if (a.role === "owner" && !a.features.staff) return { ok: false, error: "feature_off" };
      if (action === "team") return { ok: true, users: team().map(this.pub) };
      return this.teamAction(action, b, d, a, log, sup);
    }
    if (action === "all") { const f = a.features; return { ok: true, session: this.session(a.role, a.shop, a.user, a.perms, a.features), customers: live(data.customers), measurements: f.measurements ? live(data.measurements) : [], orders: f.orders ? live(data.orders) : [], payments: f.payments ? live(data.payments) : [], shop: data.shop, log: f.orders ? data.log : [] }; }
    if (action === "saveShop") { if (a.role === "staff") return { ok: false, error: "not_allowed" }; data.shop = { name: String(b.shop.name || "").slice(0, 80), phone: String(b.shop.phone || "").slice(0, 20), address: String(b.shop.address || "").slice(0, 200), footer: String(b.shop.footer || "").slice(0, 200) }; this.store(d); return { ok: true, shop: data.shop }; }
    const list = data[b.entity], ft = { measurements: "measurements", orders: "orders", payments: "payments" }[b.entity];
    if (!list || !["customers", "measurements", "orders", "payments"].includes(b.entity)) return { ok: false, error: "bad_entity" };
    if (ft && !a.features[ft]) return { ok: false, error: "feature_off" };
    if (action === "delete") {
      if (b.entity === "payments" ? !hasP("payments") : !hasP("delete")) return { ok: false, error: "not_allowed" };
      const r = list.find((x) => x.id === b.id); if (!r) return { ok: false, error: "not_found" };
      if (b.entity === "customers" && live(data.orders).some((x) => x.customerId === b.id)) return { ok: false, error: "has_orders" };
      r.deleted = "Y"; this.store(d); return { ok: true };
    }
    if (action === "save") {
      if (b.entity === "payments" && !hasP("payments")) return { ok: false, error: "not_allowed" };
      const rec = b.record || {}, pre = { customers: "C", measurements: "M", orders: "O", payments: "P" }[b.entity]; let obj;
      if (b.entity === "customers" && (!String(rec.name || "").trim())) return { ok: false, error: "invalid_name" };
      if (rec.id) {
        if (b.entity === "measurements") return { ok: false, error: "immutable" };
        obj = list.find((x) => x.id === rec.id); if (!obj) return { ok: false, error: "not_found" };
        if (b.entity === "orders" && rec.status && rec.status !== obj.status) data.log.push({ orderId: obj.id, from: obj.status, to: rec.status, at: now });
        Object.assign(obj, rec, { updatedAt: now });
      } else {
        const max = a.shop && a.shop.limits && a.shop.limits.maxCustomers; if (b.entity === "customers" && max && a.role !== "support" && live(list).length >= max) return { ok: false, error: "limit_customers" };
        data.seq[pre] += 1; obj = { ...rec, id: pre + String(data.seq[pre]).padStart(4, "0"), createdAt: now, updatedAt: now, deleted: "" };
        if (b.entity === "customers") { obj.email = obj.email || ""; obj.address = obj.address || ""; obj.notes = obj.notes || ""; obj.phone = obj.phone ? "+91" + MM.phone10(obj.phone) : ""; }
        if (b.entity === "measurements") obj.version = 1 + Math.max(0, ...list.filter((x) => x.customerId === obj.customerId && x.garment === obj.garment).map((x) => x.version));
        if (b.entity === "orders") { obj.status = obj.status || "Received"; obj.trialDate = obj.trialDate || ""; data.log.push({ orderId: obj.id, from: "", to: obj.status, at: now }); }
        list.push(obj);
      }
      if (b.entity === "orders") obj.total = MM.orderTotal(obj);
      this.store(d); return { ok: true, record: obj };
    }
    return { ok: false, error: "bad_request" };
  },
  teamAction(action, b, d, a, log, sup) {
    const now = new Date().toISOString(), sid = a.shopId, mine = d.users.filter((u) => u.shopId === sid), perms = (v) => (Array.isArray(v) ? v.filter((k) => ALL_PERMS.includes(k)) : []);
    const shop = d.shops.find((x) => x.id === sid), u = b.id ? mine.find((x) => x.id === b.id) : null;
    if (action === "teamSave") {
      if (!String(b.name || "").trim()) return { ok: false, error: "invalid_name" };
      if (u) { if (!sup && u.role !== "staff") return { ok: false, error: "not_allowed" }; u.name = String(b.name).trim().slice(0, 80); if (u.role === "staff") u.perms = perms(b.perms); log("user_update", sid, u.id); this.store(d); return { ok: true, user: this.pub(u) }; }
      const role = sup && b.role === "owner" ? "owner" : "staff";
      if (!sup && role === "staff" && mine.filter((x) => x.role === "staff" && x.active === "Y").length >= shop.limits.maxStaff) return { ok: false, error: "limit_staff" };
      const code = this.newCode(), nu = { id: "U" + String(d.users.length + 1).padStart(4, "0"), shopId: sid, name: String(b.name).trim().slice(0, 80), role, perms: role === "owner" ? ALL_PERMS : perms(b.perms), code, active: "Y", mustChange: "Y", ver: 1, createdAt: now, lastLoginAt: "" };
      d.users.push(nu); log("user_create", sid, nu.id + " " + role); this.store(d); return { ok: true, user: this.pub(nu), code: this.show(code) };
    }
    if (!u) return { ok: false, error: "not_found" };
    if (!sup && u.role !== "staff") return { ok: false, error: "not_allowed" };
    if (action === "teamReset") { if (u.id === a.userId && !sup) return { ok: false, error: "not_allowed" }; const code = this.newCode(); u.code = code; u.ver += 1; u.mustChange = "Y"; log("code_reset", sid, u.id); this.store(d); return { ok: true, user: this.pub(u), code: this.show(code) }; }
    if (action === "teamActive") { if (u.id === a.userId && !b.active) return { ok: false, error: "not_allowed" }; u.active = b.active ? "Y" : "N"; log(b.active ? "user_enable" : "user_disable", sid, u.id); this.store(d); return { ok: true, user: this.pub(u) }; }
    return { ok: false, error: "bad_request" };
  },
  admin(action, b, d, log, now) {
    const today = MM.today(), pub = (s) => { const us = d.users.filter((u) => u.shopId === s.id); return { id: s.id, name: s.name, ownerName: s.ownerName, ownerPhone: s.ownerPhone, ownerEmail: s.ownerEmail, status: s.status, expiresOn: s.expiresOn, features: MM.effectiveFeatures(s.features), limits: s.limits, notes: s.notes, stats: MM.shopStats(d.data[s.id], today), statsAt: now, createdAt: s.createdAt, sheetUrl: "", users: us.length, activeUsers: us.filter((u) => u.active === "Y").length, lastLoginAt: us.map((u) => u.lastLoginAt).sort().pop() || "" }; };
    if (action === "adminOverview") return { ok: true, controlUrl: "", shops: d.shops.map(pub), now };
    if (action === "adminAudit") return { ok: true, rows: d.audit.filter((r) => !b.shopId || r.shopId === b.shopId).slice(-(b.limit || 100)).reverse() };
    if (action === "adminShopSave") {
      const s = b.shop || {}; let cur = d.shops.find((x) => x.id === s.id);
      if (!cur) {
        if (!String(s.name || "").trim()) return { ok: false, error: "invalid_name" };
        const id = "S" + String(d.shops.length + 1).padStart(4, "0"), code = this.newCode();
        cur = { id, name: String(s.name).trim().slice(0, 80), ownerName: String(s.ownerName || "").slice(0, 80), ownerPhone: String(s.ownerPhone || ""), ownerEmail: String(s.ownerEmail || ""), status: "active", expiresOn: s.expiresOn || "", features: MM.effectiveFeatures(s.features), limits: { ...MM.DEFAULT_LIMITS, ...(s.limits || {}) }, notes: String(s.notes || ""), createdAt: now, updatedAt: now };
        const ow = { id: "U" + String(d.users.length + 1).padStart(4, "0"), shopId: id, name: cur.ownerName || "Owner", role: "owner", perms: ALL_PERMS, code, active: "Y", mustChange: "Y", ver: 1, createdAt: now, lastLoginAt: "" };
        d.shops.push(cur); d.users.push(ow); d.data[id] = { seq: { C: 0, M: 0, O: 0, P: 0 }, shop: { name: cur.name, phone: "", address: "", footer: "Thank you for your order" }, customers: [], measurements: [], orders: [], payments: [], log: [] };
        log("shop_create", id, cur.name); this.store(d); return { ok: true, shop: pub(cur), owner: this.pub(ow), code: this.show(code) };
      }
      for (const k of ["name", "ownerName", "ownerPhone", "ownerEmail", "status", "expiresOn", "notes"]) if (k in s) cur[k] = String(s[k]);
      if (s.features) cur.features = MM.effectiveFeatures(s.features);
      if (s.limits) cur.limits = { ...MM.DEFAULT_LIMITS, ...s.limits };
      cur.updatedAt = now; log("shop_update", cur.id, Object.keys(s).filter((k) => k !== "id").join(",")); this.store(d); return { ok: true, shop: pub(cur) };
    }
    const sh = d.shops.find((x) => x.id === b.shopId); if (!sh) return { ok: false, error: "not_found" };
    if (action === "adminShopData") { const x = d.data[sh.id], live = (l) => l.filter((r) => r.deleted !== "Y"); return { ok: true, shopId: sh.id, shopName: sh.name, sheetUrl: "", customers: live(x.customers), measurements: live(x.measurements), orders: live(x.orders), payments: live(x.payments), shop: x.shop, log: x.log }; }
    if (action === "adminRefreshStats") return { ok: true, shopId: sh.id, stats: MM.shopStats(d.data[sh.id], today), statsAt: now };
    if (action === "adminSupport") { log("support_open", sh.id, sh.name); this.store(d); return { ...this.session("support", sh, null, ALL_PERMS, MM.allFeatures()), token: this.tok("support", sh.id, null), exp: Math.floor(Date.now() / 1000) + 7200 }; }
    if (action === "adminUsers") return { ok: true, users: d.users.filter((u) => u.shopId === sh.id).map(this.pub) };
    const map = { adminUserSave: "teamSave", adminUserReset: "teamReset", adminUserActive: "teamActive" };
    if (map[action]) return this.teamAction(map[action], b, d, { shopId: sh.id, userId: "SUPER" }, log, true);
    return { ok: false, error: "bad_request" };
  },
};

/* ---------- API ---------- */
const Api = {
  token: "",
  async call(action, body = {}) {
    if (DEMO) { await new Promise((r) => setTimeout(r, 120)); return Demo.call(action, { token: this.token, ...body }); }
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 25000);
    try {
      const r = await fetch(CFG.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action, token: this.token, ...body }), signal: ctl.signal, redirect: "follow", credentials: "omit", referrerPolicy: "no-referrer" });
      return await r.json();
    } catch { return { ok: false, error: "network" }; } finally { clearTimeout(timer); }
  },
};
const Session = {
  get() { try { const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY)); if (s && s.token && s.exp > Date.now() / 1000) return s; } catch {} return null; },
  set(s, keep) { try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); if (keep) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(SESSION_KEY); } catch {} },
  clear() { try { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(STASH_KEY); } catch {} },
  stash(s) { try { if (s) sessionStorage.setItem(STASH_KEY, JSON.stringify(s)); else sessionStorage.removeItem(STASH_KEY); } catch {} },
  stashed() { try { const s = JSON.parse(sessionStorage.getItem(STASH_KEY)); if (s && s.token && s.exp > Date.now() / 1000) return s; } catch {} return null; },
};
const Ctx = React.createContext({ f: MM.defaultFeatures(), can: () => true, sess: null });          // what the signed-in user may see and do
const useCtx = () => React.useContext(Ctx);

/* ---------- helpers ---------- */
const parseRoute = () => (location.hash.replace(/^#\/?/, "") || "dashboard").split("/").map(decodeURIComponent);
const go = (path) => { location.hash = "#/" + path; };
function useRoute() { const [r, setR] = useState(parseRoute); useEffect(() => { const f = () => setR(parseRoute()); window.addEventListener("hashchange", f); return () => window.removeEventListener("hashchange", f); }, []); return r; }
const fmtDate = (d) => (d ? new Date(d + (d.length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "-");
const byId = (list, id) => (list || []).find((x) => x.id === id);
const maskPhone = (p) => (p ? p.replace(/^\+91/, "+91 ") : "-");
function useTheme() { const [t, setT] = useState(() => document.documentElement.getAttribute("data-theme") || "light"); const flip = () => { const nx = t === "dark" ? "light" : "dark"; document.documentElement.setAttribute("data-theme", nx); try { localStorage.setItem("mm-theme", nx); } catch {} setT(nx); }; return [t, flip]; }
const csvCell = (v) => { let s = String(v == null ? "" : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };   // the leading quote stops Excel running text as a formula
const downloadText = (name, text, type = "text/csv") => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };

/* ---------- small UI ---------- */
const Field = ({ label, hint, children }) => html`<label class="fld">${label ? html`<span class="lbl">${label}</span>` : null}${children}${hint ? html`<div class="hint">${hint}</div>` : null}</label>`;
const Txt = ({ label, hint, value, onChange, ...rest }) => html`<${Field} label=${label} hint=${hint}><input type="text" value=${value == null ? "" : value} onInput=${(e) => onChange(e.target.value)} ...${rest} /><//>`;
const Card = ({ title, action, children }) => html`<section class="card">${title || action ? html`<div class="card-h"><h2>${title}</h2>${action}</div>` : null}${children}</section>`;
const Chip = ({ s }) => html`<span class=${"chip s-" + String(s).toLowerCase()}>${s}</span>`;
const Empty = ({ icon = "info", children }) => html`<div class="empty"><${Icon} n=${icon} size=${28} /><p>${children}</p></div>`;
const Back = ({ to, children = "Back" }) => html`<a class="back" href=${"#/" + to}><${Icon} n="back" size=${16} /> ${children}</a>`;

/* ---------- login ---------- */
function Login({ onLogin }) {
  const [sid, setSid] = useState(() => { try { return localStorage.getItem("mm-last-shop") || ""; } catch { return ""; } }), [pass, setPass] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [keep, setKeep] = useState(false);
  const admin = window.MM_ENTRY === "admin", ready = pass && (admin || sid.trim());      // the platform admin page is a separate, unlinked address
  const run = async () => {
    setBusy(true); setErr(""); const r = await Api.call("login", admin ? { code: pass } : { shopId: sid.trim(), code: pass }); setBusy(false);
    if (!r.ok) return setErr(errMsg(r.error));
    if (!admin) { try { localStorage.setItem("mm-last-shop", sid.trim().toUpperCase()); } catch {} }
    const { ok, ...sess } = r; onLogin(sess, keep && !admin);
  };
  return html`<div class="login"><div class="logincard"><${Logo} big=${true} /><h1>${admin ? "Platform admin" : "Welcome to MeasureMate"}</h1><p class="sub">${admin ? "Restricted: for MeasureMate platform administrators only." : "Your measurements. Our creativity. A better you."}</p>
    ${DEMO ? html`<div class="note warn"><${Icon} n="info" size=${18} /><div><b>Demo mode.</b> Sample data saved in this browser only.<br />${admin ? html`Platform admin code: <b>${DEMO_CODES.super}</b>` : html`Shop ID <b>S0001</b>, code <b>${DEMO_CODES.owner}</b> (owner) or <b>${DEMO_CODES.staff}</b> (staff).`}</div></div>` : null}
    ${admin ? null : html`<${Field} label="Shop ID" hint="Given to you by MeasureMate, for example S0001"><input type="text" autoFocus=${!sid} autocapitalize="characters" autocomplete="username" spellcheck="false" maxlength="12" value=${sid} onInput=${(e) => setSid(e.target.value.toUpperCase())} /><//>`}
    <${Field} label=${admin ? "Platform admin code" : "Access code"}><input type="password" autoFocus=${admin || !!sid} autocomplete="current-password" value=${pass} onInput=${(e) => setPass(e.target.value)} onKeyDown=${(e) => e.key === "Enter" && ready && run()} /><//>
    ${admin ? null : html`<label class="chk"><input type="checkbox" checked=${keep} onChange=${(e) => setKeep(e.target.checked)} /><span>Keep me signed in on this device</span></label>`}
    ${err ? html`<div class="note bad"><${Icon} n="alert" size=${18} /><div>${err}</div></div>` : null}
    <button class="btn primary lg" style="width:100%" onClick=${run} disabled=${busy || !ready}>${busy ? "Signing in..." : "Sign in"}</button>
    <p class="powered"><img src="assets/vyaparai-logo.png" alt="VyaparAI" width="345" height="200" /> Powered by VyaparAI</p></div></div>`;
}
const Logo = ({ big }) => (big ? html`<img class="loginlogo" src="assets/measuremate-logo.jpg" width="720" height="505" alt="MeasureMate: fit your style" />` : html`<span class="logo"><img class="wordmark" src="assets/measuremate-wordmark.jpg" width="545" height="86" alt="MeasureMate" /></span>`);

/* ---------- access codes ---------- */
function ChangeCodeForm({ forced, onDone }) {
  const [f, setF] = useState({ cur: "", next: "", again: "" }), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e.target.value }));
  const clean = f.next.toUpperCase().replace(/[\s-]/g, ""), strong = clean.length >= 8 && /[A-Z]/.test(clean) && /\d/.test(clean);
  const run = async () => {
    setErr(""); if (!strong) return setErr("Use at least 8 letters and numbers, with at least one letter and one number."); if (f.next !== f.again) return setErr("The two new codes are not the same.");
    setBusy(true); const r = await Api.call("changeCode", { current: f.cur, code: f.next }); setBusy(false);
    if (!r.ok) return setErr(errMsg(r.error)); onDone(r);
  };
  return html`<div><${Field} label=${forced ? "The code you were given" : "Current code"}><input type="password" autocomplete="current-password" value=${f.cur} onInput=${set("cur")} /><//>
    <${Field} label="New access code" hint="At least 8 letters and numbers. Only you should know it."><input type="password" autocomplete="new-password" value=${f.next} onInput=${set("next")} /><//>
    <${Field} label="Type the new code again"><input type="password" autocomplete="new-password" value=${f.again} onInput=${set("again")} onKeyDown=${(e) => e.key === "Enter" && f.cur && run()} /><//>
    ${err ? html`<div class="note bad"><${Icon} n="alert" size=${18} /><div>${err}</div></div>` : null}
    <button class="btn primary" onClick=${run} disabled=${busy || !f.cur || !f.next}>${busy ? "Saving..." : "Save new code"}</button></div>`;
}
function ForcedChange({ sess, onDone, onLogout }) {
  return html`<div class="login"><div class="logincard"><${Logo} big=${true} /><h1>Choose your own access code</h1>
    <p class="sub">Hello ${sess.name || ""}. The code you were given is only for your first sign-in. Pick one that only you know.</p>
    <${ChangeCodeForm} forced=${true} onDone=${onDone} /><p class="switchmode"><button class="linkbtn" onClick=${onLogout}>Sign out</button></p></div></div>`;
}
// One-time display of a freshly made access code, with ready-to-send text.
function CodeReveal({ code, shopId, shopName, userName, phone, role, onClose }) {
  const link = location.href.split("#")[0], text = "Welcome to MeasureMate!\nShop: " + shopName + "\nShop ID: " + shopId + "\nAccess code: " + code + "\nSign in at: " + link + "\nYou will be asked to choose your own access code the first time. Please keep it private.";
  const copy = async () => { try { await navigator.clipboard.writeText(text); toast("Copied. Paste it into WhatsApp, SMS or email."); } catch { toast("Copy is blocked in this browser. Select the text and copy it.", "warn"); } };
  const wa = MM.waLink(phone, text);
  return html`<div class="reveal" role="alertdialog" aria-label="New access code"><h3>${role === "owner" ? "Owner" : "Staff"} access for ${userName}</h3>
    <div class="codebox"><div><small>Shop ID</small><b>${shopId}</b></div><div><small>Access code</small><b class="big">${code}</b></div></div>
    <div class="note warn"><${Icon} n="lock" size=${18} /><div><b>This code is shown only once.</b> It is not stored anywhere readable, so it cannot be looked up later. Send it now. If it is lost, make a new one. They will be asked to choose their own code at first sign-in.</div></div>
    <textarea class="handover" readonly rows="6" onFocus=${(e) => e.target.select()} value=${text}></textarea>
    <div class="actions"><button class="btn primary" onClick=${copy}><${Icon} n="msg" size=${16} /> Copy message</button>${wa ? html`<a class="btn" href=${wa} target="_blank" rel="noopener noreferrer"><${Icon} n="msg" size=${16} /> Send on WhatsApp</a>` : null}<button class="btn ghost" onClick=${onClose}>I have saved it. Close</button></div></div>`;
}
const when = (t) => (t ? new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "Never");
// Owner view (shopId from the session) and super admin view (a chosen shop) share this panel.
function TeamPanel({ shopId, shopName, phone, admin }) {
  const names = admin ? { list: "adminUsers", save: "adminUserSave", reset: "adminUserReset", active: "adminUserActive" } : { list: "team", save: "teamSave", reset: "teamReset", active: "teamActive" };
  const call = (k, body) => Api.call(names[k], admin ? { shopId, ...body } : body);
  const [users, setUsers] = useState(null), [form, setForm] = useState(null), [reveal, setReveal] = useState(null), [busy, setBusy] = useState(false);
  const load = async () => { const r = await call("list", {}); if (r.ok) setUsers(r.users); else { setUsers([]); toast(errMsg(r.error), "bad"); } };
  useEffect(() => { setUsers(null); setForm(null); setReveal(null); load(); }, [shopId]);
  const show = (r) => setReveal({ code: r.code, userName: r.user.name, role: r.user.role });
  const save = async () => { setBusy(true); const r = await call("save", { id: form.id, name: form.name, role: form.role, perms: form.perms }); setBusy(false); if (!r.ok) return toast(errMsg(r.error), "bad"); setForm(null); await load(); if (r.code) show(r); else toast("Saved."); };
  const reset = async (u) => { if (!confirm("Make a new access code for " + u.name + "? Their old code stops working and they are signed out.")) return; const r = await call("reset", { id: u.id }); if (!r.ok) return toast(errMsg(r.error), "bad"); await load(); show(r); };
  const toggle = async (u) => { if (u.active && !confirm("Switch off access for " + u.name + "? They are signed out straight away.")) return; const r = await call("active", { id: u.id, active: !u.active }); if (!r.ok) return toast(errMsg(r.error), "bad"); toast(u.active ? "Access switched off." : "Access switched on."); load(); };
  const flip = (k) => setForm((f) => ({ ...f, perms: f.perms.includes(k) ? f.perms.filter((x) => x !== k) : [...f.perms, k] }));
  return html`<${Card} title="Team and access codes" action=${html`<button class="btn sm primary" onClick=${() => setForm({ id: "", name: "", role: "staff", perms: [] })}><${Icon} n="plus" size=${14} /> Add person</button>`}>
    <p class="muted">Each person signs in with the Shop ID <b>${shopId}</b> and their own access code. Staff can add customers, measurements and orders; you choose what else they may do.</p>
    ${reveal ? html`<${CodeReveal} ...${reveal} shopId=${shopId} shopName=${shopName} phone=${phone} onClose=${() => setReveal(null)} />` : null}
    ${form ? html`<div class="subcard"><h3>${form.id ? "Edit person" : "New person"}</h3><${Txt} label="Name" value=${form.name} onChange=${(v) => setForm({ ...form, name: v })} maxlength="80" autoFocus />
      ${admin && !form.id ? html`<${Field} label="Role"><select value=${form.role} onChange=${(e) => setForm({ ...form, role: e.target.value })}><option value="staff">Staff (limited)</option><option value="owner">Owner (full shop access)</option></select><//>` : null}
      ${form.role === "staff" ? html`<div class="fld"><span class="lbl">Staff may also</span>${MM.PERMS.map((p) => html`<label class="chk" key=${p.key}><input type="checkbox" checked=${form.perms.includes(p.key)} onChange=${() => flip(p.key)} /><span>${p.label}</span></label>`)}</div>` : null}
      <div class="actions"><button class="btn primary" onClick=${save} disabled=${busy || !form.name.trim()}>${busy ? "Saving..." : form.id ? "Save" : "Create and show code"}</button><button class="btn ghost" onClick=${() => setForm(null)}>Cancel</button></div></div>` : null}
    ${users === null ? html`<p class="muted">Loading...</p>` : html`<div class="list">${users.map((u) => html`<div class="row static" key=${u.id}><div class="row-main"><b>${u.name} <span class=${"chip " + (u.role === "owner" ? "s-ready" : "")}>${u.role === "owner" ? "Owner" : "Staff"}</span>${u.active ? "" : html` <span class="chip s-cancelled">Off</span>`}${u.mustChange ? html` <span class="chip s-trial">Code not changed yet</span>` : null}</b>
      <small>${u.id} · last sign-in ${when(u.lastLoginAt)}${u.role === "staff" ? " · " + (u.perms.length ? "also: " + u.perms.map((k) => (MM.PERMS.find((p) => p.key === k) || {}).label || k).join(", ") : "basic access only") : ""}</small></div>
      <div class="row-side inline">${u.role === "staff" || admin ? html`<button class="btn sm" onClick=${() => setForm({ id: u.id, name: u.name, role: u.role, perms: u.perms })}>Edit</button>` : null}${u.role === "staff" || admin ? html`<button class="btn sm" onClick=${() => reset(u)}>New code</button><button class="btn sm ghost" onClick=${() => toggle(u)}>${u.active ? "Switch off" : "Switch on"}</button>` : null}</div></div>`)}</div>`}<//>`;
}

/* ---------- shared charts and tables ---------- */
const monthName = (m) => new Date(m + "-01T00:00:00Z").toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const BarList = ({ rows, fmt = (v) => v, empty = "Nothing to show yet." }) => { const max = Math.max(1, ...rows.map((r) => r.value)); return rows.length ? html`<div class="bars">${rows.map((r) => html`<div class="bar-row" key=${r.label}><span class="bar-l">${r.label}</span><span class="bar-t"><i style=${"width:" + (r.value > 0 ? Math.max(2, (r.value / max) * 100) : 0) + "%"}></i></span><b class="bar-v">${fmt(r.value)}</b></div>`)}</div>` : html`<p class="muted">${empty}</p>`; };
const MonthBars = ({ data }) => { const max = Math.max(1, ...data.flatMap((m) => [m.collected, m.billed])); const w = (v) => "width:" + (v > 0 ? Math.max(2, (v / max) * 100) : 0) + "%";
  return html`<div class="bars"><div class="legend"><span><i class="k1"></i> Collected</span><span><i class="k2"></i> Billed (new orders)</span></div>${data.map((m) => html`<div class="bar-row" key=${m.month}><span class="bar-l">${monthName(m.month)}</span><span class="bar-t two"><i class="b1" style=${w(m.collected)}></i><i class="b2" style=${w(m.billed)}></i></span><b class="bar-v">${inr(m.collected)}<small> / ${inr(m.billed)}</small></b></div>`)}</div>`; };
const downloadCsv = (name, rows) => downloadText(name, rows.map((r) => r.map(csvCell).join(",")).join("\r\n"));

/* ---------- dashboard ---------- */
function OrderRow({ o, db }) {
  const c = byId(db.customers, o.customerId), bal = MM.orderBalance(o, db.payments), od = MM.isOverdue(o, MM.today());
  return html`<a class="row" href=${"#/orders/" + o.id}><div class="row-main"><b>${c ? c.name : "Deleted customer"}</b><small>${o.id} · ${o.items.map((i) => i.qty + " " + i.garment).join(", ")}</small></div><div class="row-side"><${Chip} s=${o.status} /><small class=${od ? "late" : ""}>${od ? "Overdue · " : "Due "}${fmtDate(o.dueDate)}</small>${bal > 0 && o.status !== "Cancelled" ? html`<small>Balance ${inr(bal)}</small>` : null}</div></a>`;
}
function Dashboard({ db }) {
  const { f } = useCtx(), d = useMemo(() => MM.dashboard(db, MM.today()), [db]);
  if (!f.orders) return html`<div><div class="tiles"><a class="tile" href="#/customers"><span>Customers</span><b>${d.customers}</b></a>${f.measurements ? html`<a class="tile" href="#/customers"><span>Saved measurements</span><b>${db.measurements.length}</b></a>` : null}</div><div class="quick"><a class="btn primary" href="#/customers/new"><${Icon} n="plus" size=${16} /> New customer</a></div></div>`;
  const Tile = ({ label, value, tone, to }) => html`<a class=${"tile " + (tone || "")} href=${"#/" + (to || "orders")}><span>${label}</span><b>${value}</b></a>`;
  const List = ({ title, list, empty }) => html`<${Card} title=${title}>${list.length ? html`<div class="list">${list.slice(0, 6).map((o) => html`<${OrderRow} key=${o.id} o=${o} db=${db} />`)}</div>` : html`<p class="muted">${empty}</p>`}<//>`;
  return html`<div><div class="tiles"><${Tile} label="Active orders" value=${d.active} /><${Tile} label="Overdue" value=${d.overdue.length} tone=${d.overdue.length ? "bad" : ""} /><${Tile} label="Due in 3 days" value=${d.dueSoon.length} tone=${d.dueSoon.length ? "warn" : ""} /><${Tile} label="Ready to collect" value=${d.ready.length} tone="ok" />${f.payments ? html`<${Tile} label="Balance to collect" value=${inr(d.balanceDue)} />` : null}<${Tile} label="Customers" value=${d.customers} to="customers" /></div>
    <div class="quick"><a class="btn primary" href="#/order/new"><${Icon} n="plus" size=${16} /> New order</a><a class="btn" href="#/customers/new"><${Icon} n="plus" size=${16} /> New customer</a></div>
    <div class="grid2"><${List} title="Overdue" list=${d.overdue} empty="Nothing overdue. Well done!" /><${List} title="Due in the next 3 days" list=${d.dueSoon} empty="Nothing due in the next 3 days." /></div>
    <${List} title="Ready for collection" list=${d.ready} empty="No finished orders waiting." /></div>`;
}

/* ---------- customers ---------- */
function Customers({ db }) {
  const [q, setQ] = useState("");
  const list = useMemo(() => MM.searchCustomers(db.customers, q).slice().sort((a, b) => a.name.localeCompare(b.name)), [db, q]);
  return html`<div><div class="toolbar"><div class="search"><${Icon} n="search" size=${16} /><input type="text" placeholder="Search by name or phone" value=${q} onInput=${(e) => setQ(e.target.value)} aria-label="Search customers" /></div><a class="btn primary" href="#/customers/new"><${Icon} n="plus" size=${16} /> Add customer</a></div>
    ${list.length ? html`<div class="list">${list.map((c) => { const orders = db.orders.filter((o) => o.customerId === c.id), act = orders.filter(MM.isActive).length; return html`<a key=${c.id} class="row" href=${"#/customers/" + c.id}><span class="av">${c.name.slice(0, 1).toUpperCase()}</span><div class="row-main"><b>${c.name}</b><small>${maskPhone(c.phone)}</small></div><div class="row-side"><small>${orders.length} order${orders.length === 1 ? "" : "s"}</small>${act ? html`<span class="chip s-stitching">${act} active</span>` : null}</div></a>`; })}</div>` : html`<${Empty} icon="users">${q ? "No customer matches your search." : "No customers yet. Add your first customer."}<//>`}</div>`;
}
function CustomerForm({ db, id, act }) {
  const cur = id ? byId(db.customers, id) : null;
  const [f, setF] = useState(() => ({ name: cur ? cur.name : "", phone: cur ? cur.phone : "", email: cur ? cur.email : "", address: cur ? cur.address : "", notes: cur ? cur.notes : "" })), [busy, setBusy] = useState(false);
  if (id && !cur) return html`<${Empty}>This customer was not found.<//>`;
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const submit = async () => { if (!f.name.trim()) return toast("Please enter the customer's name.", "bad"); setBusy(true); const r = await act.save("customers", { ...(cur ? { id } : {}), ...f }); setBusy(false); if (r.ok) { toast(cur ? "Customer updated." : "Customer added."); go("customers/" + r.record.id); } };
  return html`<div><${Back} to=${cur ? "customers/" + id : "customers"} /><${Card} title=${cur ? "Edit customer" : "New customer"}>
    <${Txt} label="Full name" value=${f.name} onChange=${set("name")} maxlength="80" autoFocus />
    <${Txt} label="Mobile number" hint="Used for WhatsApp updates. Optional." value=${f.phone} onChange=${set("phone")} inputmode="tel" maxlength="16" placeholder="98765 43210" />
    <div class="cols"><${Txt} label="Email" value=${f.email} onChange=${set("email")} maxlength="80" /><${Txt} label="Address" value=${f.address} onChange=${set("address")} maxlength="200" /></div>
    <${Field} label="Notes" hint="Fabric likes, fitting habits, anything useful"><textarea rows="3" maxlength="500" value=${f.notes} onInput=${(e) => set("notes")(e.target.value)}></textarea><//>
    <div class="actions"><button class="btn primary" onClick=${submit} disabled=${busy}>${busy ? "Saving..." : "Save customer"}</button><a class="btn ghost" href=${"#/" + (cur ? "customers/" + id : "customers")}>Cancel</a></div><//></div>`;
}
function MeasureCard({ m, db, cid }) {
  const hist = MM.history(db.measurements, cid, m.garment), keys = Object.keys(m.values);
  return html`<div class="mcard"><div class="mcard-h"><b>${m.garment}</b><span class="chip">v${m.version}</span><small>${fmtDate(m.createdAt.slice(0, 10))}</small></div>
    <div class="vals">${keys.slice(0, 6).map((k) => html`<span key=${k}>${k} <b>${m.values[k]}</b></span>`)}${keys.length > 6 ? html`<span>+${keys.length - 6} more</span>` : null}<em>${m.unit === "in" ? "inches" : "cm"}</em></div>
    ${m.note ? html`<small class="muted">${m.note}</small>` : null}
    <div class="actions"><a class="btn sm" href=${"#/measure/" + cid + "/" + encodeURIComponent(m.garment)}>Update (new version)</a></div>
    ${hist.length > 1 ? html`<details><summary>History (${hist.length} versions)</summary>${hist.map((v) => html`<div class="hist" key=${v.id}><b>v${v.version}</b> ${fmtDate(v.createdAt.slice(0, 10))}: ${Object.entries(v.values).map(([k, x]) => k + " " + x).join(", ")} (${v.unit})${v.note ? " · " + v.note : ""}</div>`)}</details>` : null}</div>`;
}
function CustomerDetail({ db, id, act }) {
  const c = byId(db.customers, id); if (!c) return html`<${Empty}>This customer was not found.<//>`;
  const ms = MM.latestMeasurements(db.measurements, id), orders = db.orders.filter((o) => o.customerId === id).sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  const { f, can } = useCtx();
  const remove = async () => { if (!confirm("Delete " + c.name + "? Their measurements stay in your sheet but disappear from the app.")) return; const r = await act.del("customers", id); if (r.ok) { toast("Customer deleted."); go("customers"); } };
  return html`<div><${Back} to="customers" /><${Card}>
    <div class="cust-h"><span class="av big">${c.name.slice(0, 1).toUpperCase()}</span><div><h2>${c.name}</h2><p class="muted">${maskPhone(c.phone)}${c.email ? " · " + c.email : ""}${c.address ? " · " + c.address : ""}</p></div></div>
    ${c.notes ? html`<p class="notes">${c.notes}</p>` : null}
    <div class="actions">${f.orders ? html`<a class="btn primary" href=${"#/order/new/" + id}><${Icon} n="plus" size=${16} /> New order</a>` : null}<a class="btn" href=${"#/customers/" + id + "/edit"}>Edit</a>${f.whatsapp && MM.waLink(c.phone, "Hello " + c.name + ",") ? html`<a class="btn" href=${MM.waLink(c.phone, "Hello " + c.name + ",")} target="_blank" rel="noopener noreferrer"><${Icon} n="msg" size=${16} /> WhatsApp</a>` : null}${can("delete") ? html`<button class="btn danger" onClick=${remove} aria-label="Delete customer"><${Icon} n="trash" size=${16} /></button>` : null}</div><//>
    ${f.measurements ? html`<${Card} title="Measurements" action=${html`<a class="btn sm primary" href=${"#/measure/" + id}><${Icon} n="plus" size=${14} /> Add</a>`}>${ms.length ? html`<div class="mgrid">${ms.map((m) => html`<${MeasureCard} key=${m.id} m=${m} db=${db} cid=${id} />`)}</div>` : html`<p class="muted">No measurements yet.</p>`}<//>` : null}
    ${f.orders ? html`<${Card} title="Orders">${orders.length ? html`<div class="list">${orders.map((o) => html`<${OrderRow} key=${o.id} o=${o} db=${db} />`)}</div>` : html`<p class="muted">No orders yet.</p>`}<//>` : null}</div>`;
}

/* ---------- measurements ---------- */
function MeasureForm({ db, cid, garmentParam, act }) {
  const c = byId(db.customers, cid);
  const [garment, setGarment] = useState(garmentParam || "Shirt"), [unit, setUnit] = useState("in"), [vals, setVals] = useState({}), [extra, setExtra] = useState([]), [note, setNote] = useState(""), [busy, setBusy] = useState(false);
  const prev = useMemo(() => MM.history(db.measurements, cid, garment)[0], [db, cid, garment]);
  useEffect(() => { if (prev) { setUnit(prev.unit); setVals(prev.values); setExtra(Object.keys(prev.values).filter((k) => !(GARMENTS[garment] || []).includes(k)).map((k) => k)); } else { setVals({}); setExtra([]); } setNote(""); }, [garment, prev && prev.id]);
  if (!c) return html`<${Empty}>Customer not found.<//>`;
  const fields = [...(GARMENTS[garment] || []), ...extra.filter((k) => !(GARMENTS[garment] || []).includes(k))];
  const flip = (to) => { if (to === unit) return; setVals(MM.convertValues(vals, unit, to)); setUnit(to); };
  const addField = () => { const n = prompt("Name of the measurement (for example: Bicep)"); if (n && n.trim()) setExtra((e) => [...e, n.trim().slice(0, 30)]); };
  const submit = async () => {
    const values = {}; fields.forEach((k) => { if (vals[k] !== "" && vals[k] != null && num(vals[k]) > 0) values[k] = num(vals[k]); });
    if (!Object.keys(values).length) return toast("Enter at least one measurement.", "bad");
    setBusy(true); const r = await act.save("measurements", { customerId: cid, garment, unit, values, note }); setBusy(false);
    if (r.ok) { toast("Saved as version " + r.record.version + "."); go("customers/" + cid); }
  };
  return html`<div><${Back} to=${"customers/" + cid} /><${Card} title=${"Measurements for " + c.name}>
    <div class="cols"><${Field} label="Garment"><select value=${garment} onChange=${(e) => setGarment(e.target.value)}>${Object.keys(GARMENTS).map((g) => html`<option key=${g} value=${g}>${g}</option>`)}</select><//>
    <${Field} label="Unit"><div class="segs"><button type="button" class=${"seg" + (unit === "in" ? " on" : "")} onClick=${() => flip("in")}>Inches</button><button type="button" class=${"seg" + (unit === "cm" ? " on" : "")} onClick=${() => flip("cm")}>Centimetres</button></div><//></div>
    ${prev ? html`<div class="note info"><${Icon} n="info" size=${18} /><div>Starting from version ${prev.version} (${fmtDate(prev.createdAt.slice(0, 10))}). Saving creates version ${prev.version + 1}; the old one is kept.</div></div>` : null}
    <div class="mfields">${fields.map((k) => html`<label key=${k} class="mf"><span>${k}</span><input type="text" inputmode="decimal" placeholder="0" value=${vals[k] == null ? "" : vals[k]} onInput=${(e) => setVals((v) => ({ ...v, [k]: e.target.value.replace(/[^0-9.]/g, "") }))} /></label>`)}</div>
    <button class="btn sm" onClick=${addField}><${Icon} n="plus" size=${14} /> Add another measurement</button>
    <${Field} label="Note" hint="For example: slightly loose, wears heels"><input type="text" maxlength="300" value=${note} onInput=${(e) => setNote(e.target.value)} /><//>
    <div class="actions"><button class="btn primary" onClick=${submit} disabled=${busy}>${busy ? "Saving..." : "Save measurements"}</button><a class="btn ghost" href=${"#/customers/" + cid}>Cancel</a></div><//></div>`;
}

/* ---------- orders ---------- */
function Orders({ db }) {
  const [filter, setFilter] = useState("Active"), [q, setQ] = useState("");
  const list = useMemo(() => db.orders.filter((o) => (filter === "All" ? true : filter === "Active" ? MM.isActive(o) : o.status === filter)).filter((o) => { const s = q.trim().toLowerCase(), c = byId(db.customers, o.customerId); return !s || o.id.toLowerCase() === s || (c && c.name.toLowerCase().includes(s)); }).sort((a, b) => (a.dueDate > b.dueDate ? 1 : -1)), [db, filter, q]);
  return html`<div><div class="toolbar"><div class="search"><${Icon} n="search" size=${16} /><input type="text" placeholder="Search by customer or order number" value=${q} onInput=${(e) => setQ(e.target.value)} aria-label="Search orders" /></div><a class="btn primary" href="#/order/new"><${Icon} n="plus" size=${16} /> New order</a></div>
    <div class="chips" role="tablist">${["Active", ...STATUSES, "All"].map((s) => html`<button key=${s} class=${"fchip" + (filter === s ? " on" : "")} onClick=${() => setFilter(s)}>${s}</button>`)}</div>
    ${list.length ? html`<div class="list">${list.map((o) => html`<${OrderRow} key=${o.id} o=${o} db=${db} />`)}</div>` : html`<${Empty} icon="bag">No orders here.<//>`}</div>`;
}
function OrderForm({ db, cid0, act }) {
  const { f, can } = useCtx(), takesAdvance = f.payments && can("payments");
  const [cid, setCid] = useState(cid0 || ""), [items, setItems] = useState([{ garment: "Shirt", qty: 1, rate: "" }]), [due, setDue] = useState(() => { const d = new Date(MM.today() + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 7); return d.toISOString().slice(0, 10); });
  const [trial, setTrial] = useState(""), [notes, setNotes] = useState(""), [adv, setAdv] = useState(""), [method, setMethod] = useState("cash"), [busy, setBusy] = useState(false);
  const total = MM.orderTotal({ items });
  const setItem = (i, k, v) => setItems((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const latest = (g) => (cid ? MM.history(db.measurements, cid, g)[0] : null);
  const submit = async () => {
    if (!cid) return toast("Please choose a customer.", "bad");
    if (!items.every((i) => num(i.qty) >= 1 && num(i.rate) >= 0 && String(i.rate) !== "")) return toast("Please enter quantity and rate for every item.", "bad");
    if (takesAdvance && num(adv) > total) return toast("Advance cannot be more than the order total.", "bad");
    setBusy(true);
    const r = await act.save("orders", { customerId: cid, dueDate: due, trialDate: trial, notes, status: "Received", items: items.map((i) => ({ garment: i.garment, qty: num(i.qty), rate: num(i.rate), measurementId: (latest(i.garment) || {}).id || "" })) });
    if (r.ok && takesAdvance && num(adv) > 0) await act.save("payments", { orderId: r.record.id, amount: num(adv), method, date: MM.today(), note: "Advance" });
    setBusy(false); if (r.ok) { toast("Order " + r.record.id + " created."); go("orders/" + r.record.id); }
  };
  return html`<div><${Back} to=${cid0 ? "customers/" + cid0 : "orders"} /><${Card} title="New order">
    <${Field} label="Customer"><select value=${cid} onChange=${(e) => setCid(e.target.value)}><option value="">Choose a customer</option>${db.customers.slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => html`<option key=${c.id} value=${c.id}>${c.name}${c.phone ? " (" + maskPhone(c.phone) + ")" : ""}</option>`)}</select><//>
    ${!db.customers.length ? html`<div class="note info"><${Icon} n="info" size=${18} /><div>Add a customer first. <a href="#/customers/new">Add customer</a></div></div>` : null}
    <h3>Items</h3>${items.map((it, i) => { const m = latest(it.garment); return html`<div class="item" key=${i}><div class="item-row"><select value=${it.garment} onChange=${(e) => setItem(i, "garment", e.target.value)} aria-label="Garment">${Object.keys(GARMENTS).map((g) => html`<option key=${g} value=${g}>${g}</option>`)}</select>
      <input type="text" inputmode="numeric" value=${it.qty} onInput=${(e) => setItem(i, "qty", e.target.value.replace(/\D/g, ""))} aria-label="Quantity" placeholder="Qty" />
      <div class="money"><span>₹</span><input type="text" inputmode="decimal" value=${it.rate} onInput=${(e) => setItem(i, "rate", e.target.value.replace(/[^0-9.]/g, ""))} placeholder="Rate each" aria-label="Rate" /></div>
      ${items.length > 1 ? html`<button class="btn sm ghost" onClick=${() => setItems((l) => l.filter((_, j) => j !== i))} aria-label="Remove item"><${Icon} n="trash" size=${14} /></button>` : null}</div>
      ${cid && f.measurements ? html`<small class=${m ? "ok-text" : "late"}>${m ? "Using " + it.garment + " measurements v" + m.version + " (" + fmtDate(m.createdAt.slice(0, 10)) + ")" : "No " + it.garment + " measurements saved yet"}${m ? "" : " "}${m ? null : html`<a href=${"#/measure/" + cid + "/" + encodeURIComponent(it.garment)}>Add now</a>`}</small>` : null}</div>`; })}
    <button class="btn sm" onClick=${() => setItems((l) => [...l, { garment: "Shirt", qty: 1, rate: "" }])}><${Icon} n="plus" size=${14} /> Add item</button>
    <div class="cols" style="margin-top:14px"><${Field} label="Delivery date"><input type="date" value=${due} onInput=${(e) => setDue(e.target.value)} /><//><${Field} label="Trial date (optional)"><input type="date" value=${trial} onInput=${(e) => setTrial(e.target.value)} /><//></div>
    <${Field} label="Notes"><input type="text" maxlength="500" value=${notes} onInput=${(e) => setNotes(e.target.value)} placeholder="Style, fabric, special instructions" /><//>
    ${takesAdvance ? html`<div class="cols"><${Field} label="Advance received (optional)"><div class="money"><span>₹</span><input type="text" inputmode="decimal" value=${adv} onInput=${(e) => setAdv(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="0" /></div><//><${Field} label="Paid by"><select value=${method} onChange=${(e) => setMethod(e.target.value)}>${METHODS.map((m) => html`<option key=${m} value=${m}>${m.toUpperCase()}</option>`)}</select><//></div>` : null}
    <div class="total-bar"><span>Order total</span><b>${inr(total)}</b></div>
    <div class="actions"><button class="btn primary" onClick=${submit} disabled=${busy}>${busy ? "Saving..." : "Create order"}</button><a class="btn ghost" href=${"#/" + (cid0 ? "customers/" + cid0 : "orders")}>Cancel</a></div><//></div>`;
}
function statusMessage(o, c, shop, bal) {
  const who = c ? c.name.split(" ")[0] : "", shopName = shop.name || "our shop", tail = bal > 0 ? " Balance to pay: " + inr(bal) + "." : "";
  const m = { Ready: "your order " + o.id + " is ready for collection." + tail, Trial: "your trial for order " + o.id + " is ready. Please visit us for the fitting.", Delivered: "thank you for collecting order " + o.id + "." , Received: "we have received your order " + o.id + ". Delivery date: " + fmtDate(o.dueDate) + "." + tail };
  return "Hello " + who + ", " + (m[o.status] || "update on order " + o.id + ": " + o.status + ".") + " - " + shopName;
}
function renderSlip(o, c, shop, payments) {
  const el = document.getElementById("printArea"); if (!el) return;
  const mk = (tag, text) => { const e = document.createElement(tag); if (text != null) e.textContent = text; return e; };          // textContent only: no HTML injection
  const total = MM.orderTotal(o), paid = MM.orderPaid(o, payments);
  el.replaceChildren(mk("h1", shop.name || "Order slip"), mk("p", [shop.address, shop.phone].filter(Boolean).join(" | ")), mk("h2", "Order " + o.id), mk("p", "Customer: " + (c ? c.name + " " + (c.phone || "") : "-")), mk("p", "Delivery: " + fmtDate(o.dueDate) + (o.trialDate ? "   Trial: " + fmtDate(o.trialDate) : "")));
  const t = mk("table"), hr = mk("tr"); ["Item", "Qty", "Rate", "Amount"].forEach((x) => hr.append(mk("th", x))); t.append(hr);
  o.items.forEach((i) => { const r = mk("tr"); [i.garment, i.qty, inr(i.rate), inr(i.qty * i.rate)].forEach((x) => r.append(mk("td", x))); t.append(r); });
  [["Total", total], ["Paid", paid], ["Balance", total - paid]].forEach(([l, v]) => { const r = mk("tr"); r.append(mk("td", l), mk("td", ""), mk("td", ""), mk("td", inr(v))); t.append(r); });
  el.append(t, mk("p", o.notes ? "Notes: " + o.notes : ""), mk("p", shop.footer || ""));
}
function OrderDetail({ db, id, act }) {
  const { f, can } = useCtx(), o = byId(db.orders, id), [pay, setPay] = useState({ amount: "", method: "cash", note: "" }), [edit, setEdit] = useState(false), [ef, setEf] = useState(null), [busy, setBusy] = useState(false);
  if (!o) return html`<${Empty}>This order was not found.<//>`;
  const c = byId(db.customers, o.customerId), total = MM.orderTotal(o), paid = MM.orderPaid(o, db.payments), bal = MM.r2(total - paid), pays = db.payments.filter((p) => p.orderId === id), log = db.log.filter((l) => l.orderId === id);
  const setStatus = async (s) => { if (s === o.status) return; if (s === "Delivered" && bal > 0 && !confirm("There is still " + inr(bal) + " to collect. Mark as delivered anyway?")) return; if (s === "Cancelled" && !confirm("Cancel this order?")) return; const r = await act.save("orders", { id, status: s }); if (r.ok) toast("Status: " + s); };
  const addPay = async () => { const a = num(pay.amount); if (a <= 0) return toast("Enter the amount received.", "bad"); if (a > bal + 0.001 && !confirm("This is more than the balance of " + inr(bal) + ". Record anyway?")) return; setBusy(true); const r = await act.save("payments", { orderId: id, amount: a, method: pay.method, date: MM.today(), note: pay.note }); setBusy(false); if (r.ok) { setPay({ amount: "", method: pay.method, note: "" }); toast("Payment recorded."); } };
  const saveEdit = async () => { const r = await act.save("orders", { id, dueDate: ef.dueDate, trialDate: ef.trialDate, notes: ef.notes }); if (r.ok) { setEdit(false); toast("Order updated."); } };
  const remove = async () => { if (!confirm("Delete order " + id + "?")) return; const r = await act.del("orders", id); if (r.ok) { toast("Order deleted."); go("orders"); } };
  const print = () => { renderSlip(o, c, db.shop, db.payments); window.print(); };
  const wa = c ? MM.waLink(c.phone, statusMessage(o, c, db.shop, bal)) : "";
  return html`<div><${Back} to="orders" /><${Card}>
    <div class="order-h"><div><h2>Order ${o.id}</h2><p class="muted">${c ? html`<a href=${"#/customers/" + c.id}>${c.name}</a>` : "Deleted customer"} · created ${fmtDate(o.createdAt.slice(0, 10))}</p></div><${Chip} s=${o.status} /></div>
    <div class="stepper" role="group" aria-label="Order status">${STATUSES.map((s) => html`<button key=${s} class=${"step" + (s === o.status ? " on" : "")} onClick=${() => setStatus(s)} aria-pressed=${s === o.status}>${s}</button>`)}</div>
    <table class="t"><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>${o.items.map((i, k) => html`<tr key=${k}><td>${i.garment}</td><td class="r">${i.qty}</td><td class="r">${inr(i.rate)}</td><td class="r">${inr(i.qty * i.rate)}</td></tr>`)}
      <tr class="tot"><td colspan="3">Total</td><td class="r">${inr(total)}</td></tr>${f.payments ? html`<tr><td colspan="3">Paid</td><td class="r">${inr(paid)}</td></tr><tr class=${bal > 0 ? "tot due" : "tot"}><td colspan="3">Balance</td><td class="r">${inr(bal)}</td></tr>` : null}</tbody></table>
    ${edit ? html`<div class="cols"><${Field} label="Delivery date"><input type="date" value=${ef.dueDate} onInput=${(e) => setEf({ ...ef, dueDate: e.target.value })} /><//><${Field} label="Trial date"><input type="date" value=${ef.trialDate} onInput=${(e) => setEf({ ...ef, trialDate: e.target.value })} /><//></div><${Txt} label="Notes" value=${ef.notes} onChange=${(v) => setEf({ ...ef, notes: v })} /><div class="actions"><button class="btn primary" onClick=${saveEdit}>Save</button><button class="btn ghost" onClick=${() => setEdit(false)}>Cancel</button></div>`
      : html`<p class="muted">Delivery <b>${fmtDate(o.dueDate)}</b>${o.trialDate ? " · Trial " + fmtDate(o.trialDate) : ""}${o.notes ? " · " + o.notes : ""}</p><div class="actions"><button class="btn" onClick=${() => { setEf({ dueDate: o.dueDate, trialDate: o.trialDate, notes: o.notes }); setEdit(true); }}>Edit dates and notes</button>${f.print ? html`<button class="btn" onClick=${print}><${Icon} n="print" size=${16} /> Print slip</button>` : null}${f.whatsapp && wa ? html`<a class="btn" href=${wa} target="_blank" rel="noopener noreferrer"><${Icon} n="msg" size=${16} /> WhatsApp update</a>` : null}${can("delete") ? html`<button class="btn danger" onClick=${remove} aria-label="Delete order"><${Icon} n="trash" size=${16} /></button>` : null}</div>`}<//>
    ${f.payments ? html`<${Card} title="Payments">${pays.length ? html`<div class="list">${pays.map((p) => html`<div class="row static" key=${p.id}><div class="row-main"><b>${inr(p.amount)}</b><small>${fmtDate(p.date)} · ${p.method.toUpperCase()}${p.note ? " · " + p.note : ""}</small></div>${can("payments") ? html`<button class="btn sm ghost" onClick=${async () => { if (confirm("Remove this payment?")) { const r = await act.del("payments", p.id); if (r.ok) toast("Payment removed."); } }} aria-label="Remove payment"><${Icon} n="trash" size=${14} /></button>` : null}</div>`)}</div>` : html`<p class="muted">No payments yet.</p>`}
      ${o.status !== "Cancelled" && can("payments") ? html`<div class="payform"><div class="money"><span>₹</span><input type="text" inputmode="decimal" placeholder="Amount received" value=${pay.amount} onInput=${(e) => setPay({ ...pay, amount: e.target.value.replace(/[^0-9.]/g, "") })} aria-label="Amount received" /></div><select value=${pay.method} onChange=${(e) => setPay({ ...pay, method: e.target.value })} aria-label="Payment method">${METHODS.map((m) => html`<option key=${m} value=${m}>${m.toUpperCase()}</option>`)}</select><button class="btn primary" onClick=${addPay} disabled=${busy}>Add payment</button></div>` : null}<//>` : null}
    <${Card} title="Status history"><ul class="timeline">${log.map((l, i) => html`<li key=${i}><b>${l.to}</b>${l.from ? html` <small>from ${l.from}</small>` : html` <small>order created</small>`}<span>${fmtDate(String(l.at).slice(0, 10))}</span></li>`)}</ul><//></div>`;
}

/* ---------- in-app help (only when the super admin switches "User manual" on for the shop) ---------- */
function Help() {
  const { sess } = useCtx(), owner = sess.role !== "staff";
  const Sec = ({ t, children }) => html`<${Card} title=${t}>${children}<//>`;
  return html`<div><${Back} to="settings" /><h2 style="margin:4px 0 12px">User manual</h2>
    <${Sec} t="Signing in"><ul><li>Enter your <b>Shop ID</b> and <b>access code</b>. Capitals, dashes and spaces do not matter.</li><li>The first time, choose your own code: at least 8 letters and numbers. Nobody can look it up later.</li><li>Five wrong tries lock sign-in for 10 minutes. You are signed out after 30 minutes without activity.</li></ul><//>
    <${Sec} t="Customers and measurements"><ul><li><b>Customers</b>: add, search by name or phone, edit. Open a customer to see measurements and orders.</li><li><b>Measurements</b>: choose the garment and inches or cm. Every save is a new version; older versions stay in History.</li></ul><//>
    <${Sec} t="Orders and payments"><ul><li><b>New order</b>: pick the customer, add items, delivery and trial dates, and an optional advance.</li><li>Move the status along as work progresses: Received, Cutting, Stitching, Trial, Ready, Delivered.</li><li>Print a slip or send a WhatsApp update from the order, if your shop has these switched on.</li><li>Payments and deleting are for people the owner has allowed.</li></ul><//>
    ${owner ? html`<${Sec} t="Owner: team and codes"><ul><li><b>Settings, Team and access codes, Add person</b>. Tick what the person may also do. Their code is shown once: send it straight away.</li><li><b>New code</b> signs the person out and gives a fresh code. <b>Switch off</b> when someone leaves.</li><li>Change your own code under <b>Settings, My access code</b>.</li></ul><//>` : null}
    <${Sec} t="Your customers"><ul><li>Customers need no account. They get an order slip and, if you send them, WhatsApp updates.</li><li>Only your shop's team sees their details. Never ask a customer for an OTP or password.</li></ul><//>
    <${Sec} t="Missing something?"><p>A tab or button may be switched off for your shop, or not allowed for your role. Contact MeasureMate support.</p><//></div>`;
}

/* ---------- reports (owner) ---------- */
function ShopReports({ db }) {
  const { f, can } = useCtx(), today = MM.today();
  const s = useMemo(() => MM.shopStats(db, today), [db]), months = useMemo(() => MM.monthly(db, 6, today), [db]), methods = useMemo(() => MM.byMethod(db).filter((x) => x.amount > 0), [db]);
  const top = useMemo(() => MM.topCustomers(db, 8), [db]), owing = useMemo(() => MM.outstandingOrders(db), [db]), status = useMemo(() => MM.byStatus(db).filter((x) => x.count > 0), [db]);
  const canExport = f.export && can("export");
  return html`<div><div class="tiles"><div class="tile"><span>Billed (all orders)</span><b>${inr(s.billed)}</b></div>${f.payments ? html`<div class="tile ok"><span>Collected</span><b>${inr(s.collected)}</b></div><div class="tile"><span>Collected, last 30 days</span><b>${inr(s.collected30)}</b></div><div class=${"tile " + (s.outstanding ? "warn" : "")}><span>Still to collect</span><b>${inr(s.outstanding)}</b></div>` : null}<div class="tile"><span>Orders</span><b>${s.orders}</b></div></div>
    ${f.payments ? html`<${Card} title="Money in, last 6 months"><${MonthBars} data=${months} /><//>` : null}
    <div class="grid2">${f.payments ? html`<${Card} title="How customers pay"><${BarList} rows=${methods.map((x) => ({ label: x.method.toUpperCase(), value: x.amount }))} fmt=${inr} empty="No payments yet." /><//>` : null}<${Card} title="Orders by status"><${BarList} rows=${status.map((x) => ({ label: x.status, value: x.count }))} empty="No orders yet." /><//></div>
    <${Card} title="Best customers" action=${canExport ? html`<button class="btn sm" onClick=${() => downloadCsv("measuremate-customers-summary.csv", [["ID", "Name", "Phone", "Orders", "Billed", "Paid", "Balance", "Last order"], ...MM.customerSummary(db).map((c) => [c.id, c.name, c.phone, c.orders, c.billed, c.paid, c.balance, c.lastOrder])])}><${Icon} n="download" size=${14} /> CSV</button>` : null}>${top.length ? html`<div class="list">${top.map((c) => html`<a class="row" key=${c.id} href=${"#/customers/" + c.id}><span class="av">${c.name.slice(0, 1).toUpperCase()}</span><div class="row-main"><b>${c.name}</b><small>${c.orders} order${c.orders === 1 ? "" : "s"}</small></div><div class="row-side"><b>${inr(c.billed)}</b>${f.payments && c.billed - c.paid > 0 ? html`<small class="late">owes ${inr(c.billed - c.paid)}</small>` : null}</div></a>`)}</div>` : html`<p class="muted">No orders yet.</p>`}<//>
    ${f.payments ? html`<${Card} title="Balances to collect" action=${canExport ? html`<button class="btn sm" onClick=${() => downloadCsv("measuremate-balances.csv", [["Order", "Customer", "Status", "Due date", "Balance"], ...owing.map((x) => [x.id, x.customer, x.status, x.dueDate, x.balance])])}><${Icon} n="download" size=${14} /> CSV</button>` : null}>${owing.length ? html`<div class="list">${owing.slice(0, 15).map((x) => html`<a class="row" key=${x.id} href=${"#/orders/" + x.id}><div class="row-main"><b>${x.customer}</b><small>${x.id} · due ${fmtDate(x.dueDate)}</small></div><div class="row-side"><${Chip} s=${x.status} /><b>${inr(x.balance)}</b></div></a>`)}</div>` : html`<p class="muted">Everything is collected. Well done!</p>`}<//>` : null}</div>`;
}

/* ---------- settings ---------- */
function Settings({ db, act, onLogout, theme, flip, adopt }) {
  const { f, can, sess } = useCtx(), [s, setS] = useState(db.shop), [busy, setBusy] = useState(false), staff = sess.role === "staff", canExport = f.export && can("export");
  const exportCsv = (what) => {
    const rows = what === "customers" ? [["ID", "Name", "Phone", "Email", "Address", "Notes"], ...db.customers.map((c) => [c.id, c.name, c.phone, c.email, c.address, c.notes])]
      : [["Order", "Customer", "Status", "Due date", "Items", "Total", "Paid", "Balance"], ...db.orders.map((o) => [o.id, (byId(db.customers, o.customerId) || {}).name || "", o.status, o.dueDate, o.items.map((i) => i.qty + " " + i.garment).join("; "), MM.orderTotal(o), MM.orderPaid(o, db.payments), MM.orderBalance(o, db.payments)])];
    downloadCsv("measuremate-" + what + ".csv", rows);
  };
  const save = async () => { setBusy(true); const r = await act.saveShop(s); setBusy(false); if (r.ok) toast("Shop details saved."); };
  const codeDone = (r) => { adopt({ ...sess, token: r.token, exp: r.exp }); toast("Your new access code is saved. Other devices will need it."); };
  return html`<div>${staff ? null : html`<${Card} title="Shop details" ><p class="muted">Shown on printed order slips.</p>
    <div class="cols"><${Txt} label="Shop name" value=${s.name} onChange=${(v) => setS({ ...s, name: v })} maxlength="80" /><${Txt} label="Phone" value=${s.phone} onChange=${(v) => setS({ ...s, phone: v })} maxlength="20" /></div>
    <${Txt} label="Address" value=${s.address} onChange=${(v) => setS({ ...s, address: v })} maxlength="200" /><${Txt} label="Slip footer" value=${s.footer} onChange=${(v) => setS({ ...s, footer: v })} maxlength="200" placeholder="Thank you for your order" />
    <button class="btn primary" onClick=${save} disabled=${busy}>Save shop details</button><//>`}
    ${(sess.role === "owner" || sess.role === "support") && f.staff ? html`<${TeamPanel} shopId=${sess.shopId} shopName=${sess.shopName} phone=${db.shop.phone} admin=${false} />` : null}
    <${Card} title="Your data"><p class="muted">${DEMO ? "Demo mode: sample data is saved only in this browser." : "Your records are kept safely by MeasureMate in a Google Sheet made for your shop. Ask MeasureMate support if you need a full copy."}</p>
      <div class="actions">${canExport ? html`<button class="btn" onClick=${() => exportCsv("customers")}><${Icon} n="download" size=${16} /> Export customers</button>${f.orders ? html`<button class="btn" onClick=${() => exportCsv("orders")}><${Icon} n="download" size=${16} /> Export orders</button>` : null}` : null}${DEMO && sess.role !== "staff" ? html`<button class="btn danger" onClick=${() => { if (confirm("Reset the demo data?")) { Demo.reset(); Session.clear(); location.reload(); } }}>Reset demo data</button>` : null}</div><//>
    ${sess.role === "owner" || sess.role === "staff" ? html`<${Card} title="My access code"><p class="muted">Signed in as <b>${sess.name}</b> (${sess.role === "owner" ? "owner" : "staff"}) at <b>${sess.shopName}</b>, Shop ID <b>${sess.shopId}</b>. Change your code any time, and always if you think someone else has seen it.</p><${ChangeCodeForm} onDone=${codeDone} /><//>` : null}
    ${f.manual ? html`<${Card} title="Help"><div class="actions"><a class="btn" href="#/help"><${Icon} n="info" size=${16} /> Open the user manual</a></div><//>` : null}
    <${Card} title="This device"><div class="actions"><button class="btn" onClick=${flip}><${Icon} n=${theme === "dark" ? "sun" : "moon"} size=${16} /> ${theme === "dark" ? "Light" : "Dark"} theme</button><button class="btn" onClick=${onLogout}><${Icon} n="out" size=${16} /> Sign out</button></div><//></div>`;
}

/* ---------- shell ---------- */
function ShopApp({ sess, adopt, onLogout, theme, flip, onExitSupport }) {
  const [db, setDb] = useState(null), [busy, setBusy] = useState(false), [loadErr, setLoadErr] = useState(""), [meta, setMeta] = useState({ features: sess.features, perms: sess.perms, shopName: sess.shopName });
  const route = useRoute(), support = sess.role === "support";
  const lost = (code) => { toast(errMsg(code), "warn"); onLogout(); };
  const load = async () => {
    setBusy(true); setLoadErr(""); const r = await Api.call("all"); setBusy(false);
    if (!r.ok) { if (AUTH_LOST.includes(r.error)) return lost(r.error); return setLoadErr(errMsg(r.error)); }
    setMeta({ features: r.session.features, perms: r.session.perms, shopName: r.session.shopName });
    setDb({ customers: r.customers, measurements: r.measurements, orders: r.orders, payments: r.payments, shop: r.shop, log: r.log || [] });
  };
  useEffect(() => { load(); }, []);
  const f = useMemo(() => MM.effectiveFeatures(meta.features), [meta]);
  const ctx = useMemo(() => ({ f, can: (k) => MM.can({ role: support ? "owner" : sess.role, perms: meta.perms }, k), sess: { ...sess, shopName: meta.shopName } }), [f, meta, sess]);
  const act = useMemo(() => ({
    async save(entity, record) {
      const r = await Api.call("save", { entity, record }); if (!r.ok) { if (AUTH_LOST.includes(r.error)) { lost(r.error); return r; } toast(errMsg(r.error), "bad"); return r; }
      setDb((d) => { const key = entity, list = d[key], i = list.findIndex((x) => x.id === r.record.id), old = i >= 0 ? list[i] : null; const next = { ...d, [key]: i >= 0 ? list.map((x, j) => (j === i ? r.record : x)) : [...list, r.record] };
        if (entity === "orders" && (!old || old.status !== r.record.status)) next.log = [...d.log, { orderId: r.record.id, from: old ? old.status : "", to: r.record.status, at: new Date().toISOString() }]; return next; });
      return r;
    },
    async del(entity, id) { const r = await Api.call("delete", { entity, id }); if (!r.ok) { if (AUTH_LOST.includes(r.error)) { lost(r.error); return r; } toast(errMsg(r.error), "bad"); return r; } setDb((d) => ({ ...d, [entity]: d[entity].filter((x) => x.id !== id) })); return r; },
    async saveShop(shop) { const r = await Api.call("saveShop", { shop }); if (!r.ok) { toast(errMsg(r.error), "bad"); return r; } setDb((d) => ({ ...d, shop: r.shop })); return r; },
  }), []);
  const [page, a, b] = route, blocked = html`<${Empty} icon="lock">This feature is not switched on for your shop. Please contact MeasureMate support.<//>`;
  const TABS = [["dashboard", "Home", "home"], ["customers", "Customers", "users"], ...(f.orders ? [["orders", "Orders", "bag"]] : []), ...(f.reports && sess.role !== "staff" ? [["reports", "Reports", "chart"]] : []), ["settings", "Settings", "gear"]];
  let body;
  if (!db) body = loadErr ? html`<${Card}><div class="note bad"><${Icon} n="alert" size=${18} /><div>${loadErr}</div></div><button class="btn primary" onClick=${load}>Try again</button><//>` : html`<div class="loading"><div class="spin"></div><p>Loading your records...</p></div>`;
  else if (page === "customers") body = a === "new" ? html`<${CustomerForm} db=${db} act=${act} />` : a && b === "edit" ? html`<${CustomerForm} db=${db} id=${a} act=${act} />` : a ? html`<${CustomerDetail} db=${db} id=${a} act=${act} />` : html`<${Customers} db=${db} />`;
  else if (page === "measure") body = !f.measurements ? blocked : html`<${MeasureForm} key=${a + (b || "")} db=${db} cid=${a} garmentParam=${b} act=${act} />`;
  else if (page === "order" && a === "new") body = !f.orders ? blocked : html`<${OrderForm} key=${b || "x"} db=${db} cid0=${b} act=${act} />`;
  else if (page === "orders") body = !f.orders ? blocked : a ? html`<${OrderDetail} key=${a} db=${db} id=${a} act=${act} />` : html`<${Orders} db=${db} />`;
  else if (page === "reports") body = !f.reports || sess.role === "staff" ? blocked : html`<${ShopReports} db=${db} />`;
  else if (page === "help") body = !f.manual ? blocked : html`<${Help} />`;
  else if (page === "settings") body = html`<${Settings} db=${db} act=${act} onLogout=${onLogout} theme=${theme} flip=${flip} adopt=${adopt} />`;
  else body = html`<${Dashboard} db=${db} />`;
  const cur = page === "measure" || page === "order" ? (page === "order" ? "orders" : "customers") : page;
  return html`<${Ctx.Provider} value=${ctx}><div class="app"><a class="sr" href="#main">Skip to content</a>
    ${support ? html`<div class="supportbar"><${Icon} n="shield" size=${16} /><span>Support mode: you are working inside <b>${meta.shopName}</b> (${sess.shopId}) with every feature on. Your actions are recorded.</span><button class="btn sm" onClick=${onExitSupport}>Back to platform admin</button></div>` : null}
    <header class="top"><div class="wrap"><a class="brand" href="#/dashboard" aria-label="MeasureMate home"><${Logo} /></a>
      <nav class="tabs" aria-label="Main">${TABS.map(([k, label, ic]) => html`<a key=${k} class=${"tab" + (cur === k ? " on" : "")} href=${"#/" + k} aria-current=${cur === k ? "page" : null}><${Icon} n=${ic} size=${18} /><span>${label}</span></a>`)}</nav>
      <div class="hright">${DEMO ? html`<span class="pill warn">Demo</span>` : null}<span class="shopname" title=${sess.name}>${meta.shopName}</span><button class="iconbtn" onClick=${load} aria-label="Refresh data" title="Refresh" disabled=${busy}><${Icon} n="refresh" size=${18} /></button><button class="iconbtn" onClick=${flip} aria-label="Switch colour theme"><${Icon} n=${theme === "dark" ? "sun" : "moon"} size=${18} /></button></div></div></header>
    ${DEMO ? html`<div class="demobar">Demo mode: sample data stays in this browser. To save to Google Sheets, connect the backend (backend/SETUP.md).</div>` : null}
    <main id="main" class="wrap main">${body}</main>
    <footer class="wrap foot"><img src="assets/vyaparai-logo.png" alt="VyaparAI" width="345" height="200" /><span>MeasureMate by VyaparAI. Keep your customers' details private.</span></footer>
    <nav class="tabbar" style=${"grid-template-columns:repeat(" + TABS.length + ",1fr)"} aria-label="Main">${TABS.map(([k, label, ic]) => html`<a key=${k} class=${"tb" + (cur === k ? " on" : "")} href=${"#/" + k}><${Icon} n=${ic} size=${22} /><span>${label}</span></a>`)}</nav><${ToastHost} /></div><//>`;
}

function App() {
  const [sess, setSess] = useState(() => { const s = Session.get(); if (s) Api.token = s.token; return s; }), [theme, flip] = useTheme();
  const adopt = (s, keep) => { Api.token = s ? s.token : ""; if (s) Session.set(s, keep === undefined ? !!localStorage.getItem(SESSION_KEY) : keep); setSess(s); };
  const logout = () => { Session.clear(); Api.token = ""; setSess(null); location.hash = "#/"; };
  useEffect(() => { if (!sess) return; let t; const reset = () => { clearTimeout(t); t = setTimeout(() => { toast("Signed out after 30 minutes of inactivity.", "warn"); logout(); }, 30 * 60 * 1000); }, evs = ["mousemove", "keydown", "touchstart", "click"]; evs.forEach((e) => window.addEventListener(e, reset, { passive: true })); reset(); return () => { clearTimeout(t); evs.forEach((e) => window.removeEventListener(e, reset)); }; }, [!!sess]);
  const startSupport = async (shopId) => {
    const r = await Api.call("adminSupport", { shopId }); if (!r.ok) return toast(errMsg(r.error), "bad");
    Session.stash(sess); const { ok, ...s } = r; adopt(s, false); location.hash = "#/dashboard";
  };
  const exitSupport = () => { const back = Session.stashed(); Session.stash(null); if (!back) return logout(); const sid = sess.shopId; adopt(back, false); location.hash = "#/shops/" + sid; };
  if (!sess) return html`<div><${Login} onLogin=${(s, keep) => { adopt(s, keep); location.hash = s.role === "super" ? "#/overview" : "#/dashboard"; }} /><${ToastHost} /></div>`;
  if (sess.mustChange) return html`<div><${ForcedChange} sess=${sess} onLogout=${logout} onDone=${(r) => adopt({ ...sess, token: r.token, exp: r.exp, mustChange: false })} /><${ToastHost} /></div>`;
  if (sess.role === "super") return html`<${AdminApp} sess=${sess} onLogout=${logout} theme=${theme} flip=${flip} onSupport=${startSupport} />`;
  return html`<${ShopApp} key=${sess.role + sess.shopId} sess=${sess} adopt=${adopt} onLogout=${logout} theme=${theme} flip=${flip} onExitSupport=${exitSupport} />`;
}
