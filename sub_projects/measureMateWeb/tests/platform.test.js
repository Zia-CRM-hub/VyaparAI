// Platform tests: super admin, shops, access codes, staff, feature switches, isolation, audit, statistics.
const test = require("node:test"), assert = require("node:assert/strict"), vm = require("vm");
const { makeEnv, cust, items } = require("./helpers");

test("super admin: right code signs in, wrong ones lock after 5, and it needs SUPER_CODE of 10+ characters", () => {
  const e = makeEnv(); assert.equal(e.superLogin().ok, true); assert.equal(e.superLogin().role, "super");
  for (let i = 0; i < 4; i++) assert.equal(e.superLogin("nope").error, "wrong_code");
  assert.equal(e.superLogin("nope").error, "locked"); assert.equal(e.superLogin().error, "locked");
  assert.equal(makeEnv({}).superLogin("x").error, "not_configured");
  assert.equal(makeEnv({ SUPER_CODE: "short" }).superLogin("short").error, "not_configured");
});

test("every call needs a valid signed token; tampered or forged tokens are refused", () => {
  const e = makeEnv(), s = e.openShop();
  for (const a of ["all", "save", "delete", "saveShop", "team", "adminOverview"]) { assert.equal(e.raw({ action: a }).error, "invalid_token"); assert.equal(e.raw({ action: a, token: "x.y" }).error, "invalid_token"); }
  const t = s.token, sig = t.slice(t.lastIndexOf(".") + 1), flip = t.replace(/.$/, (c) => (c === "A" ? "B" : "A"));
  assert.equal(e.raw({ action: "all", token: flip }).error, "invalid_token");
  const [role, shop, user, ver] = t.slice(0, t.lastIndexOf(".")).split("~");
  assert.equal(e.raw({ action: "all", token: [role, shop, user, ver, 1].join("~") + "." + sig }).error, "invalid_token", "expiry edited");
  assert.equal(e.raw({ action: "adminOverview", token: ["super", shop, user, ver, 9999999999].join("~") + "." + sig }).error, "invalid_token", "role edited");
});

