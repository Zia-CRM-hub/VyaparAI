/* MeasureMate: customers, versioned measurements, orders and payments for tailors and boutiques.
 * React 18 + htm, no build step. Data lives in a Google Sheet through backend/Code.gs, or in this browser in demo mode. */
const { useState, useEffect, useMemo, useRef } = React;
const cssObj = (s) => Object.fromEntries(s.split(";").filter((x) => x.includes(":")).map((x) => { const i = x.indexOf(":"); return [x.slice(0, i).trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase()), x.slice(i + 1).trim()]; }));
const h = (type, props, ...kids) => React.createElement(type, props && typeof props.style === "string" ? { ...props, style: cssObj(props.style) } : props, ...kids);
const html = htm.bind(h);
const { inr, num, STATUSES, GARMENTS, METHODS } = MM;
const CFG = window.MM_CONFIG || {};
const DEMO = !CFG.API_URL;                      // no Google script yet: run on sample data stored in this browser only
const SESSION_KEY = "mm-session-v1";

/* ---------- icons, toast ---------- */
const ICON = {
  home: "M3 11l9-8 9 8 M5 10v10h14V10 M10 20v-6h4v6", users: "M16 11a4 4 0 10-8 0 4 4 0 008 0z M4 21a8 8 0 0116 0", ruler: "M3 17L17 3l4 4L7 21z M7 13l2 2 M10 10l2 2 M13 7l2 2",
  bag: "M6 7h12l1 14H5z M9 7a3 3 0 016 0", gear: "M12 15a3 3 0 100-6 3 3 0 000 6z M19 12a7 7 0 00-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 00-2-1.2L14.2 3h-4l-.4 2.7a7 7 0 00-2 1.2l-2.3-1-2 3.4 2 1.5A7 7 0 005 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.3-1a7 7 0 002 1.2l.4 2.7h4l.4-2.7a7 7 0 002-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z",
  plus: "M12 5v14 M5 12h14", check: "M5 12l5 5 9-10", arrow: "M5 12h14 M13 6l6 6-6 6", back: "M19 12H5 M11 6l-6 6 6 6", search: "M11 18a7 7 0 100-14 7 7 0 000 14z M21 21l-5-5",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z", trash: "M4 7h16 M10 11v6 M14 11v6 M6 7l1 13h10l1-13 M9 7V4h6v3",
  print: "M7 9V3h10v6 M7 17H5a2 2 0 01-2-2v-4a2 2 0 012-2h14a2 2 0 012 2v4a2 2 0 01-2 2h-2 M7 14h10v7H7z", sun: "M12 8a4 4 0 100 8 4 4 0 000-8z M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4",
  moon: "M20 14.5A8.5 8.5 0 119.5 4a7 7 0 0010.5 10.5z", refresh: "M20 11a8 8 0 10-2.3 5.7 M20 4v7h-7", alert: "M12 9v4 M12 17h.01 M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  info: "M12 21a9 9 0 100-18 9 9 0 000 18z M12 8h.01 M11 12h1v5h1", lock: "M5 11h14v10H5z M8 11V7a4 4 0 018 0v4", out: "M9 21H5V3h4 M16 17l5-5-5-5 M21 12H9", download: "M12 4v12 M7 11l5 5 5-5 M5 20h14", msg: "M4 5h16v11H9l-5 4z",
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
const ERR = { invalid_token: "Please sign in again.", wrong_passcode: "That passcode is not right.", locked: "Too many wrong tries. Please wait 10 minutes.", not_configured: "The shop passcode is not set up yet. See backend/SETUP.md.", network: "No connection. Please check your internet and try again.", server_error: "Something went wrong. Please try again.", not_found: "That record no longer exists.", has_orders: "This customer has orders, so it cannot be deleted.", immutable: "Measurements cannot be changed. Save a new version instead.", bad_entity: "Unknown record type.", bad_request: "Unknown request." };
const FIELD = { name: "name", phone: "phone number", email: "email", customerId: "customer", garment: "garment", unit: "unit", values: "measurements (numbers only)", items: "items (garment, quantity, rate)", dueDate: "due date", trialDate: "trial date", status: "status", orderId: "order", amount: "amount", method: "payment method", date: "date", note: "note", notes: "notes", address: "address", shop_name: "shop name" };
const errMsg = (code) => ERR[code] || (/^invalid_/.test(code || "") ? "Please check the " + (FIELD[code.slice(8)] || code.slice(8)) + "." : ERR.server_error);

/* ---------- demo store (sample data kept in this browser) ---------- */
const Demo = {
  KEY: "mm-demo-v1",
  seed() {
    const t = MM.today(), add = (n) => { const d = new Date(t + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }, now = new Date().toISOString();
    const c = (id, name, phone, notes) => ({ id, name, phone, email: "", address: "", notes, createdAt: now, updatedAt: now, deleted: "" });
    const m = (id, cid, garment, version, unit, values, note) => ({ id, customerId: cid, garment, version, unit, values, note, createdAt: now, updatedAt: now, deleted: "" });
    const o = (id, cid, items, status, due, notes) => ({ id, customerId: cid, items, total: MM.orderTotal({ items }), status, dueDate: due, trialDate: "", notes, createdAt: now, updatedAt: now, deleted: "" });
    return {
      seq: { C: 3, M: 4, O: 3, P: 2 },
      customers: [c("C0001", "Priya Nair", "+919876543210", "Prefers silk. Likes extra seam allowance."), c("C0002", "Rahul Mehta", "+919812345678", ""), c("C0003", "Anita Rao", "", "Regular customer")],
      measurements: [
        m("M0001", "C0001", "Blouse", 1, "in", { Bust: 34, Waist: 28, Shoulder: 14, "Sleeve length": 12, "Blouse length": 15 }, "First fitting"),
        m("M0002", "C0001", "Blouse", 2, "in", { Bust: 34.5, Waist: 28.5, Shoulder: 14, "Sleeve length": 12, "Blouse length": 15 }, "Slightly looser waist"),
        m("M0003", "C0002", "Shirt", 1, "in", { Neck: 15.5, Chest: 40, Waist: 34, Shoulder: 17.5, "Sleeve length": 25, "Shirt length": 29 }, ""),
        m("M0004", "C0002", "Trouser", 1, "in", { Waist: 34, Hip: 40, Thigh: 24, Bottom: 16, Inseam: 31, Length: 41 }, ""),
      ],
      orders: [
        o("O0001", "C0001", [{ garment: "Blouse", qty: 2, rate: 650, measurementId: "M0002" }], "Stitching", add(-1), "Boat neck, hook back"),
        o("O0002", "C0002", [{ garment: "Shirt", qty: 3, rate: 800, measurementId: "M0003" }, { garment: "Trouser", qty: 1, rate: 1100, measurementId: "M0004" }], "Trial", add(2), ""),
        o("O0003", "C0003", [{ garment: "Salwar / Churidar", qty: 2, rate: 700, measurementId: "" }], "Ready", add(5), ""),
      ],
      payments: [{ id: "P0001", orderId: "O0001", amount: 500, method: "cash", date: t, note: "Advance", createdAt: now, updatedAt: now, deleted: "" }, { id: "P0002", orderId: "O0002", amount: 1500, method: "upi", date: t, note: "Advance", createdAt: now, updatedAt: now, deleted: "" }],
      log: [{ orderId: "O0001", from: "", to: "Received", at: now }, { orderId: "O0001", from: "Received", to: "Stitching", at: now }, { orderId: "O0002", from: "", to: "Received", at: now }, { orderId: "O0002", from: "Received", to: "Trial", at: now }, { orderId: "O0003", from: "", to: "Ready", at: now }],
      shop: { name: "Demo Tailors", phone: "", address: "", footer: "Thank you for your order" },
    };
  },
  load() { try { const d = JSON.parse(localStorage.getItem(this.KEY)); if (d && d.customers) return d; } catch {} const d = this.seed(); this.store(d); return d; },
  store(d) { try { localStorage.setItem(this.KEY, JSON.stringify(d)); } catch {} },
  reset() { try { localStorage.removeItem(this.KEY); } catch {} },
  call(action, b) {
    const d = this.load(), live = (l) => l.filter((x) => x.deleted !== "Y");
    if (action === "login") return b.passcode === "demo" ? { ok: true, token: "demo", exp: Math.floor(Date.now() / 1000) + 43200 } : { ok: false, error: "wrong_passcode" };
    if (action === "all") return { ok: true, customers: live(d.customers), measurements: live(d.measurements), orders: live(d.orders), payments: live(d.payments), shop: d.shop, log: d.log };
    if (action === "saveShop") { d.shop = { name: String(b.shop.name || "").slice(0, 80), phone: String(b.shop.phone || "").slice(0, 20), address: String(b.shop.address || "").slice(0, 200), footer: String(b.shop.footer || "").slice(0, 200) }; this.store(d); return { ok: true, shop: d.shop }; }
    const list = d[b.entity]; if (!list) return { ok: false, error: "bad_entity" };
    if (action === "delete") {
      const r = list.find((x) => x.id === b.id); if (!r) return { ok: false, error: "not_found" };
      if (b.entity === "customers" && live(d.orders).some((x) => x.customerId === b.id)) return { ok: false, error: "has_orders" };
      r.deleted = "Y"; this.store(d); return { ok: true };
    }
    if (action === "save") {
      const rec = b.record || {}, now = new Date().toISOString(), pre = { customers: "C", measurements: "M", orders: "O", payments: "P" }[b.entity]; let obj;
      if (b.entity === "customers" && (!String(rec.name || "").trim())) return { ok: false, error: "invalid_name" };
      if (rec.id) {
        if (b.entity === "measurements") return { ok: false, error: "immutable" };
        obj = list.find((x) => x.id === rec.id); if (!obj) return { ok: false, error: "not_found" };
        if (b.entity === "orders" && rec.status && rec.status !== obj.status) d.log.push({ orderId: obj.id, from: obj.status, to: rec.status, at: now });
        Object.assign(obj, rec, { updatedAt: now });
      } else {
        d.seq[pre] += 1; obj = { ...rec, id: pre + String(d.seq[pre]).padStart(4, "0"), createdAt: now, updatedAt: now, deleted: "" };
        if (b.entity === "customers") { obj.email = obj.email || ""; obj.address = obj.address || ""; obj.notes = obj.notes || ""; obj.phone = obj.phone ? "+91" + MM.phone10(obj.phone) : ""; }
        if (b.entity === "measurements") obj.version = 1 + Math.max(0, ...list.filter((x) => x.customerId === obj.customerId && x.garment === obj.garment).map((x) => x.version));
        if (b.entity === "orders") { obj.status = obj.status || "Received"; obj.trialDate = obj.trialDate || ""; d.log.push({ orderId: obj.id, from: "", to: obj.status, at: now }); }
        list.push(obj);
      }
      if (b.entity === "orders") obj.total = MM.orderTotal(obj);
      this.store(d); return { ok: true, record: obj };
    }
    return { ok: false, error: "bad_request" };
  },
};

/* ---------- API ---------- */
const Api = {
  token: "",
  async call(action, body = {}) {
    if (DEMO) { await new Promise((r) => setTimeout(r, 120)); return Demo.call(action, body); }
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 25000);
    try {
      const r = await fetch(CFG.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action, token: this.token, ...body }), signal: ctl.signal, redirect: "follow", credentials: "omit", referrerPolicy: "no-referrer" });
      return await r.json();
    } catch { return { ok: false, error: "network" }; } finally { clearTimeout(timer); }
  },
};
const Session = {
  get() { try { const s = JSON.parse(sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY)); if (s && s.token && s.exp > Date.now() / 1000) return s; } catch {} return null; },
  set(s, keep) { try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(s)); if (keep) localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch {} },
  clear() { try { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); } catch {} },
};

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
  const [pass, setPass] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [keep, setKeep] = useState(false);
  const run = async () => { setBusy(true); setErr(""); const r = await Api.call("login", { passcode: pass }); setBusy(false); if (!r.ok) return setErr(errMsg(r.error)); onLogin({ token: r.token, exp: r.exp }, keep); };
  return html`<div class="login"><div class="logincard"><${Logo} big=${true} /><h1>Welcome to MeasureMate</h1><p class="sub">Customers, measurements and orders for your tailoring shop.</p>
    ${DEMO ? html`<div class="note warn"><${Icon} n="info" size=${18} /><div><b>Demo mode.</b> Sample data saved in this browser only. Passcode: <b>demo</b>.</div></div>` : null}
    <${Field} label="Shop passcode"><input type="password" autoFocus autocomplete="current-password" value=${pass} onInput=${(e) => setPass(e.target.value)} onKeyDown=${(e) => e.key === "Enter" && pass && run()} /><//>
    <label class="chk"><input type="checkbox" checked=${keep} onChange=${(e) => setKeep(e.target.checked)} /><span>Keep me signed in on this device</span></label>
    ${err ? html`<div class="note bad"><${Icon} n="alert" size=${18} /><div>${err}</div></div>` : null}
    <button class="btn primary lg" style="width:100%" onClick=${run} disabled=${busy || !pass}>${busy ? "Signing in..." : "Sign in"}</button>
    <p class="powered"><img src="assets/vyaparai-logo.png" alt="VyaparAI" width="345" height="200" /> Powered by VyaparAI</p></div></div>`;
}
const Logo = ({ big }) => html`<span class=${"logo" + (big ? " big" : "")}><svg viewBox="0 0 40 40" width=${big ? 52 : 34} height=${big ? 52 : 34} aria-hidden="true"><rect width="40" height="40" rx="11" fill="#0d9488" /><path d="M9 27L27 9l4 4L13 31z" fill="none" stroke="#fff" stroke-width="2.4" stroke-linejoin="round" /><path d="M14 22l2.5 2.5M18 18l2.5 2.5M22 14l2.5 2.5" stroke="#fff" stroke-width="2.4" stroke-linecap="round" /></svg>${big ? null : html`<b>MeasureMate</b>`}</span>`;

