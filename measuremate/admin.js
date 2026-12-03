/* MeasureMate platform admin (super admin): shops, access, feature switches, and insights across every shop.
 * Loaded after app.js and uses its helpers (html, Card, Field, Icon, Api, TeamPanel ...). Only the platform owner can reach it:
 * the server refuses every admin action unless the signed token says "super". */
const STATUS_TEXT = { active: "Active", suspended: "Switched off", archived: "Closed" };
const StatusChip = ({ s }) => html`<span class=${"chip s-" + s}>${STATUS_TEXT[s] || s}</span>`;
const Scroll = ({ children }) => html`<div class="tablewrap">${children}</div>`;
const ago = (t) => { if (!t) return "never"; const m = Math.round((Date.now() - Date.parse(t)) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 2880 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " days ago"; };
const emptyStats = { customers: 0, measurements: 0, orders: 0, active: 0, overdue: 0, billed: 0, collected: 0, collected30: 0, outstanding: 0, lastActivity: "" };
const statsOf = (s) => ({ ...emptyStats, ...(s.stats || {}) });

/* ---------- overview ---------- */
function AdminOverview({ shops, refresh, busyStats }) {
  const live = shops.filter((s) => s.status !== "archived"), t = MM.sumStats(live.map(statsOf)), today = MM.today();
  const alerts = [];
  shops.forEach((s) => {
    const st = statsOf(s), left = s.expiresOn ? MM.daysUntil(s.expiresOn, today) : null;
    if (s.status === "suspended") alerts.push({ s, tone: "warn", text: "is switched off" });
    if (s.status === "active" && left !== null && left < 0) alerts.push({ s, tone: "bad", text: "plan ended on " + fmtDate(s.expiresOn) + ", sign-in is blocked" });
    else if (s.status === "active" && left !== null && left <= 14) alerts.push({ s, tone: "warn", text: "plan ends in " + left + " day" + (left === 1 ? "" : "s") });
    if (s.status === "active" && st.overdue > 2) alerts.push({ s, tone: "warn", text: st.overdue + " orders are overdue" });
    if (s.status === "active" && Date.now() - Date.parse(s.createdAt) > 7 * 864e5 && (!s.lastLoginAt || Date.now() - Date.parse(s.lastLoginAt) > 30 * 864e5)) alerts.push({ s, tone: "info", text: "nobody has signed in for 30 days" });
  });
  const Tile = ({ label, value, sub, tone }) => html`<div class=${"tile " + (tone || "")}><span>${label}</span><b>${value}</b>${sub ? html`<small>${sub}</small>` : null}</div>`;
  const stale = shops.some((s) => !s.statsAt || Date.now() - Date.parse(s.statsAt) > 3600e3);
  return html`<div><div class="tiles"><${Tile} label="Shops" value=${live.length} sub=${shops.filter((s) => s.status === "active").length + " active"} /><${Tile} label="Customers" value=${t.customers || 0} /><${Tile} label="Active orders" value=${t.active || 0} sub=${(t.overdue || 0) + " overdue"} tone=${t.overdue ? "warn" : ""} /><${Tile} label="Collected, last 30 days" value=${inr(t.collected30 || 0)} tone="ok" /><${Tile} label="Collected, all time" value=${inr(t.collected || 0)} /><${Tile} label="Still to collect" value=${inr(t.outstanding || 0)} /></div>
    <div class="quick"><a class="btn primary" href="#/shops/new"><${Icon} n="plus" size=${16} /> Create a shop</a><button class="btn" onClick=${() => refresh(shops.map((s) => s.id))} disabled=${!!busyStats}><${Icon} n="refresh" size=${16} /> ${busyStats ? "Refreshing " + busyStats + "..." : "Refresh figures"}</button>${stale && !DEMO ? html`<span class="muted" style="align-self:center">Some figures are more than an hour old.</span>` : null}</div>
    ${alerts.length ? html`<${Card} title="Needs attention"><div class="list">${alerts.map((x, i) => html`<a class="row" key=${i} href=${"#/shops/" + x.s.id}><span class=${"dot " + x.tone}></span><div class="row-main"><b>${x.s.name}</b><small>${x.text}</small></div><${Icon} n="arrow" size=${16} /></a>`)}</div><//>` : null}
    <${Card} title="Shops" action=${html`<a class="btn sm primary" href="#/shops/new"><${Icon} n="plus" size=${14} /> New shop</a>`}>${shops.length ? html`<${Scroll}><table class="t wide"><thead><tr><th>Shop</th><th>Status</th><th class="r">Customers</th><th class="r">Active orders</th><th class="r">Collected (30 d)</th><th class="r">To collect</th><th>Last activity</th><th>Last sign-in</th></tr></thead><tbody>${shops.map((s) => { const st = statsOf(s); return html`<tr key=${s.id}><td><a href=${"#/shops/" + s.id}><b>${s.name}</b></a><br /><small class="muted">${s.id} · ${s.ownerName || "no owner name"}</small></td><td><${StatusChip} s=${s.status} /></td><td class="r">${st.customers}</td><td class="r">${st.active}${st.overdue ? html` <small class="late">(${st.overdue} late)</small>` : null}</td><td class="r">${inr(st.collected30)}</td><td class="r">${inr(st.outstanding)}</td><td>${st.lastActivity ? ago(st.lastActivity) : "none yet"}</td><td>${ago(s.lastLoginAt)}</td></tr>`; })}</tbody></table><//>` : html`<${Empty} icon="shop">No shops yet. Create the first one.<//>`}<//>
    <div class="grid2"><${Card} title="Collected in the last 30 days"><${BarList} rows=${live.map((s) => ({ label: s.name, value: statsOf(s).collected30 })).sort((a, b) => b.value - a.value)} fmt=${inr} /><//><${Card} title="Still to collect, by shop"><${BarList} rows=${live.map((s) => ({ label: s.name, value: statsOf(s).outstanding })).sort((a, b) => b.value - a.value)} fmt=${inr} /><//></div></div>`;
}

/* ---------- create a shop ---------- */
function FeatureEditor({ feat, setFeat, lim, setLim }) {
  const eff = MM.effectiveFeatures(feat);
  return html`<div><div class="featgrid">${MM.FEATURES.map((x) => { const locked = x.key === "payments" && !eff.orders; return html`<label class=${"feat" + (locked ? " dim" : "")} key=${x.key}><input type="checkbox" checked=${eff[x.key]} disabled=${locked} onChange=${(e) => setFeat({ ...eff, [x.key]: e.target.checked })} /><span><b>${x.label}</b><small>${x.hint}</small></span></label>`; })}</div>
    <div class="cols"><${Field} label="Staff users allowed" hint="Limited users the owner can add. 0 means none."><input type="text" inputmode="numeric" value=${lim.maxStaff} onInput=${(e) => setLim({ ...lim, maxStaff: e.target.value.replace(/\D/g, "") })} /><//><${Field} label="Customer limit" hint="0 means no limit."><input type="text" inputmode="numeric" value=${lim.maxCustomers} onInput=${(e) => setLim({ ...lim, maxCustomers: e.target.value.replace(/\D/g, "") })} /><//></div></div>`;
}
const limitsOut = (l) => ({ maxStaff: Number(l.maxStaff) || 0, maxCustomers: Number(l.maxCustomers) || 0 });
function NewShop({ onCreated }) {
  const [f, setF] = useState({ name: "", ownerName: "", ownerPhone: "", ownerEmail: "", expiresOn: "", notes: "" }), [feat, setFeat] = useState(MM.defaultFeatures()), [lim, setLim] = useState({ ...MM.DEFAULT_LIMITS }), [busy, setBusy] = useState(false), [done, setDone] = useState(null);
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const create = async () => {
    setBusy(true); const r = await Api.call("adminShopSave", { shop: { ...f, features: MM.effectiveFeatures(feat), limits: limitsOut(lim) } }); setBusy(false);
    if (!r.ok) return toast(errMsg(r.error), "bad"); onCreated(r.shop); setDone(r);
  };
  if (done) return html`<div><${Back} to="shops" /><${Card} title=${"Shop created: " + done.shop.name}><p>Shop ID <b>${done.shop.id}</b> now has its own private Google Sheet. Hand these sign-in details to the owner.</p>
    <${CodeReveal} code=${done.code} shopId=${done.shop.id} shopName=${done.shop.name} userName=${done.owner.name} phone=${done.shop.ownerPhone} role="owner" onClose=${() => go("shops/" + done.shop.id)} /><//></div>`;
  return html`<div><${Back} to="shops" /><${Card} title="Create a shop"><p class="muted">This makes the shop's own data sheet and an owner sign-in. You will see the owner's access code once, to hand over.</p>
    <div class="cols"><${Txt} label="Shop name" value=${f.name} onChange=${set("name")} maxlength="80" autoFocus /><${Txt} label="Owner name" value=${f.ownerName} onChange=${set("ownerName")} maxlength="80" /></div>
    <div class="cols"><${Txt} label="Owner mobile" hint="Used to send the access code on WhatsApp." value=${f.ownerPhone} onChange=${set("ownerPhone")} inputmode="tel" maxlength="16" /><${Txt} label="Owner email (optional)" value=${f.ownerEmail} onChange=${set("ownerEmail")} maxlength="80" /></div>
    <${Field} label="Plan ends on (optional)" hint="Sign-in stops after this date. Leave empty for no end date."><input type="date" value=${f.expiresOn} onInput=${(e) => set("expiresOn")(e.target.value)} /><//>
    <h3>Features for this shop</h3><${FeatureEditor} feat=${feat} setFeat=${setFeat} lim=${lim} setLim=${setLim} />
    <${Txt} label="Your notes (private)" value=${f.notes} onChange=${set("notes")} maxlength="500" placeholder="Plan, payment status, who to call" />
    <div class="actions"><button class="btn primary" onClick=${create} disabled=${busy || !f.name.trim()}>${busy ? "Creating the shop and its sheet..." : "Create shop and show owner code"}</button><a class="btn ghost" href="#/shops">Cancel</a></div><//></div>`;
}

/* ---------- shop list and shop detail ---------- */
function ShopList({ shops }) {
  const [q, setQ] = useState(""), [st, setSt] = useState("all"), list = shops.filter((s) => (st === "all" || s.status === st) && (!q.trim() || (s.name + " " + s.id + " " + s.ownerName).toLowerCase().includes(q.trim().toLowerCase())));
  return html`<div><div class="toolbar"><div class="search"><${Icon} n="search" size=${16} /><input type="text" placeholder="Search by shop, ID or owner" value=${q} onInput=${(e) => setQ(e.target.value)} aria-label="Search shops" /></div><a class="btn primary" href="#/shops/new"><${Icon} n="plus" size=${16} /> New shop</a></div>
    <div class="chips">${["all", "active", "suspended", "archived"].map((k) => html`<button key=${k} class=${"fchip" + (st === k ? " on" : "")} onClick=${() => setSt(k)}>${k === "all" ? "All" : STATUS_TEXT[k]}</button>`)}</div>
    ${list.length ? html`<div class="list">${list.map((s) => html`<a class="row" key=${s.id} href=${"#/shops/" + s.id}><span class="av">${s.name.slice(0, 1).toUpperCase()}</span><div class="row-main"><b>${s.name}</b><small>${s.id} · ${s.ownerName || "no owner name"} · ${s.activeUsers} sign-in${s.activeUsers === 1 ? "" : "s"}</small></div><div class="row-side"><${StatusChip} s=${s.status} /><small>${statsOf(s).customers} customers · ${statsOf(s).active} active orders</small></div></a>`)}</div>` : html`<${Empty} icon="shop">${shops.length ? "No shop matches." : "No shops yet. Create the first one."}<//>`}</div>`;
}
function ShopDetail({ shop, onChanged, refresh, onSupport }) {
  const [p, setP] = useState({ name: shop.name, ownerName: shop.ownerName, ownerPhone: shop.ownerPhone, ownerEmail: shop.ownerEmail, notes: shop.notes, expiresOn: shop.expiresOn }), [feat, setFeat] = useState(shop.features), [lim, setLim] = useState(shop.limits), [busy, setBusy] = useState(""), [log, setLog] = useState(null);
  const loadLog = async () => { const r = await Api.call("adminAudit", { shopId: shop.id, limit: 12 }); setLog(r.ok ? r.rows : []); };
  useEffect(() => { loadLog(); }, [shop.id]);
  const set = (k) => (v) => setP((x) => ({ ...x, [k]: v }));
  const save = async (key, fields, msg) => { setBusy(key); const r = await Api.call("adminShopSave", { shop: { id: shop.id, ...fields } }); setBusy(""); if (!r.ok) return toast(errMsg(r.error), "bad"); onChanged(r.shop); toast(msg); loadLog(); };
  const setStatus = (st) => { const ask = { suspended: "Switch off " + shop.name + "? Everyone in the shop is signed out straight away and cannot sign in until you switch it on again. Data is kept.", archived: "Close " + shop.name + "? Sign-in stops for everyone. Data stays in its Google Sheet. You can reopen it later.", active: "Switch " + shop.name + " on?" }[st]; if (confirm(ask)) save("status", { status: st }, "Shop is now " + STATUS_TEXT[st].toLowerCase() + "."); };
  const st = statsOf(shop), left = shop.expiresOn ? MM.daysUntil(shop.expiresOn, MM.today()) : null;
  return html`<div><${Back} to="shops" /><${Card}><div class="order-h"><div><h2>${shop.name}</h2><p class="muted">${shop.id} · created ${fmtDate(shop.createdAt)} · ${shop.ownerName || "no owner name"}${shop.ownerPhone ? " · " + maskPhone(shop.ownerPhone) : ""}</p></div><${StatusChip} s=${shop.status} /></div>
    <div class="actions"><button class="btn primary" onClick=${() => onSupport(shop.id)}><${Icon} n="shield" size=${16} /> Open the shop (support mode)</button>${shop.sheetUrl ? html`<a class="btn" href=${shop.sheetUrl} target="_blank" rel="noopener noreferrer"><${Icon} n="download" size=${16} /> Open its Google Sheet</a>` : null}<button class="btn" onClick=${() => refresh([shop.id])}><${Icon} n="refresh" size=${16} /> Refresh figures</button></div>
    <div class="tiles mini"><div class="tile"><span>Customers</span><b>${st.customers}</b></div><div class="tile"><span>Orders</span><b>${st.orders}</b><small>${st.active} active</small></div><div class="tile ok"><span>Collected</span><b>${inr(st.collected)}</b></div><div class=${"tile " + (st.outstanding ? "warn" : "")}><span>To collect</span><b>${inr(st.outstanding)}</b></div></div>
    <p class="muted">Last activity ${st.lastActivity ? ago(st.lastActivity) : "none yet"} · last sign-in ${ago(shop.lastLoginAt)} · figures ${shop.statsAt ? "as of " + ago(shop.statsAt) : "not calculated yet"}</p><//>
    <${Card} title="Access control"><p class="muted">Switching a shop off or closing it signs everyone out immediately and blocks sign-in. Nothing is deleted.</p>
      <div class="actions">${["active", "suspended", "archived"].map((k) => html`<button key=${k} class=${"btn" + (shop.status === k ? " primary" : k === "active" ? "" : " danger")} disabled=${shop.status === k || busy === "status"} onClick=${() => setStatus(k)}>${k === "active" ? "Switch on" : k === "suspended" ? "Switch off" : "Close shop"}</button>`)}</div>
      <${Field} label="Plan ends on" hint=${left === null ? "No end date: the shop can sign in for as long as it is switched on." : left < 0 ? "The plan ended. Sign-in is blocked until you change or clear the date." : "Sign-in stops after this date (" + left + " day" + (left === 1 ? "" : "s") + " left)."}><div class="inline"><input type="date" value=${p.expiresOn} onInput=${(e) => set("expiresOn")(e.target.value)} /><button class="btn" onClick=${() => save("exp", { expiresOn: p.expiresOn }, "Plan date saved.")} disabled=${busy === "exp"}>Save</button>${p.expiresOn ? html`<button class="btn ghost" onClick=${() => { set("expiresOn")(""); save("exp", { expiresOn: "" }, "Plan date cleared."); }}>Clear</button>` : null}</div><//><//>
    <${Card} title="Features and limits"><p class="muted">Switch features on or off for this shop. It takes effect the next time the owner or staff opens or refreshes the app. Data is never deleted when something is switched off.</p>
      <${FeatureEditor} feat=${feat} setFeat=${setFeat} lim=${lim} setLim=${setLim} /><button class="btn primary" onClick=${() => save("feat", { features: MM.effectiveFeatures(feat), limits: limitsOut(lim) }, "Features saved.")} disabled=${busy === "feat"}>Save features and limits</button><//>
    <${TeamPanel} key=${shop.id} shopId=${shop.id} shopName=${shop.name} phone=${shop.ownerPhone} admin=${true} />
    <${Card} title="Shop profile"><div class="cols"><${Txt} label="Shop name" value=${p.name} onChange=${set("name")} maxlength="80" /><${Txt} label="Owner name" value=${p.ownerName} onChange=${set("ownerName")} maxlength="80" /></div>
      <div class="cols"><${Txt} label="Owner mobile" value=${p.ownerPhone} onChange=${set("ownerPhone")} inputmode="tel" maxlength="16" /><${Txt} label="Owner email" value=${p.ownerEmail} onChange=${set("ownerEmail")} maxlength="80" /></div>
      <${Txt} label="Your notes (private)" value=${p.notes} onChange=${set("notes")} maxlength="500" /><button class="btn primary" onClick=${() => save("prof", { name: p.name, ownerName: p.ownerName, ownerPhone: p.ownerPhone, ownerEmail: p.ownerEmail, notes: p.notes }, "Shop profile saved.")} disabled=${busy === "prof" || !p.name.trim()}>Save profile</button><//>
    <${Card} title="Recent activity">${log === null ? html`<p class="muted">Loading...</p>` : log.length ? html`<ul class="timeline">${log.map((r, i) => html`<li key=${i}><b>${r.action.replace(/_/g, " ")}</b> <small>${r.actor}${r.detail ? " · " + r.detail : ""}</small><span>${when(r.at)}</span></li>`)}</ul>` : html`<p class="muted">Nothing recorded yet.</p>`}<//></div>`;
}

/* ---------- cross-shop data ---------- */
const shopOpts = (shops) => shops.map((s) => html`<option key=${s.id} value=${s.id}>${s.name} (${s.id})</option>`);
function DataGate({ prog, errors, reload, children }) {
  return html`<div>${prog ? html`<div class="note info"><${Icon} n="refresh" size=${18} /><div>Loading shop ${prog.done + 1} of ${prog.total}...</div></div>` : null}${errors.length ? html`<div class="note warn"><${Icon} n="alert" size=${18} /><div>Could not load: ${errors.join(", ")}. <button class="linkbtn" onClick=${reload}>Try again</button></div></div>` : null}${children}</div>`;
}
const SHOW = 250;
function AdminCustomers({ shops, store }) {
  const [q, setQ] = useState(""), [sid, setSid] = useState("");
  const rows = useMemo(() => shops.filter((s) => !sid || s.id === sid).flatMap((s) => (store.data[s.id] ? MM.customerSummary(store.data[s.id]).map((c) => ({ ...c, shop: s })) : [])).filter((c) => { const t = q.trim().toLowerCase(); return !t || c.name.toLowerCase().includes(t) || (t.replace(/\D/g, "").length >= 3 && c.phone.replace(/\D/g, "").includes(t.replace(/\D/g, ""))); }).sort((a, b) => b.billed - a.billed), [shops, store.tick, q, sid]);
  const exp = () => downloadCsv("measuremate-all-customers.csv", [["Shop ID", "Shop", "Customer ID", "Name", "Phone", "Orders", "Billed", "Paid", "Balance", "Last order"], ...rows.map((c) => [c.shop.id, c.shop.name, c.id, c.name, c.phone, c.orders, c.billed, c.paid, c.balance, c.lastOrder])]);
  return html`<${DataGate} ...${store}><div class="toolbar"><div class="search"><${Icon} n="search" size=${16} /><input type="text" placeholder="Search customers by name or phone" value=${q} onInput=${(e) => setQ(e.target.value)} aria-label="Search customers" /></div><select value=${sid} onChange=${(e) => setSid(e.target.value)} aria-label="Shop"><option value="">All shops</option>${shopOpts(shops)}</select><button class="btn" onClick=${exp} disabled=${!rows.length}><${Icon} n="download" size=${16} /> CSV</button></div>
    <p class="muted">${rows.length} customer${rows.length === 1 ? "" : "s"}${rows.length > SHOW ? ", showing the top " + SHOW + " by amount billed. Use search or the CSV for the rest." : ""}. Customer details are personal data: use them only for running the platform.</p>
    <${Card}>${rows.length ? html`<${Scroll}><table class="t wide"><thead><tr><th>Customer</th><th>Shop</th><th class="r">Orders</th><th class="r">Billed</th><th class="r">Balance</th><th>Last order</th></tr></thead><tbody>${rows.slice(0, SHOW).map((c) => html`<tr key=${c.shop.id + c.id}><td><b>${c.name}</b><br /><small class="muted">${maskPhone(c.phone)}</small></td><td><a href=${"#/shops/" + c.shop.id}>${c.shop.name}</a></td><td class="r">${c.orders}</td><td class="r">${inr(c.billed)}</td><td class=${"r " + (c.balance > 0 ? "late" : "")}>${inr(c.balance)}</td><td>${c.lastOrder ? fmtDate(c.lastOrder) : "-"}</td></tr>`)}</tbody></table><//>` : html`<${Empty} icon="users">${store.prog ? "Loading..." : "No customers found."}<//>`}<//><//>`;
}
function AdminMoney({ shops, store }) {
  const [sid, setSid] = useState(""), [method, setMethod] = useState(""), [from, setFrom] = useState(""), [to, setTo] = useState(""), [q, setQ] = useState("");
  const rows = useMemo(() => shops.filter((s) => !sid || s.id === sid).flatMap((s) => (store.data[s.id] ? MM.ledger(store.data[s.id]).map((l) => ({ ...l, shop: s })) : [])).filter((l) => (!method || l.method === method) && (!from || l.date >= from) && (!to || l.date <= to) && (!q.trim() || l.customer.toLowerCase().includes(q.trim().toLowerCase()) || l.orderId.toLowerCase() === q.trim().toLowerCase())).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)), [shops, store.tick, sid, method, from, to, q]);
  const total = MM.r2(rows.reduce((s, x) => s + x.amount, 0)), byM = MM.METHODS.map((m) => ({ label: m.toUpperCase(), value: MM.r2(rows.filter((x) => x.method === m).reduce((s, x) => s + x.amount, 0)) })).filter((x) => x.value > 0);
  const exp = () => downloadCsv("measuremate-transactions.csv", [["Date", "Shop ID", "Shop", "Payment", "Order", "Customer", "Method", "Amount", "Note"], ...rows.map((l) => [l.date, l.shop.id, l.shop.name, l.id, l.orderId, l.customer, l.method, l.amount, l.note])]);
  return html`<${DataGate} ...${store}><div class="toolbar"><select value=${sid} onChange=${(e) => setSid(e.target.value)} aria-label="Shop"><option value="">All shops</option>${shopOpts(shops)}</select><select value=${method} onChange=${(e) => setMethod(e.target.value)} aria-label="Payment method"><option value="">Any method</option>${MM.METHODS.map((m) => html`<option key=${m} value=${m}>${m.toUpperCase()}</option>`)}</select><input type="date" value=${from} onInput=${(e) => setFrom(e.target.value)} aria-label="From date" /><input type="date" value=${to} onInput=${(e) => setTo(e.target.value)} aria-label="To date" /></div>
    <div class="toolbar"><div class="search"><${Icon} n="search" size=${16} /><input type="text" placeholder="Search by customer or order number" value=${q} onInput=${(e) => setQ(e.target.value)} aria-label="Search transactions" /></div><button class="btn" onClick=${exp} disabled=${!rows.length}><${Icon} n="download" size=${16} /> CSV</button></div>
    <div class="tiles"><div class="tile ok"><span>Total in this view</span><b>${inr(total)}</b></div><div class="tile"><span>Payments</span><b>${rows.length}</b></div></div>
    <div class="grid2"><${Card} title="By method"><${BarList} rows=${byM} fmt=${inr} empty="No payments in this view." /><//><${Card} title=${"Transactions" + (rows.length > SHOW ? " (latest " + SHOW + ")" : "")}>${rows.length ? html`<${Scroll}><table class="t wide"><thead><tr><th>Date</th><th>Shop</th><th>Customer</th><th>Order</th><th>Method</th><th class="r">Amount</th></tr></thead><tbody>${rows.slice(0, SHOW).map((l) => html`<tr key=${l.shop.id + l.id}><td>${fmtDate(l.date)}</td><td>${l.shop.name}</td><td>${l.customer}</td><td>${l.orderId}</td><td>${l.method.toUpperCase()}</td><td class="r"><b>${inr(l.amount)}</b></td></tr>`)}</tbody></table><//>` : html`<p class="muted">${store.prog ? "Loading..." : "No payments match."}</p>`}<//></div><//>`;
}
function AdminReports({ shops, store }) {
  const [sid, setSid] = useState(""), today = MM.today(), chosen = shops.filter((s) => !sid || s.id === sid), have = chosen.filter((s) => store.data[s.id]);
  const rep = useMemo(() => {
    const per = have.map((s) => ({ s, st: MM.shopStats(store.data[s.id], today), months: MM.monthly(store.data[s.id], 6, today), methods: MM.byMethod(store.data[s.id]), top: MM.topCustomers(store.data[s.id], 5), owing: MM.outstandingOrders(store.data[s.id]), status: MM.byStatus(store.data[s.id]) }));
    const sum = (f) => per.reduce((a, x) => a + f(x), 0), months = per.length ? per[0].months.map((m, i) => ({ month: m.month, collected: MM.r2(sum((x) => x.months[i].collected)), billed: MM.r2(sum((x) => x.months[i].billed)) })) : [];
    return { per, t: MM.sumStats(per.map((x) => x.st)), months, methods: MM.METHODS.map((m, i) => ({ label: m.toUpperCase(), value: MM.r2(sum((x) => x.methods[i].amount)) })).filter((x) => x.value > 0), status: MM.STATUSES.map((s, i) => ({ label: s, value: sum((x) => x.status[i].count) })).filter((x) => x.value > 0), top: per.flatMap((x) => x.top.map((c) => ({ ...c, shop: x.s }))).sort((a, b) => b.billed - a.billed).slice(0, 10), owing: per.flatMap((x) => x.owing.map((o) => ({ ...o, shop: x.s }))).sort((a, b) => b.balance - a.balance) };
  }, [shops, store.tick, sid]);
  const expShops = () => downloadCsv("measuremate-shop-summary.csv", [["Shop ID", "Shop", "Status", "Customers", "Orders", "Active orders", "Overdue", "Billed", "Collected", "Collected 30 days", "To collect"], ...rep.per.map(({ s, st }) => [s.id, s.name, s.status, st.customers, st.orders, st.active, st.overdue, st.billed, st.collected, st.collected30, st.outstanding])]);
  const expMonths = () => downloadCsv("measuremate-monthly.csv", [["Month", "Collected", "Billed"], ...rep.months.map((m) => [m.month, m.collected, m.billed])]);
  const expOwing = () => downloadCsv("measuremate-balances.csv", [["Shop", "Order", "Customer", "Status", "Due date", "Balance"], ...rep.owing.map((o) => [o.shop.name, o.id, o.customer, o.status, o.dueDate, o.balance])]);
  const t = rep.t;
  return html`<${DataGate} ...${store}><div class="toolbar"><select value=${sid} onChange=${(e) => setSid(e.target.value)} aria-label="Shop"><option value="">All shops</option>${shopOpts(shops)}</select><button class="btn" onClick=${expShops} disabled=${!rep.per.length}><${Icon} n="download" size=${16} /> Shop summary CSV</button><button class="btn" onClick=${expMonths} disabled=${!rep.per.length}><${Icon} n="download" size=${16} /> Monthly CSV</button><button class="btn" onClick=${expOwing} disabled=${!rep.owing.length}><${Icon} n="download" size=${16} /> Balances CSV</button></div>
    <div class="tiles"><div class="tile"><span>Customers</span><b>${t.customers || 0}</b></div><div class="tile"><span>Orders</span><b>${t.orders || 0}</b><small>${t.active || 0} active, ${t.overdue || 0} late</small></div><div class="tile"><span>Billed</span><b>${inr(t.billed || 0)}</b></div><div class="tile ok"><span>Collected</span><b>${inr(t.collected || 0)}</b></div><div class="tile"><span>Collected, 30 days</span><b>${inr(t.collected30 || 0)}</b></div><div class=${"tile " + (t.outstanding ? "warn" : "")}><span>Still to collect</span><b>${inr(t.outstanding || 0)}</b></div></div>
    <${Card} title="Money in, last 6 months">${rep.months.length ? html`<${MonthBars} data=${rep.months} />` : html`<p class="muted">${store.prog ? "Loading..." : "No data yet."}</p>`}<//>
    <div class="grid2"><${Card} title="Collected by shop"><${BarList} rows=${rep.per.map((x) => ({ label: x.s.name, value: x.st.collected })).sort((a, b) => b.value - a.value)} fmt=${inr} /><//><${Card} title="Still to collect, by shop"><${BarList} rows=${rep.per.map((x) => ({ label: x.s.name, value: x.st.outstanding })).sort((a, b) => b.value - a.value)} fmt=${inr} /><//></div>
    <div class="grid2"><${Card} title="How customers pay"><${BarList} rows=${rep.methods} fmt=${inr} empty="No payments yet." /><//><${Card} title="Orders by status"><${BarList} rows=${rep.status} empty="No orders yet." /><//></div>
    <${Card} title="Best customers">${rep.top.length ? html`<div class="list">${rep.top.map((c) => html`<div class="row static" key=${c.shop.id + c.id}><span class="av">${c.name.slice(0, 1).toUpperCase()}</span><div class="row-main"><b>${c.name}</b><small>${c.shop.name} · ${c.orders} order${c.orders === 1 ? "" : "s"}</small></div><div class="row-side"><b>${inr(c.billed)}</b></div></div>`)}</div>` : html`<p class="muted">No orders yet.</p>`}<//>
    <${Card} title=${"Biggest balances to collect" + (rep.owing.length > 12 ? " (top 12 of " + rep.owing.length + ")" : "")}>${rep.owing.length ? html`<div class="list">${rep.owing.slice(0, 12).map((o) => html`<div class="row static" key=${o.shop.id + o.id}><div class="row-main"><b>${o.customer}</b><small>${o.shop.name} · ${o.id} · due ${fmtDate(o.dueDate)}</small></div><div class="row-side"><${Chip} s=${o.status} /><b>${inr(o.balance)}</b></div></div>`)}</div>` : html`<p class="muted">Nothing is owed.</p>`}<//><//>`;
}