test("creating a shop makes its own sheet, an owner user and a one-time access code", () => {
  const e = makeEnv(), r = e.createShop();
  assert.equal(r.ok, true); assert.equal(r.shop.id, "S0001"); assert.equal(r.shop.status, "active"); assert.match(r.code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  assert.equal(r.owner.role, "owner"); assert.equal(r.owner.mustChange, true); assert.equal(r.shop.ownerPhone, "+919876543210");
  assert.ok(e.book("MeasureMate - Royal Tailors (S0001)"));
  assert.deepEqual([...e.book("MeasureMate - Royal").sheets.keys()].sort(), ["Customers", "Measurements", "OrderLog", "Orders", "Payments", "Shop"]);
  assert.equal(e.createShop({ name: "Second Shop" }).shop.id, "S0002"); assert.equal(e.books.size, 3);
  const flat = JSON.stringify([...e.ctl().sheets.values()].map((s) => s.data));
  assert.ok(!flat.includes(r.code.replace("-", "")), "the access code is never stored in the sheet");
  assert.equal(e.admin({ action: "adminShopSave", shop: { name: "=HYPERLINK(1)" } }).error, "invalid_name");
  assert.equal(e.admin({ action: "adminShopSave", shop: { name: "Ok", ownerPhone: "123" } }).error, "invalid_phone");
  assert.equal(e.admin({ action: "adminShopSave", shop: { name: "Ok", features: { orders: "yes" } } }).error, "invalid_features");
  assert.equal(e.admin({ action: "adminShopSave", shop: { name: "Ok", limits: { maxStaff: 99 } } }).error, "invalid_limits");
});

test("shop sign-in: Shop ID plus code (case, dashes and spaces do not matter); first sign-in forces a new code", () => {
  const e = makeEnv(), r = e.createShop(), pure = r.code.replace("-", "");
  const l = e.login("s0001", " " + pure.toLowerCase().slice(0, 4) + " " + pure.slice(4).toLowerCase());
  assert.equal(l.ok, true); assert.equal(l.role, "owner"); assert.equal(l.shopName, "Royal Tailors"); assert.equal(l.mustChange, true);
  assert.equal(e.raw({ action: "all", token: l.token }).error, "must_change_code");
  assert.equal(e.raw({ action: "save", token: l.token, entity: "customers", record: { name: "A" } }).error, "must_change_code");
  assert.equal(e.raw({ action: "check", token: l.token }).mustChange, true);
  assert.equal(e.raw({ action: "changeCode", token: l.token, current: "WRONG-0000", code: "NewCode-1234" }).error, "wrong_code");
  assert.equal(e.raw({ action: "changeCode", token: l.token, current: r.code, code: "short1" }).error, "invalid_code");
  assert.equal(e.raw({ action: "changeCode", token: l.token, current: r.code, code: "onlyletters" }).error, "invalid_code");
  const ch = e.raw({ action: "changeCode", token: l.token, current: r.code, code: "My-Shop-2468" }); assert.equal(ch.ok, true);
  assert.equal(e.raw({ action: "all", token: l.token }).error, "invalid_token", "the old session ends when the code changes");
  assert.equal(e.raw({ action: "all", token: ch.token }).ok, true);
  assert.equal(e.login("S0001", r.code).error, "wrong_code", "the first-time code stops working");
  const again = e.login("S0001", "myshop2468"); assert.equal(again.ok, true); assert.equal(again.mustChange, false);
});

test("shop sign-in: wrong shop or code look identical, lock per shop after 5 tries, other shops unaffected", () => {
  const e = makeEnv(), a = e.createShop(), b = e.createShop({ name: "Other Shop" });
  assert.equal(e.login("S0099", a.code).error, "wrong_code"); assert.equal(e.login("S0001", b.code).error, "wrong_code", "another shop's code does not work here");
  assert.equal(e.login("S0001", "").error, "wrong_code");
  for (let i = 0; i < 2; i++) e.login("S0001", "ZZZZ-2222");
  assert.equal(e.login("S0001", "ZZZZ-2222").error, "locked"); assert.equal(e.login("S0001", a.code).error, "locked");
  assert.equal(e.login("S0002", b.code).ok, true);
  e.cache.clear(); assert.equal(e.login("S0001", a.code).ok, true);
});

test("isolation: a shop token only reaches its own sheet; the request body cannot pick another shop", () => {
  const e = makeEnv(), a = e.openShop(), b = e.openShop({ name: "Other Shop" });
  a.save("customers", cust()); b.save("customers", { name: "Bina Shah" });
  assert.deepEqual(a.post({ action: "all" }).customers.map((c) => c.name), ["Priya Nair"]); assert.deepEqual(b.post({ action: "all" }).customers.map((c) => c.name), ["Bina Shah"]);
  assert.equal(a.post({ action: "all", shopId: "S0002", ssId: "SS3" }).customers.length, 1);
  assert.equal(a.post({ action: "adminOverview" }).error, "bad_request"); assert.equal(a.post({ action: "adminShopData", shopId: "S0002" }).error, "bad_request");
  assert.equal(a.post({ action: "adminSupport", shopId: "S0002" }).error, "bad_request");
  assert.equal(e.book("MeasureMate - Royal").sheets.get("Customers").data.length, 2); assert.equal(e.book("MeasureMate - Other").sheets.get("Customers").data.length, 2);
  assert.equal(a.save("orders", { customerId: "C0001", items, dueDate: "2026-12-20" }).ok, true);
  assert.equal(b.save("orders", { customerId: "C0001", items, dueDate: "2026-12-20" }).ok, true, "C0001 here is Bina, in her own shop");
  assert.equal(a.post({ action: "all" }).orders.length, 1); assert.equal(b.post({ action: "all" }).orders.length, 1);
});

test("suspending, archiving or expiring a shop blocks sign-in and live sessions at once; reactivating restores them", () => {
  const e = makeEnv(), s = e.openShop(); assert.equal(s.post({ action: "all" }).ok, true);
  e.admin({ action: "adminShopSave", shop: { id: s.id, status: "suspended" } });
  assert.equal(s.post({ action: "all" }).error, "shop_suspended"); assert.equal(e.login(s.id, "OWNER-pass-77").error, "shop_suspended");
  assert.equal(e.login(s.id, "WRONG-code-1").error, "wrong_code", "wrong codes learn nothing about the status");
  e.admin({ action: "adminShopSave", shop: { id: s.id, status: "archived" } }); assert.equal(s.post({ action: "all" }).error, "shop_archived");
  e.admin({ action: "adminShopSave", shop: { id: s.id, status: "active", expiresOn: "2020-01-01" } }); assert.equal(s.post({ action: "all" }).error, "shop_expired");
  e.admin({ action: "adminShopSave", shop: { id: s.id, expiresOn: "2999-01-01" } }); assert.equal(s.post({ action: "all" }).ok, true);
  e.admin({ action: "adminShopSave", shop: { id: s.id, expiresOn: "" } }); assert.equal(e.login(s.id, "OWNER-pass-77").ok, true);
  assert.equal(e.admin({ action: "adminShopSave", shop: { id: s.id, status: "deleted" } }).error, "invalid_status");
});

test("feature switches: a disabled feature disappears from reads and refuses writes, right away", () => {
  const e = makeEnv(), s = e.openShop(); s.save("customers", cust());
  assert.equal(s.save("orders", { customerId: "C0001", items, dueDate: "2026-12-20" }).ok, true);
  e.admin({ action: "adminShopSave", shop: { id: s.id, features: { measurements: false } } });
  assert.equal(s.save("measurements", { customerId: "C0001", garment: "Blouse", unit: "in", values: { Bust: 1 } }).error, "feature_off");
  const all = s.post({ action: "all" }); assert.deepEqual(all.measurements, []); assert.equal(all.session.features.measurements, false); assert.equal(all.session.features.orders, true);
  e.admin({ action: "adminShopSave", shop: { id: s.id, features: { orders: false } } });
  const f = s.post({ action: "all" }).session.features; assert.equal(f.orders, false); assert.equal(f.payments, false, "payments cannot run without orders");
  assert.equal(s.save("orders", { customerId: "C0001", items, dueDate: "2026-12-20" }).error, "feature_off"); assert.equal(s.save("payments", { orderId: "O0001", amount: 5, date: "2026-12-05" }).error, "feature_off");
  assert.equal(s.post({ action: "delete", entity: "orders", id: "O0001" }).error, "feature_off");
  assert.deepEqual(s.post({ action: "all" }).orders, []);
  assert.equal(s.save("customers", { name: "Still Works" }).ok, true);
  e.admin({ action: "adminShopSave", shop: { id: s.id, features: { orders: true, measurements: true } } });
  assert.equal(s.post({ action: "all" }).orders.length, 1, "nothing was lost while switched off");
});

test("limits: customers per shop and staff per shop", () => {
  const e = makeEnv(), s = e.openShop({ limits: { maxStaff: 1, maxCustomers: 2 } });
  assert.equal(s.save("customers", { name: "One" }).ok, true); assert.equal(s.save("customers", { name: "Two" }).ok, true);
  assert.equal(s.save("customers", { name: "Three" }).error, "limit_customers"); assert.equal(s.save("customers", { id: "C0001", notes: "edit is fine" }).ok, true);
  assert.equal(s.post({ action: "teamSave", name: "Staff One" }).ok, true); assert.equal(s.post({ action: "teamSave", name: "Staff Two" }).error, "limit_staff");
  assert.equal(e.admin({ action: "adminUserSave", shopId: s.id, name: "Super Added" }).ok, true, "super admin can go over the limit");
  e.admin({ action: "adminShopSave", shop: { id: s.id, limits: { maxStaff: 3, maxCustomers: 0 } } }); assert.equal(s.save("customers", { name: "Three" }).ok, true);
});

test("staff: own code, limited permissions, owner-only areas stay closed", () => {
  const e = makeEnv(), s = e.openShop(); s.save("customers", cust()); const o = s.save("orders", { customerId: "C0001", items, dueDate: "2026-12-20" }).record;
  const t = s.post({ action: "teamSave", name: "Asha Staff", perms: [] }); assert.equal(t.ok, true); assert.equal(t.user.role, "staff");
  const first = e.login(s.id, t.code), set = e.raw({ action: "changeCode", token: first.token, current: t.code, code: "Asha-Pass-55" }), st = (obj) => e.raw({ token: set.token, ...obj });
  assert.equal(first.role, "staff"); assert.equal(st({ action: "all" }).ok, true);
  assert.equal(st({ action: "save", entity: "customers", record: { name: "By Staff" } }).ok, true); assert.equal(st({ action: "save", entity: "orders", record: { id: o.id, status: "Cutting" } }).ok, true);
  assert.equal(st({ action: "save", entity: "payments", record: { orderId: o.id, amount: 5, date: "2026-12-05" } }).error, "not_allowed");
  assert.equal(st({ action: "delete", entity: "orders", id: o.id }).error, "not_allowed"); assert.equal(st({ action: "delete", entity: "customers", id: "C0002" }).error, "not_allowed");
  for (const a of ["team", "teamSave", "teamReset", "teamActive", "saveShop"]) assert.equal(st({ action: a, name: "X", id: "U0001", shop: { name: "Hacked" } }).error, "not_allowed", a);
  assert.equal(st({ action: "adminOverview" }).error, "bad_request");
  s.post({ action: "teamSave", id: t.user.id, name: "Asha Staff", perms: ["payments", "delete"] });
  assert.equal(st({ action: "save", entity: "payments", record: { orderId: o.id, amount: 5, date: "2026-12-05" } }).ok, true); assert.equal(st({ action: "delete", entity: "orders", id: o.id }).ok, true);
  assert.equal(s.post({ action: "teamSave", id: t.user.id, name: "Asha", perms: ["root"] }).error, "invalid_perms");
});

test("team management: reset ends sessions, disable blocks sign-in, owners cannot touch owners, staff switch can be turned off", () => {
  const e = makeEnv(), s = e.openShop(), t = s.post({ action: "teamSave", name: "Asha Staff" }), u = e.login(s.id, t.code), tok = u.token;
  const ownerId = s.post({ action: "team" }).users.find((x) => x.role === "owner").id;
  assert.equal(s.post({ action: "teamReset", id: ownerId }).error, "not_allowed"); assert.equal(s.post({ action: "teamActive", id: ownerId, active: false }).error, "not_allowed");
  assert.equal(s.post({ action: "teamSave", id: ownerId, name: "Renamed" }).error, "not_allowed");
  const r = s.post({ action: "teamReset", id: t.user.id }); assert.equal(r.ok, true); assert.notEqual(r.code, t.code);
  assert.equal(e.raw({ action: "check", token: tok }).error, "invalid_token"); assert.equal(e.login(s.id, t.code).error, "wrong_code"); assert.equal(e.login(s.id, r.code).ok, true);
  const live = e.login(s.id, r.code); s.post({ action: "teamActive", id: t.user.id, active: false });
  assert.equal(e.raw({ action: "check", token: live.token }).error, "user_disabled"); assert.equal(e.login(s.id, r.code).error, "user_disabled");
  s.post({ action: "teamActive", id: t.user.id, active: true }); assert.equal(e.login(s.id, r.code).ok, true);
  assert.equal(s.post({ action: "teamActive", id: ownerId, active: true }).error, "not_allowed");
  assert.equal(s.post({ action: "teamSave", name: "=cmd" }).error, "invalid_name");
  e.admin({ action: "adminShopSave", shop: { id: s.id, features: { staff: false } } });
  assert.equal(s.post({ action: "team" }).error, "feature_off"); assert.equal(s.post({ action: "teamSave", name: "New Staff" }).error, "feature_off");
  assert.equal(e.admin({ action: "adminUsers", shopId: s.id }).users.length, 2);
});

test("two users in one shop can never share a code", () => {
  const e = makeEnv(), s = e.openShop(), a = s.post({ action: "teamSave", name: "Asha Staff" }), b = s.post({ action: "teamSave", name: "Bela Staff" });
  const la = e.login(s.id, a.code), lb = e.login(s.id, b.code);
  assert.equal(e.raw({ action: "changeCode", token: la.token, current: a.code, code: "Shared-Code-1" }).ok, true);
  assert.equal(e.raw({ action: "changeCode", token: lb.token, current: b.code, code: "shared-code-1" }).error, "code_taken");
  assert.equal(e.raw({ action: "changeCode", token: lb.token, current: b.code, code: "OWNER-pass-77" }).error, "code_taken", "cannot take the owner's code either");
});

test("super admin: manage any user, reset owner codes, see users and sheet links, never see codes or hashes", () => {
  const e = makeEnv(), s = e.openShop(), users = e.admin({ action: "adminUsers", shopId: s.id }).users, owner = users[0];
  const rs = e.admin({ action: "adminUserReset", shopId: s.id, id: owner.id }); assert.equal(rs.ok, true);
  assert.equal(s.post({ action: "all" }).error, "invalid_token"); assert.equal(e.login(s.id, rs.code).mustChange, true);
  assert.equal(e.admin({ action: "adminUserActive", shopId: s.id, id: owner.id, active: false }).ok, true); assert.equal(e.login(s.id, rs.code).error, "user_disabled");
  e.admin({ action: "adminUserActive", shopId: s.id, id: owner.id, active: true });
  const second = e.admin({ action: "adminUserSave", shopId: s.id, name: "Co Owner", role: "owner" }); assert.equal(second.user.role, "owner");
  assert.equal(e.admin({ action: "adminUserSave", shopId: "S0099", name: "Ghost" }).error, "not_found"); assert.equal(e.admin({ action: "adminUserSave", shopId: "bad", name: "Ghost" }).error, "invalid_shopId");
  const ov = e.admin({ action: "adminOverview" }); assert.equal(ov.shops.length, 1); assert.match(ov.shops[0].sheetUrl, /^https:\/\/docs\.google\.com\/spreadsheets\/d\/SS2\/edit$/); assert.equal(ov.controlUrl, "https://sheet/SS1");
  assert.equal(ov.shops[0].users, 2); assert.ok(ov.shops[0].lastLoginAt);
  const text = JSON.stringify([ov, e.admin({ action: "adminUsers", shopId: s.id }), e.admin({ action: "adminAudit" })]); assert.ok(!/"hash"|"salt"/.test(text));
});

test("support mode: super admin works inside a shop with every feature, even suspended, and it is audited", () => {
  const e = makeEnv(), s = e.openShop(); e.admin({ action: "adminShopSave", shop: { id: s.id, features: { orders: false, measurements: false }, status: "suspended", limits: { maxCustomers: 1 } } });
  const sup = e.admin({ action: "adminSupport", shopId: s.id }); assert.equal(sup.role, "support"); assert.equal(sup.features.orders, true); assert.equal(sup.mustChange, false);
  const p = (obj) => e.raw({ token: sup.token, ...obj });
  assert.equal(p({ action: "save", entity: "customers", record: { name: "Via Support" } }).ok, true); assert.equal(p({ action: "save", entity: "customers", record: { name: "Two" } }).ok, true);
  assert.equal(p({ action: "save", entity: "orders", record: { customerId: "C0001", items, dueDate: "2026-12-20" } }).ok, true);
  assert.equal(p({ action: "delete", entity: "orders", id: "O0001" }).ok, true);
  assert.equal(p({ action: "teamSave", name: "By Support", role: "owner" }).ok, true);
  assert.equal(p({ action: "changeCode", current: "x", code: "Abcdefg-12" }).error, "not_allowed"); assert.equal(p({ action: "adminOverview" }).error, "bad_request");
  assert.equal(e.admin({ action: "adminSupport", shopId: "S0042" }).error, "not_found");
  assert.ok(e.admin({ action: "adminAudit", shopId: s.id }).rows.some((r) => r.action === "support_open"));
  assert.equal(makeEnv({ SUPER_CODE: "another-super-code" }).raw({ action: "all", token: sup.token }).error, "invalid_token");
});

test("changing SUPER_CODE ends every super and support session", () => {
  const e = makeEnv(), s = e.openShop(), tok = e.superLogin().token, sup = e.admin({ action: "adminSupport", shopId: s.id }).token;
  assert.equal(e.raw({ action: "adminOverview", token: tok }).ok, true); e.P.SUPER_CODE = "a-brand-new-super-code";
  assert.equal(e.raw({ action: "adminOverview", token: tok }).error, "invalid_token"); assert.equal(e.raw({ action: "all", token: sup }).error, "invalid_token");
  assert.equal(e.superLogin("super-secret-code").error, "wrong_code");
});

test("audit trail records who did what, without secrets", () => {
  const e = makeEnv(), s = e.openShop(); s.post({ action: "teamSave", name: "Asha Staff" }); e.admin({ action: "adminShopSave", shop: { id: s.id, status: "suspended" } });
  const rows = e.admin({ action: "adminAudit" }).rows, acts = rows.map((r) => r.action);
  for (const a of ["login", "shop_create", "user_create", "shop_update", "code_change"]) assert.ok(acts.includes(a), a);
  assert.equal(rows[0].action, "shop_update"); assert.match(rows[0].detail, /status=suspended/); assert.equal(rows[0].actor, "super");
  assert.ok(rows.some((r) => r.action === "user_create" && r.actor.startsWith("owner:")));
  assert.ok(!JSON.stringify(rows).match(/OWNER-?pass/i));
  assert.equal(e.admin({ action: "adminAudit", limit: 2 }).rows.length, 2); assert.equal(e.admin({ action: "adminAudit", shopId: "S0009" }).rows.length, 0);
});

test("statistics: super admin refreshes per shop; figures are right and soft-deleted rows are ignored", () => {
  const e = makeEnv(), s = e.openShop(); s.save("customers", cust()); s.save("customers", { name: "Anita Rao" });
  const o1 = s.save("orders", { customerId: "C0001", items, dueDate: "2020-01-01" }).record, o2 = s.save("orders", { customerId: "C0002", items: [{ garment: "Shirt", qty: 1, rate: 1000 }], dueDate: "2999-01-01" }).record;
  const today = new Date().toISOString().slice(0, 10);
  s.save("payments", { orderId: o1.id, amount: 1000, method: "upi", date: today }); s.save("payments", { orderId: o2.id, amount: 400, date: "2001-01-01" });
  s.save("measurements", { customerId: "C0001", garment: "Blouse", unit: "in", values: { Bust: 34 } });
  const r = e.admin({ action: "adminRefreshStats", shopId: s.id }); assert.equal(r.ok, true);
  assert.deepEqual({ ...r.stats, lastActivity: "" }, { customers: 2, measurements: 1, orders: 2, active: 2, overdue: 1, billed: 4901, collected: 1400, collected30: 1000, outstanding: 3501, lastActivity: "" });
  assert.ok(r.stats.lastActivity); assert.equal(e.admin({ action: "adminOverview" }).shops[0].stats.collected, 1400);
  s.post({ action: "delete", entity: "orders", id: o2.id });
  assert.equal(e.admin({ action: "adminRefreshStats", shopId: s.id }).stats.orders, 1);
  assert.equal(e.admin({ action: "adminRefreshStats", shopId: s.id }).stats.collected, 1000, "payments of a deleted order stop counting");
});

test("statistics match the figures the app computes (app/logic.js)", () => {
  const MM = require("../app/logic.js"), e = makeEnv(), s = e.openShop(); s.save("customers", cust()); s.save("customers", { name: "Anita Rao" });
  const today = new Date().toISOString().slice(0, 10), o1 = s.save("orders", { customerId: "C0001", items, dueDate: "2020-01-01" }).record, o2 = s.save("orders", { customerId: "C0002", items, dueDate: "2999-01-01" }).record, o3 = s.save("orders", { customerId: "C0002", items, dueDate: "2999-01-01", status: "Cancelled" }).record;
  s.save("payments", { orderId: o1.id, amount: 1234.5, date: today }); s.save("payments", { orderId: o2.id, amount: 50, date: "2001-01-01" }); s.save("payments", { orderId: o3.id, amount: 70, date: today });
  s.post({ action: "save", entity: "orders", record: { id: o2.id, status: "Delivered" } });
  const db = e.admin({ action: "adminShopData", shopId: s.id }), server = e.admin({ action: "adminRefreshStats", shopId: s.id }).stats, client = MM.shopStats(db, today);
  assert.deepEqual(server, client);
});

test("the feature, permission, status and method lists in Code.gs match app/logic.js", () => {
  const MM = require("../app/logic.js"), e = makeEnv(), get = (n) => vm.runInContext(n, e.ctx);
  assert.deepEqual([...get("FEATURES")], MM.FEATURES.map((f) => f.key)); assert.deepEqual([...get("PERMS")], MM.PERMS.map((p) => p.key));
  assert.deepEqual([...get("STATUSES")], MM.STATUSES); assert.deepEqual([...get("METHODS")], MM.METHODS);
});

test("super admin can read any shop's data for reports", () => {
  const e = makeEnv(), s = e.openShop(); s.save("customers", cust()); e.admin({ action: "adminShopSave", shop: { id: s.id, features: { orders: false } } });
  const d = e.admin({ action: "adminShopData", shopId: s.id }); assert.equal(d.customers.length, 1); assert.equal(d.shopName, "Royal Tailors"); assert.match(d.sheetUrl, /docs\.google\.com/);
  assert.equal(e.admin({ action: "adminShopData", shopId: "S0777" }).error, "not_found");
});

test("older single-shop installs can be migrated with their data and ids intact", () => {
  const e = makeEnv(), old = e.ctx.SpreadsheetApp.create("MeasureMate Data"); e.P.SPREADSHEET_ID = old.getId();
  vm.runInContext("CTX.ssId = " + JSON.stringify(old.getId()) + "; sheetFor_('customers').appendRow(['C0007','Old Customer','','','','','t','t','']); CTX.ssId = '';", e.ctx);
  e.ctx.migrateLegacy();
  const ov = e.admin({ action: "adminOverview" }); assert.equal(ov.shops.length, 1); assert.equal(ov.shops[0].stats.customers, 1);
  const set = e.admin({ action: "adminUserReset", shopId: "S0001", id: e.admin({ action: "adminUsers", shopId: "S0001" }).users[0].id }), l = e.login("S0001", set.code);
  const t = e.raw({ action: "changeCode", token: l.token, current: set.code, code: "Legacy-Owner-9" }).token;
  assert.equal(e.raw({ action: "save", token: t, entity: "customers", record: { name: "New One" } }).record.id, "C0008");
});

test("Reports and User manual are off for every new shop until the super admin switches them on", () => {
  const e = makeEnv(), r = e.createShop(); assert.equal(r.shop.features.reports, false); assert.equal(r.shop.features.manual, false); assert.equal(r.shop.features.orders, true);
  const s = e.openShop({ name: "Second Shop" }); const f = s.post({ action: "all" }).session.features; assert.equal(f.reports, false); assert.equal(f.manual, false);
  e.admin({ action: "adminShopSave", shop: { id: s.id, features: { reports: true } } });
  const g = s.post({ action: "all" }).session.features; assert.equal(g.reports, true); assert.equal(g.manual, false); assert.equal(g.orders, true);
  assert.equal(e.admin({ action: "adminSupport", shopId: s.id }).features.manual, true, "support mode sees everything");
  const old = e.ctx.effFeatures_({ orders: true }); assert.equal(old.reports, false, "shops saved before these switches existed also start with them off");
});