/* ---------- dashboard ---------- */
function OrderRow({ o, db }) {
  const c = byId(db.customers, o.customerId), bal = MM.orderBalance(o, db.payments), od = MM.isOverdue(o, MM.today());
  return html`<a class="row" href=${"#/orders/" + o.id}><div class="row-main"><b>${c ? c.name : "Deleted customer"}</b><small>${o.id} · ${o.items.map((i) => i.qty + " " + i.garment).join(", ")}</small></div><div class="row-side"><${Chip} s=${o.status} /><small class=${od ? "late" : ""}>${od ? "Overdue · " : "Due "}${fmtDate(o.dueDate)}</small>${bal > 0 && o.status !== "Cancelled" ? html`<small>Balance ${inr(bal)}</small>` : null}</div></a>`;
}
function Dashboard({ db }) {
  const d = useMemo(() => MM.dashboard(db, MM.today()), [db]);
  const Tile = ({ label, value, tone, to }) => html`<a class=${"tile " + (tone || "")} href=${"#/" + (to || "orders")}><span>${label}</span><b>${value}</b></a>`;
  const List = ({ title, list, empty }) => html`<${Card} title=${title}>${list.length ? html`<div class="list">${list.slice(0, 6).map((o) => html`<${OrderRow} key=${o.id} o=${o} db=${db} />`)}</div>` : html`<p class="muted">${empty}</p>`}<//>`;
  return html`<div><div class="tiles"><${Tile} label="Active orders" value=${d.active} /><${Tile} label="Overdue" value=${d.overdue.length} tone=${d.overdue.length ? "bad" : ""} /><${Tile} label="Due in 3 days" value=${d.dueSoon.length} tone=${d.dueSoon.length ? "warn" : ""} /><${Tile} label="Ready to collect" value=${d.ready.length} tone="ok" /><${Tile} label="Balance to collect" value=${inr(d.balanceDue)} /><${Tile} label="Customers" value=${d.customers} to="customers" /></div>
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
  const remove = async () => { if (!confirm("Delete " + c.name + "? Their measurements stay in your sheet but disappear from the app.")) return; const r = await act.del("customers", id); if (r.ok) { toast("Customer deleted."); go("customers"); } };
  return html`<div><${Back} to="customers" /><${Card}>
    <div class="cust-h"><span class="av big">${c.name.slice(0, 1).toUpperCase()}</span><div><h2>${c.name}</h2><p class="muted">${maskPhone(c.phone)}${c.email ? " · " + c.email : ""}${c.address ? " · " + c.address : ""}</p></div></div>
    ${c.notes ? html`<p class="notes">${c.notes}</p>` : null}
    <div class="actions"><a class="btn primary" href=${"#/order/new/" + id}><${Icon} n="plus" size=${16} /> New order</a><a class="btn" href=${"#/customers/" + id + "/edit"}>Edit</a>${MM.waLink(c.phone, "Hello " + c.name + ",") ? html`<a class="btn" href=${MM.waLink(c.phone, "Hello " + c.name + ",")} target="_blank" rel="noopener noreferrer"><${Icon} n="msg" size=${16} /> WhatsApp</a>` : null}<button class="btn danger" onClick=${remove}><${Icon} n="trash" size=${16} /></button></div><//>
    <${Card} title="Measurements" action=${html`<a class="btn sm primary" href=${"#/measure/" + id}><${Icon} n="plus" size=${14} /> Add</a>`}>${ms.length ? html`<div class="mgrid">${ms.map((m) => html`<${MeasureCard} key=${m.id} m=${m} db=${db} cid=${id} />`)}</div>` : html`<p class="muted">No measurements yet.</p>`}<//>
    <${Card} title="Orders">${orders.length ? html`<div class="list">${orders.map((o) => html`<${OrderRow} key=${o.id} o=${o} db=${db} />`)}</div>` : html`<p class="muted">No orders yet.</p>`}<//></div>`;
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
  const [cid, setCid] = useState(cid0 || ""), [items, setItems] = useState([{ garment: "Shirt", qty: 1, rate: "" }]), [due, setDue] = useState(() => { const d = new Date(MM.today() + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 7); return d.toISOString().slice(0, 10); });
  const [trial, setTrial] = useState(""), [notes, setNotes] = useState(""), [adv, setAdv] = useState(""), [method, setMethod] = useState("cash"), [busy, setBusy] = useState(false);
  const total = MM.orderTotal({ items });
  const setItem = (i, k, v) => setItems((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const latest = (g) => (cid ? MM.history(db.measurements, cid, g)[0] : null);
  const submit = async () => {
    if (!cid) return toast("Please choose a customer.", "bad");
    if (!items.every((i) => num(i.qty) >= 1 && num(i.rate) >= 0 && String(i.rate) !== "")) return toast("Please enter quantity and rate for every item.", "bad");
    if (num(adv) > total) return toast("Advance cannot be more than the order total.", "bad");
    setBusy(true);
    const r = await act.save("orders", { customerId: cid, dueDate: due, trialDate: trial, notes, status: "Received", items: items.map((i) => ({ garment: i.garment, qty: num(i.qty), rate: num(i.rate), measurementId: (latest(i.garment) || {}).id || "" })) });
    if (r.ok && num(adv) > 0) await act.save("payments", { orderId: r.record.id, amount: num(adv), method, date: MM.today(), note: "Advance" });
    setBusy(false); if (r.ok) { toast("Order " + r.record.id + " created."); go("orders/" + r.record.id); }
  };
  return html`<div><${Back} to=${cid0 ? "customers/" + cid0 : "orders"} /><${Card} title="New order">
    <${Field} label="Customer"><select value=${cid} onChange=${(e) => setCid(e.target.value)}><option value="">Choose a customer</option>${db.customers.slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => html`<option key=${c.id} value=${c.id}>${c.name}${c.phone ? " (" + maskPhone(c.phone) + ")" : ""}</option>`)}</select><//>
    ${!db.customers.length ? html`<div class="note info"><${Icon} n="info" size=${18} /><div>Add a customer first. <a href="#/customers/new">Add customer</a></div></div>` : null}
    <h3>Items</h3>${items.map((it, i) => { const m = latest(it.garment); return html`<div class="item" key=${i}><div class="item-row"><select value=${it.garment} onChange=${(e) => setItem(i, "garment", e.target.value)} aria-label="Garment">${Object.keys(GARMENTS).map((g) => html`<option key=${g} value=${g}>${g}</option>`)}</select>
      <input type="text" inputmode="numeric" value=${it.qty} onInput=${(e) => setItem(i, "qty", e.target.value.replace(/\D/g, ""))} aria-label="Quantity" placeholder="Qty" />
      <div class="money"><span>₹</span><input type="text" inputmode="decimal" value=${it.rate} onInput=${(e) => setItem(i, "rate", e.target.value.replace(/[^0-9.]/g, ""))} placeholder="Rate each" aria-label="Rate" /></div>
      ${items.length > 1 ? html`<button class="btn sm ghost" onClick=${() => setItems((l) => l.filter((_, j) => j !== i))} aria-label="Remove item"><${Icon} n="trash" size=${14} /></button>` : null}</div>
      ${cid ? html`<small class=${m ? "ok-text" : "late"}>${m ? "Using " + it.garment + " measurements v" + m.version + " (" + fmtDate(m.createdAt.slice(0, 10)) + ")" : "No " + it.garment + " measurements saved yet"}${m ? "" : " "}${m ? null : html`<a href=${"#/measure/" + cid + "/" + encodeURIComponent(it.garment)}>Add now</a>`}</small>` : null}</div>`; })}
    <button class="btn sm" onClick=${() => setItems((l) => [...l, { garment: "Shirt", qty: 1, rate: "" }])}><${Icon} n="plus" size=${14} /> Add item</button>
    <div class="cols" style="margin-top:14px"><${Field} label="Delivery date"><input type="date" value=${due} onInput=${(e) => setDue(e.target.value)} /><//><${Field} label="Trial date (optional)"><input type="date" value=${trial} onInput=${(e) => setTrial(e.target.value)} /><//></div>
    <${Field} label="Notes"><input type="text" maxlength="500" value=${notes} onInput=${(e) => setNotes(e.target.value)} placeholder="Style, fabric, special instructions" /><//>
    <div class="cols"><${Field} label="Advance received (optional)"><div class="money"><span>₹</span><input type="text" inputmode="decimal" value=${adv} onInput=${(e) => setAdv(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="0" /></div><//><${Field} label="Paid by"><select value=${method} onChange=${(e) => setMethod(e.target.value)}>${METHODS.map((m) => html`<option key=${m} value=${m}>${m.toUpperCase()}</option>`)}</select><//></div>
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
  const o = byId(db.orders, id), [pay, setPay] = useState({ amount: "", method: "cash", note: "" }), [edit, setEdit] = useState(false), [ef, setEf] = useState(null), [busy, setBusy] = useState(false);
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
      <tr class="tot"><td colspan="3">Total</td><td class="r">${inr(total)}</td></tr><tr><td colspan="3">Paid</td><td class="r">${inr(paid)}</td></tr><tr class=${bal > 0 ? "tot due" : "tot"}><td colspan="3">Balance</td><td class="r">${inr(bal)}</td></tr></tbody></table>
    ${edit ? html`<div class="cols"><${Field} label="Delivery date"><input type="date" value=${ef.dueDate} onInput=${(e) => setEf({ ...ef, dueDate: e.target.value })} /><//><${Field} label="Trial date"><input type="date" value=${ef.trialDate} onInput=${(e) => setEf({ ...ef, trialDate: e.target.value })} /><//></div><${Txt} label="Notes" value=${ef.notes} onChange=${(v) => setEf({ ...ef, notes: v })} /><div class="actions"><button class="btn primary" onClick=${saveEdit}>Save</button><button class="btn ghost" onClick=${() => setEdit(false)}>Cancel</button></div>`
      : html`<p class="muted">Delivery <b>${fmtDate(o.dueDate)}</b>${o.trialDate ? " · Trial " + fmtDate(o.trialDate) : ""}${o.notes ? " · " + o.notes : ""}</p><div class="actions"><button class="btn" onClick=${() => { setEf({ dueDate: o.dueDate, trialDate: o.trialDate, notes: o.notes }); setEdit(true); }}>Edit dates and notes</button><button class="btn" onClick=${print}><${Icon} n="print" size=${16} /> Print slip</button>${wa ? html`<a class="btn" href=${wa} target="_blank" rel="noopener noreferrer"><${Icon} n="msg" size=${16} /> WhatsApp update</a>` : null}<button class="btn danger" onClick=${remove}><${Icon} n="trash" size=${16} /></button></div>`}<//>
    <${Card} title="Payments">${pays.length ? html`<div class="list">${pays.map((p) => html`<div class="row static" key=${p.id}><div class="row-main"><b>${inr(p.amount)}</b><small>${fmtDate(p.date)} · ${p.method.toUpperCase()}${p.note ? " · " + p.note : ""}</small></div><button class="btn sm ghost" onClick=${async () => { if (confirm("Remove this payment?")) { const r = await act.del("payments", p.id); if (r.ok) toast("Payment removed."); } }} aria-label="Remove payment"><${Icon} n="trash" size=${14} /></button></div>`)}</div>` : html`<p class="muted">No payments yet.</p>`}
      ${o.status !== "Cancelled" ? html`<div class="payform"><div class="money"><span>₹</span><input type="text" inputmode="decimal" placeholder="Amount received" value=${pay.amount} onInput=${(e) => setPay({ ...pay, amount: e.target.value.replace(/[^0-9.]/g, "") })} aria-label="Amount received" /></div><select value=${pay.method} onChange=${(e) => setPay({ ...pay, method: e.target.value })} aria-label="Payment method">${METHODS.map((m) => html`<option key=${m} value=${m}>${m.toUpperCase()}</option>`)}</select><button class="btn primary" onClick=${addPay} disabled=${busy}>Add payment</button></div>` : null}<//>
    <${Card} title="Status history"><ul class="timeline">${log.map((l, i) => html`<li key=${i}><b>${l.to}</b>${l.from ? html` <small>from ${l.from}</small>` : html` <small>order created</small>`}<span>${fmtDate(String(l.at).slice(0, 10))}</span></li>`)}</ul><//></div>`;
}

/* ---------- settings ---------- */
function Settings({ db, act, onLogout, theme, flip }) {
  const [s, setS] = useState(db.shop), [busy, setBusy] = useState(false);
  const exportCsv = (what) => {
    const rows = what === "customers" ? [["ID", "Name", "Phone", "Email", "Address", "Notes"], ...db.customers.map((c) => [c.id, c.name, c.phone, c.email, c.address, c.notes])]
      : [["Order", "Customer", "Status", "Due date", "Items", "Total", "Paid", "Balance"], ...db.orders.map((o) => [o.id, (byId(db.customers, o.customerId) || {}).name || "", o.status, o.dueDate, o.items.map((i) => i.qty + " " + i.garment).join("; "), MM.orderTotal(o), MM.orderPaid(o, db.payments), MM.orderBalance(o, db.payments)])];
    downloadText("measuremate-" + what + ".csv", rows.map((r) => r.map(csvCell).join(",")).join("\r\n"));
  };
  const save = async () => { setBusy(true); const r = await act.saveShop(s); setBusy(false); if (r.ok) toast("Shop details saved."); };
  return html`<div><${Card} title="Shop details" ><p class="muted">Shown on printed order slips.</p>
    <div class="cols"><${Txt} label="Shop name" value=${s.name} onChange=${(v) => setS({ ...s, name: v })} maxlength="80" /><${Txt} label="Phone" value=${s.phone} onChange=${(v) => setS({ ...s, phone: v })} maxlength="20" /></div>
    <${Txt} label="Address" value=${s.address} onChange=${(v) => setS({ ...s, address: v })} maxlength="200" /><${Txt} label="Slip footer" value=${s.footer} onChange=${(v) => setS({ ...s, footer: v })} maxlength="200" placeholder="Thank you for your order" />
    <button class="btn primary" onClick=${save} disabled=${busy}>Save shop details</button><//>
    <${Card} title="Your data"><p class="muted">${DEMO ? "Demo mode: sample data is saved only in this browser." : "Your records are stored in the Google Sheet \"MeasureMate Data\" owned by your business Google account. Open it in Google Sheets to see or back up everything."}</p>
      <div class="actions"><button class="btn" onClick=${() => exportCsv("customers")}><${Icon} n="download" size=${16} /> Export customers</button><button class="btn" onClick=${() => exportCsv("orders")}><${Icon} n="download" size=${16} /> Export orders</button>${DEMO ? html`<button class="btn danger" onClick=${() => { if (confirm("Reset the demo data?")) { Demo.reset(); location.reload(); } }}>Reset demo data</button>` : null}</div><//>
    <${Card} title="This device"><div class="actions"><button class="btn" onClick=${flip}><${Icon} n=${theme === "dark" ? "sun" : "moon"} size=${16} /> ${theme === "dark" ? "Light" : "Dark"} theme</button><button class="btn" onClick=${onLogout}><${Icon} n="out" size=${16} /> Sign out</button></div><//></div>`;
}

/* ---------- shell ---------- */
const TABS = [["dashboard", "Home", "home"], ["customers", "Customers", "users"], ["orders", "Orders", "bag"], ["settings", "Settings", "gear"]];
function App() {
  const [sess, setSess] = useState(Session.get), [db, setDb] = useState(null), [busy, setBusy] = useState(false), [loadErr, setLoadErr] = useState(""), [theme, flip] = useTheme();
  const route = useRoute();
  const logout = () => { Session.clear(); Api.token = ""; setSess(null); setDb(null); };
  const load = async () => { setBusy(true); setLoadErr(""); const r = await Api.call("all"); setBusy(false); if (!r.ok) { if (r.error === "invalid_token") { toast("Please sign in again.", "warn"); return logout(); } return setLoadErr(errMsg(r.error)); } setDb({ customers: r.customers, measurements: r.measurements, orders: r.orders, payments: r.payments, shop: r.shop, log: r.log || [] }); };
  useEffect(() => { if (sess) { Api.token = sess.token; load(); } }, [sess]);
  useEffect(() => { if (!sess) return; let t; const reset = () => { clearTimeout(t); t = setTimeout(() => { toast("Signed out after 30 minutes of inactivity.", "warn"); logout(); }, 30 * 60 * 1000); }, evs = ["mousemove", "keydown", "touchstart", "click"]; evs.forEach((e) => window.addEventListener(e, reset, { passive: true })); reset(); return () => { clearTimeout(t); evs.forEach((e) => window.removeEventListener(e, reset)); }; }, [sess]);
  const act = useMemo(() => ({
    async save(entity, record) {
      const r = await Api.call("save", { entity, record }); if (!r.ok) { if (r.error === "invalid_token") { logout(); return r; } toast(errMsg(r.error), "bad"); return r; }
      setDb((d) => { const key = entity, list = d[key], i = list.findIndex((x) => x.id === r.record.id), old = i >= 0 ? list[i] : null; const next = { ...d, [key]: i >= 0 ? list.map((x, j) => (j === i ? r.record : x)) : [...list, r.record] };
        if (entity === "orders" && (!old || old.status !== r.record.status)) next.log = [...d.log, { orderId: r.record.id, from: old ? old.status : "", to: r.record.status, at: new Date().toISOString() }]; return next; });
      return r;
    },
    async del(entity, id) { const r = await Api.call("delete", { entity, id }); if (!r.ok) { toast(errMsg(r.error), "bad"); return r; } setDb((d) => ({ ...d, [entity]: d[entity].filter((x) => x.id !== id) })); return r; },
    async saveShop(shop) { const r = await Api.call("saveShop", { shop }); if (!r.ok) { toast(errMsg(r.error), "bad"); return r; } setDb((d) => ({ ...d, shop: r.shop })); return r; },
  }), []);
  if (!sess) return html`<div><${Login} onLogin=${(s, keep) => { Session.set(s, keep); setSess(s); }} /><${ToastHost} /></div>`;
  const [page, a, b] = route;
  let body;
  if (!db) body = loadErr ? html`<${Card}><div class="note bad"><${Icon} n="alert" size=${18} /><div>${loadErr}</div></div><button class="btn primary" onClick=${load}>Try again</button><//>` : html`<div class="loading"><div class="spin"></div><p>Loading your records...</p></div>`;
  else if (page === "customers") body = a === "new" ? html`<${CustomerForm} db=${db} act=${act} />` : a && b === "edit" ? html`<${CustomerForm} db=${db} id=${a} act=${act} />` : a ? html`<${CustomerDetail} db=${db} id=${a} act=${act} />` : html`<${Customers} db=${db} />`;
  else if (page === "measure") body = html`<${MeasureForm} key=${a + (b || "")} db=${db} cid=${a} garmentParam=${b} act=${act} />`;
  else if (page === "order" && a === "new") body = html`<${OrderForm} key=${b || "x"} db=${db} cid0=${b} act=${act} />`;
  else if (page === "orders") body = a ? html`<${OrderDetail} key=${a} db=${db} id=${a} act=${act} />` : html`<${Orders} db=${db} />`;
  else if (page === "settings") body = html`<${Settings} db=${db} act=${act} onLogout=${logout} theme=${theme} flip=${flip} />`;
  else body = html`<${Dashboard} db=${db} />`;
  const cur = page === "measure" || page === "order" ? (page === "order" ? "orders" : "customers") : page;
  return html`<div class="app"><a class="sr" href="#main">Skip to content</a>
    <header class="top"><div class="wrap"><a class="brand" href="#/dashboard" aria-label="MeasureMate home"><${Logo} /></a>
      <nav class="tabs" aria-label="Main">${TABS.map(([k, label, ic]) => html`<a key=${k} class=${"tab" + (cur === k ? " on" : "")} href=${"#/" + k} aria-current=${cur === k ? "page" : null}><${Icon} n=${ic} size=${18} /><span>${label}</span></a>`)}</nav>
      <div class="hright">${DEMO ? html`<span class="pill warn">Demo</span>` : null}<button class="iconbtn" onClick=${load} aria-label="Refresh data" title="Refresh from Google Sheet" disabled=${busy}><${Icon} n="refresh" size=${18} /></button><button class="iconbtn" onClick=${flip} aria-label="Switch colour theme"><${Icon} n=${theme === "dark" ? "sun" : "moon"} size=${18} /></button></div></div></header>
    ${DEMO ? html`<div class="demobar">Demo mode: sample data stays in this browser. To save to your Google Sheet, connect the backend (backend/SETUP.md).</div>` : null}
    <main id="main" class="wrap main">${body}</main>
    <footer class="wrap foot"><img src="assets/vyaparai-logo.png" alt="VyaparAI" width="345" height="200" /><span>MeasureMate by VyaparAI. Keep your customers' details private.</span></footer>
    <nav class="tabbar" aria-label="Main">${TABS.map(([k, label, ic]) => html`<a key=${k} class=${"tb" + (cur === k ? " on" : "")} href=${"#/" + k}><${Icon} n=${ic} size=${22} /><span>${label}</span></a>`)}</nav><${ToastHost} /></div>`;
}
ReactDOM.createRoot(document.getElementById("root")).render(html`<${App} />`);