/* ---------- backend: Google Sheets and the audit log ---------- */
function AdminBackend({ shops, controlUrl }) {
  const [rows, setRows] = useState(null), [sid, setSid] = useState("");
  const load = async () => { setRows(null); const r = await Api.call("adminAudit", { limit: 150, shopId: sid }); setRows(r.ok ? r.rows : []); };
  useEffect(() => { load(); }, [sid]);
  const link = (u, label) => (u ? html`<a class="btn sm" href=${u} target="_blank" rel="noopener noreferrer">${label}</a>` : html`<span class="muted">${DEMO ? "Demo: no sheet" : "-"}</span>`);
  const host = (() => { try { return new URL(CFG.API_URL).host; } catch { return ""; } })();
  return html`<div><${Card} title="Google Sheets"><p class="muted">Every shop's records live in its own Google Sheet, owned by the platform's Google account. Open any of them to look at, filter or back up the raw rows. Edit with care: the app expects the columns as they are, and rows are only ever marked deleted, never removed.</p>
      <div class="list"><div class="row static"><div class="row-main"><b>MeasureMate Control</b><small>Shops, users (only salted fingerprints of codes, never the codes) and the audit log</small></div><div class="row-side">${link(controlUrl, "Open")}</div></div>
      ${shops.map((s) => html`<div class="row static" key=${s.id}><div class="row-main"><b>${s.name}</b><small>${s.id} · Customers, Measurements, Orders, Payments, OrderLog, Shop</small></div><div class="row-side"><${StatusChip} s=${s.status} />${link(s.sheetUrl, "Open")}</div></div>`)}</div><//>
    <${Card} title="Connection"><div class="kv"><span>Mode</span><b>${DEMO ? "Demo (sample data in this browser)" : "Live (Google Apps Script)"}</b>${host ? html`<span>Script host</span><b>${host}</b>` : null}</div>
      <p class="muted">To change the platform admin code, edit <b>SUPER_CODE</b> in the Apps Script project settings (Project Settings, Script properties). Every admin session ends at once. Back-end set-up steps: <b>backend/SETUP.md</b>.</p><//>
    <${Card} title="Audit log" action=${html`<div class="inline"><select value=${sid} onChange=${(e) => setSid(e.target.value)} aria-label="Shop"><option value="">All shops</option>${shopOpts(shops)}</select><button class="btn sm" onClick=${() => downloadCsv("measuremate-audit.csv", [["When", "Who", "Action", "Shop", "Detail"], ...(rows || []).map((r) => [r.at, r.actor, r.action, r.shopId, r.detail])])} disabled=${!rows || !rows.length}><${Icon} n="download" size=${14} /> CSV</button></div>`}>
      ${rows === null ? html`<p class="muted">Loading...</p>` : rows.length ? html`<${Scroll}><table class="t wide"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Shop</th><th>Detail</th></tr></thead><tbody>${rows.map((r, i) => html`<tr key=${i}><td>${when(r.at)}</td><td>${r.actor}</td><td>${r.action.replace(/_/g, " ")}</td><td>${r.shopId || "-"}</td><td>${r.detail}</td></tr>`)}</tbody></table><//>` : html`<p class="muted">Nothing recorded yet.</p>`}<//></div>`;
}

/* ---------- admin shell ---------- */
const ADMIN_TABS = [["overview", "Overview", "chart"], ["shops", "Shops", "shop"], ["customers", "Customers", "users"], ["money", "Money", "bag"], ["reports", "Reports", "download"], ["backend", "Backend", "shield"]];
function AdminApp({ sess, onLogout, theme, flip, onSupport }) {
  const [shops, setShops] = useState(null), [controlUrl, setControlUrl] = useState(""), [err, setErr] = useState(""), [busyStats, setBusyStats] = useState(""), route = useRoute();
  const cache = useRef({}), [tick, setTick] = useState(0), [prog, setProg] = useState(null), [errors, setErrors] = useState([]), running = useRef(false);
  const lost = (code) => { toast(errMsg(code), "warn"); onLogout(); };
  const load = async () => { setErr(""); const r = await Api.call("adminOverview"); if (!r.ok) { if (AUTH_LOST.includes(r.error)) return lost(r.error); return setErr(errMsg(r.error)); } setShops(r.shops); setControlUrl(r.controlUrl); };
  useEffect(() => { load(); }, []);
  const patch = (s) => setShops((l) => (l.some((x) => x.id === s.id) ? l.map((x) => (x.id === s.id ? { ...x, ...s } : x)) : [...l, s]));
  const refresh = async (ids) => {
    for (let i = 0; i < ids.length; i++) {
      setBusyStats(i + 1 + " of " + ids.length); const r = await Api.call("adminRefreshStats", { shopId: ids[i] });
      if (!r.ok) { if (AUTH_LOST.includes(r.error)) return lost(r.error); toast(errMsg(r.error), "bad"); break; }
      setShops((l) => l.map((x) => (x.id === r.shopId ? { ...x, stats: r.stats, statsAt: r.statsAt } : x)));
    }
    setBusyStats("");
  };
  // Loads every shop's records one after another (kept in memory only) for the customers, money and reports pages.
  const ensure = async (force) => {
    if (running.current || !shops) return; const ids = shops.map((s) => s.id).filter((id) => force || !cache.current[id]); if (!ids.length) return;
    running.current = true; const bad = [];
    for (let i = 0; i < ids.length; i++) { setProg({ done: i, total: ids.length }); const r = await Api.call("adminShopData", { shopId: ids[i] }); if (r.ok) { cache.current[ids[i]] = r; setTick((x) => x + 1); } else if (AUTH_LOST.includes(r.error)) { running.current = false; return lost(r.error); } else bad.push(ids[i]); }
    running.current = false; setProg(null); setErrors(bad);
  };
  const store = { data: cache.current, tick, prog, errors, reload: () => ensure(true) };
  const [page, a] = route, needsData = ["customers", "money", "reports"].includes(page);
  useEffect(() => { if (needsData) ensure(false); }, [page, shops && shops.length]);
  let body;
  if (!shops) body = err ? html`<${Card}><div class="note bad"><${Icon} n="alert" size=${18} /><div>${err}</div></div><button class="btn primary" onClick=${load}>Try again</button><//>` : html`<div class="loading"><div class="spin"></div><p>Loading the platform...</p></div>`;
  else if (page === "shops") { const sh = a && a !== "new" ? shops.find((s) => s.id === a) : null; body = a === "new" ? html`<${NewShop} onCreated=${patch} />` : a ? (sh ? html`<${ShopDetail} key=${sh.id} shop=${sh} onChanged=${patch} refresh=${refresh} onSupport=${onSupport} />` : html`<${Empty}>That shop was not found.<//>`) : html`<${ShopList} shops=${shops} />`; }
  else if (page === "customers") body = html`<${AdminCustomers} shops=${shops} store=${store} />`;
  else if (page === "money") body = html`<${AdminMoney} shops=${shops} store=${store} />`;
  else if (page === "reports") body = html`<${AdminReports} shops=${shops} store=${store} />`;
  else if (page === "backend") body = html`<${AdminBackend} shops=${shops} controlUrl=${controlUrl} />`;
  else body = html`<${AdminOverview} shops=${shops} refresh=${refresh} busyStats=${busyStats} />`;
  const cur = ADMIN_TABS.some((t) => t[0] === page) ? page : "overview";
  return html`<div class="app admin"><a class="sr" href="#main">Skip to content</a>
    <header class="top"><div class="wrap"><a class="brand" href="#/overview" aria-label="MeasureMate platform admin"><${Logo} /></a><span class="pill admin-pill">Platform admin</span>
      <nav class="tabs" aria-label="Main">${ADMIN_TABS.map(([k, label, ic]) => html`<a key=${k} class=${"tab" + (cur === k ? " on" : "")} href=${"#/" + k} aria-current=${cur === k ? "page" : null}><${Icon} n=${ic} size=${18} /><span>${label}</span></a>`)}</nav>
      <div class="hright">${DEMO ? html`<span class="pill warn">Demo</span>` : null}<button class="iconbtn" onClick=${() => { cache.current = {}; setTick((x) => x + 1); load(); }} aria-label="Reload everything" title="Reload"><${Icon} n="refresh" size=${18} /></button><button class="iconbtn" onClick=${flip} aria-label="Switch colour theme"><${Icon} n=${theme === "dark" ? "sun" : "moon"} size=${18} /></button><button class="iconbtn" onClick=${onLogout} aria-label="Sign out" title="Sign out"><${Icon} n="out" size=${18} /></button></div></div></header>
    ${DEMO ? html`<div class="demobar">Demo mode: sample platform kept in this browser. Platform admin code: ${DEMO_CODES.super}.</div>` : null}
    <main id="main" class="wrap main">${body}</main>
    <footer class="wrap foot"><img src="assets/vyaparai-logo.png" alt="VyaparAI" width="345" height="200" /><span>MeasureMate platform admin. Shop and customer data is personal data: look only at what you need, and every change is recorded.</span></footer>
    <nav class="tabbar" style=${"grid-template-columns:repeat(" + ADMIN_TABS.length + ",1fr)"} aria-label="Main">${ADMIN_TABS.map(([k, label, ic]) => html`<a key=${k} class=${"tb" + (cur === k ? " on" : "")} href=${"#/" + k}><${Icon} n=${ic} size=${20} /><span>${label}</span></a>`)}</nav><${ToastHost} /></div>`;
}
