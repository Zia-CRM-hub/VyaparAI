/**
 * MeasureMate platform backend (Google Apps Script). One script serves many tailoring shops.
 *
 * Deploy it from the platform owner's Google account (vyaparaitraders@gmail.com). It owns:
 *   - "MeasureMate Control": the super admin's sheet with tabs Shops, Users, Audit
 *   - one data sheet per shop ("MeasureMate - <shop> (S0001)") with tabs Customers, Measurements, Orders, Payments, OrderLog, Shop
 * The super admin signs in with SUPER_CODE (Script Property). Shop owners and staff sign in with Shop ID + access code.
 * Access codes are never stored: only a salted HMAC of each code is kept. Setup steps are in backend/SETUP.md.
 */

var CFG = { TOKEN_HOURS: 12, SUPPORT_HOURS: 2, MAX_FAILS: 5, LOCK_SECONDS: 600, MIN_CODE: 8, MIN_SUPER: 10 };
var STATUSES = ["Received", "Cutting", "Stitching", "Trial", "Ready", "Delivered", "Cancelled"];
var METHODS = ["cash", "upi", "card", "bank", "other"];
var FEATURES = ["measurements", "orders", "payments", "whatsapp", "print", "export", "reports", "staff", "manual"];   // keep in step with app/logic.js (a test checks)
var DEFAULT_OFF = { reports: 1, manual: 1 };   // off until the super admin switches them on for a shop
var PERMS = ["payments", "delete", "export"];
var SHOP_STATUS = ["active", "suspended", "archived"];
var ENTITY_FEATURE = { measurements: "measurements", orders: "orders", payments: "payments" };
var ENTITIES = {
  customers:    { sheet: "Customers",    prefix: "C", cols: ["name", "phone", "email", "address", "notes"] },
  measurements: { sheet: "Measurements", prefix: "M", cols: ["customerId", "garment", "version", "unit", "values", "note"], immutable: true },
  orders:       { sheet: "Orders",       prefix: "O", cols: ["customerId", "items", "total", "status", "dueDate", "trialDate", "notes"] },
  payments:     { sheet: "Payments",     prefix: "P", cols: ["orderId", "amount", "method", "date", "note"] },
};
var TAIL = ["createdAt", "updatedAt", "deleted"];
var JSON_COLS = { items: 1, values: 1 };
var NUM_COLS = { total: 1, amount: 1, version: 1 };
var CTL = {
  Shops: ["id", "name", "ownerName", "ownerPhone", "ownerEmail", "status", "expiresOn", "features", "limits", "sheetId", "notes", "stats", "statsAt", "createdAt", "updatedAt"],
  Users: ["id", "shopId", "name", "role", "perms", "salt", "hash", "ver", "mustChange", "active", "createdAt", "updatedAt", "lastLoginAt"],
  Audit: ["at", "actor", "action", "shopId", "detail"],
};
var CTL_JSON = { features: 1, limits: 1, stats: 1, perms: 1 };
var CTX = { ssId: "", open: {} };          // which shop's spreadsheet this request works on (set from the signed token, never from the request body)

// ---------- entry points ----------
function setup() {
  Logger.log("Control sheet: " + ctlSS_().getUrl());
  Logger.log(prop_("SUPER_CODE").length >= CFG.MIN_SUPER ? "SUPER_CODE is set." : "Now add the Script Property SUPER_CODE (at least " + CFG.MIN_SUPER + " characters).");
}
// Run once if you already used the older single-shop MeasureMate: registers that sheet as shop S0001 and logs its owner code.
function migrateLegacy() {
  var id = prop_("SPREADSHEET_ID");
  if (!id) { Logger.log("No older single-shop data found."); return; }
  if (rowsT_("Shops").some(function (s) { return s.sheetId === id; })) { Logger.log("Already migrated."); return; }
  CTX.ssId = id;
  var r = createShop_({ name: "My shop", features: {}, limits: {} }, "super", id);
  Logger.log("Shop " + r.shop.id + " now uses your existing sheet. Owner access code (note it down, shown once): " + r.code);
}
function doGet() { return json_({ ok: true, service: "measuremate" }); }
function doPost(e) {
  try {
    CTX = { ssId: "", open: {} };
    var p = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (p.action === "login") return json_(login_(p));
    var a = auth_(p.token);
    CTX.ssId = a.shop ? a.shop.sheetId : "";
    return json_(route_(a, p));
  } catch (ex) {
    return json_(ex && ex.code ? err_(ex.code) : err_("server_error"));
  }
}
function route_(a, p) {
  var act = String(p.action || "");
  if (act === "check") return session_(a);
  if (a.role === "super") {
    switch (act) {
      case "adminOverview": return adminOverview_();
      case "adminShopSave": return adminShopSave_(p, a);
      case "adminShopData": return adminShopData_(p);
      case "adminRefreshStats": return adminRefreshStats_(p);
      case "adminUsers": return { ok: true, users: teamList_(shopById_(p.shopId).id) };
      case "adminUserSave": return teamSave_(a, shopById_(p.shopId).id, p);
      case "adminUserReset": return teamReset_(a, shopById_(p.shopId).id, p.id);
      case "adminUserActive": return teamActive_(a, shopById_(p.shopId).id, p.id, p.active);
      case "adminSupport": return adminSupport_(p);
      case "adminAudit": return adminAudit_(p);
      default: return err_("bad_request");
    }
  }
  if (a.user && a.user.mustChange === "Y" && act !== "changeCode") return err_("must_change_code");
  switch (act) {
    case "all": return all_(a);
    case "save": return save_(a, p);
    case "delete": return remove_(a, p);
    case "saveShop": return saveShop_(a, p);
    case "changeCode": return changeCode_(a, p);
    case "team": teamGate_(a); return { ok: true, users: teamList_(a.shopId) };
    case "teamSave": return teamSave_(a, a.shopId, p);
    case "teamReset": return teamReset_(a, a.shopId, p.id);
    case "teamActive": return teamActive_(a, a.shopId, p.id, p.active);
    default: return err_("bad_request");
  }
}

// ---------- auth ----------
function login_(p) {
  var sid = String(p.shopId || "").trim().toUpperCase(), key = "fails:" + (sid || "SUPER").slice(0, 24);
  if (locked_(key)) return err_("locked");
  var who = sid ? shopLogin_(sid, normCode_(p.code)) : superLogin_(String(p.code || ""));
  if (who.error) return err_(who.error);
  if (!who.a) { failAdd_(key); return err_(locked_(key) ? "locked" : "wrong_code"); }
  failClear_(key);
  var out = session_(who.a);
  out.token = mint_(who.a.role, who.a.shopId, who.a.userId, who.ver, CFG.TOKEN_HOURS);
  out.exp = expiry_(CFG.TOKEN_HOURS);
  if (who.a.role !== "super") audit_(who.a.role + ":" + who.a.userId, "login", who.a.shopId, "");
  else audit_("super", "login", "", "");
  return out;
}
function superLogin_(code) {
  var sc = prop_("SUPER_CODE");
  if (sc.length < CFG.MIN_SUPER) return { error: "not_configured" };
  if (!safeEq_(code, sc)) return {};
  return { a: { role: "super", shopId: "", userId: "SUPER" }, ver: superVer_() };
}
function shopLogin_(sid, code) {
  if (!prop_("CONTROL_SHEET_ID")) return { error: "not_configured" };
  var shop = findT_("Shops", sid), users = shop ? rowsT_("Users").filter(function (u) { return u.shopId === sid; }) : [], hit = null;
  users.forEach(function (u) { if (!hit && code && safeEq_(u.hash, userHash_(u.salt, code))) hit = u; });
  if (!shop || !hit) return {};
  var bad = shopBlock_(shop); if (bad) return { error: bad };
  if (hit.active !== "Y") return { error: "user_disabled" };
  hit.lastLoginAt = new Date().toISOString(); putT_("Users", hit);
  return { a: ctxFor_(shop, hit), ver: hit.ver };
}
function shopBlock_(shop) {
  if (shop.status !== "active") return "shop_" + shop.status;
  if (shop.expiresOn && shop.expiresOn < new Date().toISOString().slice(0, 10)) return "shop_expired";
  return "";
}
function ctxFor_(shop, user) {
  var owner = user.role === "owner", perms = {}, features = effFeatures_(shop.features);
  PERMS.forEach(function (k) { perms[k] = owner || user.perms.indexOf(k) >= 0; });
  return { role: user.role, shopId: shop.id, userId: user.id, user: user, shop: shop, features: features, perms: perms };
}
function auth_(tok) {
  var raw = String(tok || ""), i = raw.lastIndexOf(".");
  if (i < 1) throw coded_("invalid_token");
  var payload = raw.slice(0, i), f = payload.split("~");          // role ~ shopId ~ userId ~ version ~ expiry
  if (!safeEq_(raw.slice(i + 1), hmac_("tok:" + payload)) || f.length !== 5 || !/^\d+$/.test(f[4]) || Number(f[4]) <= Math.floor(Date.now() / 1000)) throw coded_("invalid_token");
  if (f[0] === "super") { if (!safeEq_(f[3], superVer_())) throw coded_("invalid_token"); return { role: "super", shopId: "", userId: "SUPER", shop: null }; }
  var shop = findT_("Shops", f[1]); if (!shop) throw coded_("invalid_token");
  if (f[0] === "support") {                                          // the super admin working inside a shop: sees every feature, even when suspended
    if (!safeEq_(f[3], superVer_())) throw coded_("invalid_token");
    var all = {}, perms = {}; FEATURES.forEach(function (k) { all[k] = true; }); PERMS.forEach(function (k) { perms[k] = true; });
    return { role: "support", shopId: shop.id, userId: "SUPPORT", user: null, shop: shop, features: all, perms: perms };
  }
  var user = findT_("Users", f[2]);
  if (!user || user.shopId !== f[1] || user.role !== f[0] || String(user.ver) !== f[3]) throw coded_("invalid_token");
  if (user.active !== "Y") throw coded_("user_disabled");
  var bad = shopBlock_(shop); if (bad) throw coded_(bad);
  return ctxFor_(shop, user);
}
function mint_(role, shopId, userId, ver, hours) { var payload = [role, shopId, userId, ver, expiry_(hours)].join("~"); return payload + "." + hmac_("tok:" + payload); }
function expiry_(hours) { return Math.floor(Date.now() / 1000) + 3600 * hours; }
function superVer_() { return hmac_("superver:" + prop_("SUPER_CODE")).slice(0, 12); }
function session_(a) {
  var s = { ok: true, role: a.role, shopId: a.shopId, userId: a.userId };
  if (a.role === "super") return s;
  s.shopName = a.shop.name; s.features = a.features; s.perms = PERMS.filter(function (k) { return a.perms[k]; });
  s.name = a.user ? a.user.name : "Support"; s.mustChange = !!(a.user && a.user.mustChange === "Y");
  return s;
}
function locked_(key) { return (Number(CacheService.getScriptCache().get(key)) || 0) >= CFG.MAX_FAILS; }
function failAdd_(key) { var c = CacheService.getScriptCache(); c.put(key, String((Number(c.get(key)) || 0) + 1), CFG.LOCK_SECONDS); }
function failClear_(key) { CacheService.getScriptCache().remove(key); }
function normCode_(v) { return String(v == null ? "" : v).toUpperCase().replace(/[\s\-]/g, ""); }
function userHash_(salt, code) { return hmac_("code:" + salt + ":" + code); }
function newCode_(shopId) {                                          // 8 characters, no 0/O/1/I/L, always letters and digits, shown as ABCD-EFGH
  var abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", out;
  do {
    var hex = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ""), s = "";
    for (var i = 0; i < 8; i++) s += abc.charAt(parseInt(hex.substr(i * 4, 4), 16) % abc.length);
    out = s;
  } while (!/[A-Z]/.test(out) || !/[2-9]/.test(out) || codeTaken_(shopId, out, ""));
  return out;
}
function showCode_(c) { return c.slice(0, 4) + "-" + c.slice(4); }
function codeTaken_(shopId, code, exceptId) { return rowsT_("Users").some(function (u) { return u.shopId === shopId && u.id !== exceptId && safeEq_(u.hash, userHash_(u.salt, code)); }); }
function setCode_(u, code) { u.salt = Utilities.getUuid().replace(/-/g, ""); u.hash = userHash_(u.salt, code); u.ver = (Number(u.ver) || 0) + 1; }

// ---------- shop data: read ----------
function all_(a) {
  var out = { ok: true, session: session_(a) }, k;
  for (k in ENTITIES) out[k] = ENTITY_FEATURE[k] && !a.features[ENTITY_FEATURE[k]] ? [] : rows_(k, true).map(function (r) { return r.obj; });
  out.shop = shop_();
  out.log = a.features.orders ? readSheet_("OrderLog", ["orderId", "from", "to", "at"]).map(function (r) { return { orderId: r[0], from: r[1], to: r[2], at: r[3] }; }) : [];
  return out;
}
function gate_(a, entity, write, del) {
  var ent = ENTITIES[entity]; if (!ent) throw coded_("bad_entity");
  var ft = ENTITY_FEATURE[entity]; if (ft && !a.features[ft]) throw coded_("feature_off");
  if (write && entity === "payments" && !a.perms.payments) throw coded_("not_allowed");
  if (del && entity !== "payments" && !a.perms["delete"]) throw coded_("not_allowed");
  return ent;
}

// ---------- shop data: write ----------
function save_(a, p) {
  var ent = gate_(a, p.entity, true, false);
  var rec = p.record || {}, lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var sh = sheetFor_(p.entity), now = new Date().toISOString(), id = String(rec.id || ""), obj;
    if (id) {
      if (ent.immutable) return err_("immutable");
      var found = findRow_(sh, id);
      if (!found) return err_("not_found");
      var cur = toObj_(p.entity, found.values), clean = clean_(p.entity, rec, cur);
      obj = merge_(cur, clean); obj.updatedAt = now;
      if (p.entity === "orders" && clean.status && clean.status !== cur.status) logStatus_(id, cur.status, clean.status, now);
      sh.getRange(found.row, 1, 1, headers_(p.entity).length).setValues([toRow_(p.entity, obj)]);
    } else {
      var lim = (a.shop && a.shop.limits && Number(a.shop.limits.maxCustomers)) || 0;
      if (p.entity === "customers" && lim && a.role !== "support" && rows_("customers", true).length >= lim) return err_("limit_customers");
      obj = clean_(p.entity, rec, null);
      if (p.entity === "measurements") obj.version = nextVersion_(obj.customerId, obj.garment);
      obj.id = nextId_(p.entity); obj.createdAt = now; obj.updatedAt = now; obj.deleted = "";
      sh.appendRow(toRow_(p.entity, obj));
      if (p.entity === "orders") logStatus_(obj.id, "", obj.status, now);
    }
    return { ok: true, record: obj };
  } finally { lock.releaseLock(); }
}

function remove_(a, p) {
  gate_(a, p.entity, true, true);
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var sh = sheetFor_(p.entity), found = findRow_(sh, String(p.id || ""));
    if (!found) return err_("not_found");
    if (p.entity === "customers" && rows_("orders", true).some(function (r) { return r.obj.customerId === p.id; })) return err_("has_orders");
    var obj = toObj_(p.entity, found.values); obj.deleted = "Y"; obj.updatedAt = new Date().toISOString();   // soft delete: the row stays in the sheet
    sh.getRange(found.row, 1, 1, headers_(p.entity).length).setValues([toRow_(p.entity, obj)]);
    return { ok: true };
  } finally { lock.releaseLock(); }
}

function saveShop_(a, p) {
  if (a.role === "staff") return err_("not_allowed");
  var s = p.shop || {}, lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var want = { name: 80, phone: 20, address: 200, footer: 200 }, k, rows = [];
    for (k in want) rows.push([k, str_(s[k], want[k], false, "shop_" + k)]);
    var sh = sheetNamed_("Shop", ["key", "value"]), last = sh.getLastRow();
    if (last > 1) sh.getRange(2, 1, last - 1, 2).clearContent();
    sh.getRange(2, 1, rows.length, 2).setValues(rows);
    return { ok: true, shop: shop_() };
  } finally { lock.releaseLock(); }
}

// ---------- team: owner and staff users, access codes ----------
function teamGate_(a) {
  if (a.role === "staff") throw coded_("not_allowed");
  if (a.role === "owner" && !a.features.staff) throw coded_("feature_off");
}
function userPub_(u) { return { id: u.id, name: u.name, role: u.role, perms: u.perms, active: u.active === "Y", mustChange: u.mustChange === "Y", lastLoginAt: u.lastLoginAt, createdAt: u.createdAt }; }
function teamList_(shopId) { return rowsT_("Users").filter(function (u) { return u.shopId === shopId; }).map(userPub_); }
function isSuper_(a) { return a.role === "super" || a.role === "support"; }
function actor_(a) { return a.role === "super" ? "super" : a.role === "support" ? "support" : a.role + ":" + a.userId; }
function perms_(v) {
  if (v == null) return [];
  if (!Array.isArray(v)) bad_("perms");
  var out = []; v.forEach(function (k) { if (PERMS.indexOf(k) < 0) bad_("perms"); if (out.indexOf(k) < 0) out.push(k); });
  return out;
}
function teamSave_(a, shopId, p) {
  if (a.role === "staff") throw coded_("not_allowed");
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var sup = isSuper_(a), now = new Date().toISOString(), name = name_(p.name), u;
    if (p.id) {
      u = findT_("Users", String(p.id));
      if (!u || u.shopId !== shopId) return err_("not_found");
      if (!sup && (!a.features.staff || u.role !== "staff")) return err_("not_allowed");
      u.name = name; u.perms = u.role === "staff" ? perms_(p.perms) : PERMS.slice(); u.updatedAt = now; putT_("Users", u);
      audit_(actor_(a), "user_update", shopId, u.id + " " + u.name);
      return { ok: true, user: userPub_(u) };
    }
    teamGate_(a);
    var role = sup ? oneOf_(p.role || "staff", ["owner", "staff"], "role") : "staff", code = newCode_(shopId);
    if (!sup && role === "staff") {
      var max = Number((a.shop.limits || {}).maxStaff), n = teamList_(shopId).filter(function (x) { return x.role === "staff" && x.active; }).length;
      if (isFinite(max) && n >= max) return err_("limit_staff");
    }
    u = { id: nextIdIn_(ctlSheet_("Users"), "U"), shopId: shopId, name: name, role: role, perms: role === "staff" ? perms_(p.perms) : PERMS.slice(), salt: "", hash: "", ver: 0, mustChange: "Y", active: "Y", createdAt: now, updatedAt: now, lastLoginAt: "" };
    setCode_(u, code); addT_("Users", u);
    audit_(actor_(a), "user_create", shopId, u.id + " " + role + " " + u.name);
    return { ok: true, user: userPub_(u), code: showCode_(code) };
  } finally { lock.releaseLock(); }
}
function teamReset_(a, shopId, id) {
  if (a.role === "staff") throw coded_("not_allowed");
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var u = findT_("Users", String(id || "")), sup = isSuper_(a);
    if (!u || u.shopId !== shopId) return err_("not_found");
    if (!sup && (!a.features.staff || u.role !== "staff")) return err_("not_allowed");
    var code = newCode_(shopId); setCode_(u, code); u.mustChange = "Y"; u.updatedAt = new Date().toISOString(); putT_("Users", u);   // new version number signs the user out everywhere
    audit_(actor_(a), "code_reset", shopId, u.id + " " + u.name);
    return { ok: true, user: userPub_(u), code: showCode_(code) };
  } finally { lock.releaseLock(); }
}
function teamActive_(a, shopId, id, active) {
  if (a.role === "staff") throw coded_("not_allowed");
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var u = findT_("Users", String(id || "")), sup = isSuper_(a), on = active === true || active === "Y";
    if (!u || u.shopId !== shopId) return err_("not_found");
    if (!sup && (!a.features.staff || u.role !== "staff")) return err_("not_allowed");
    if (u.id === a.userId && !on) return err_("not_allowed");
    u.active = on ? "Y" : "N"; u.updatedAt = new Date().toISOString(); putT_("Users", u);
    audit_(actor_(a), on ? "user_enable" : "user_disable", shopId, u.id + " " + u.name);
    return { ok: true, user: userPub_(u) };
  } finally { lock.releaseLock(); }
}
function changeCode_(a, p) {
  if (!a.user) return err_("not_allowed");
  var key = "fails:" + a.shopId, lock = LockService.getScriptLock();
  if (locked_(key)) return err_("locked");
  lock.waitLock(10000);
  try {
    var u = findT_("Users", a.userId), cur = normCode_(p.current), next = normCode_(p.code);
    if (!safeEq_(u.hash, userHash_(u.salt, cur))) { failAdd_(key); return err_("wrong_code"); }
    if (next.length < CFG.MIN_CODE || next.length > 64 || !/[A-Z]/.test(next) || !/\d/.test(next) || next === cur) bad_("code");
    if (codeTaken_(a.shopId, next, u.id)) return err_("code_taken");
    setCode_(u, next); u.mustChange = ""; u.updatedAt = new Date().toISOString(); putT_("Users", u);
    audit_(actor_(a), "code_change", a.shopId, u.id);
    return { ok: true, token: mint_(u.role, u.shopId, u.id, u.ver, CFG.TOKEN_HOURS), exp: expiry_(CFG.TOKEN_HOURS) };
  } finally { lock.releaseLock(); }
}

// ---------- super admin ----------
function shopById_(id) {
  id = String(id || ""); if (!/^S\d{4,}$/.test(id)) bad_("shopId");
  var s = findT_("Shops", id); if (!s) throw coded_("not_found");
  return s;
}
function shopPub_(s, users) {
  var mine = users.filter(function (u) { return u.shopId === s.id; }), last = "";
  mine.forEach(function (u) { if (u.lastLoginAt > last) last = u.lastLoginAt; });
  return { id: s.id, name: s.name, ownerName: s.ownerName, ownerPhone: s.ownerPhone, ownerEmail: s.ownerEmail, status: s.status, expiresOn: s.expiresOn, features: effFeatures_(s.features), limits: limits_(s.limits), notes: s.notes,
    stats: s.stats, statsAt: s.statsAt, createdAt: s.createdAt, sheetUrl: sheetUrl_(s.sheetId), users: mine.length, activeUsers: mine.filter(function (u) { return u.active === "Y"; }).length, lastLoginAt: last };
}
function sheetUrl_(id) { return "https://docs.google.com/spreadsheets/d/" + id + "/edit"; }
function adminOverview_() {
  var users = rowsT_("Users");
  return { ok: true, controlUrl: ctlSS_().getUrl(), shops: rowsT_("Shops").map(function (s) { return shopPub_(s, users); }), now: new Date().toISOString() };
}
function adminShopSave_(p, a) {
  var s = p.shop || {};
  if (!s.id) return createShop_(s, "super");
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var cur = shopById_(s.id), has = function (k) { return Object.prototype.hasOwnProperty.call(s, k); }, changed = [];
    if (has("name")) { cur.name = name_(s.name); changed.push("name"); }
    if (has("ownerName")) { cur.ownerName = str_(s.ownerName, 80, false, "ownerName"); changed.push("owner"); }
    if (has("ownerPhone")) { cur.ownerPhone = phone_(s.ownerPhone); changed.push("phone"); }
    if (has("ownerEmail")) { cur.ownerEmail = email_(s.ownerEmail); changed.push("email"); }
    if (has("status")) { cur.status = oneOf_(s.status, SHOP_STATUS, "status"); changed.push("status=" + cur.status); }
    if (has("expiresOn")) { cur.expiresOn = date_(s.expiresOn, false, "expiresOn"); changed.push("expires=" + (cur.expiresOn || "never")); }
    if (has("features")) { cur.features = features_(s.features); changed.push("features=" + FEATURES.filter(function (k) { return cur.features[k]; }).join(",")); }
    if (has("limits")) { cur.limits = limits_(s.limits); changed.push("limits=" + cur.limits.maxStaff + "/" + cur.limits.maxCustomers); }
    if (has("notes")) { cur.notes = str_(s.notes, 500, false, "notes"); changed.push("notes"); }
    cur.updatedAt = new Date().toISOString(); putT_("Shops", cur);
    audit_("super", "shop_update", cur.id, changed.join("; "));
    return { ok: true, shop: shopPub_(cur, rowsT_("Users")) };
  } finally { lock.releaseLock(); }
}
function createShop_(s, who, existingSheetId) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var now = new Date().toISOString(), name = name_(s.name), id = nextIdIn_(ctlSheet_("Shops"), "S");
    var shop = { id: id, name: name, ownerName: str_(s.ownerName, 80, false, "ownerName"), ownerPhone: phone_(s.ownerPhone), ownerEmail: email_(s.ownerEmail), status: "active", expiresOn: date_(s.expiresOn, false, "expiresOn"),
      features: features_(s.features), limits: limits_(s.limits), sheetId: existingSheetId || "", notes: str_(s.notes, 500, false, "notes"), stats: {}, statsAt: "", createdAt: now, updatedAt: now };
    if (!shop.sheetId) shop.sheetId = SpreadsheetApp.create("MeasureMate - " + name + " (" + id + ")").getId();
    CTX.ssId = shop.sheetId;
    for (var k in ENTITIES) sheetFor_(k);
    sheetNamed_("OrderLog", ["orderId", "from", "to", "at"]);
    var sh = sheetNamed_("Shop", ["key", "value"]);
    if (sh.getLastRow() < 2) sh.getRange(2, 1, 4, 2).setValues([["name", name], ["phone", shop.ownerPhone], ["address", ""], ["footer", "Thank you for your order"]]);
    shop.stats = stats_(); shop.statsAt = now;
    addT_("Shops", shop);
    var code = newCode_(id), owner = { id: nextIdIn_(ctlSheet_("Users"), "U"), shopId: id, name: shop.ownerName || "Owner", role: "owner", perms: PERMS.slice(), salt: "", hash: "", ver: 0, mustChange: "Y", active: "Y", createdAt: now, updatedAt: now, lastLoginAt: "" };
    setCode_(owner, code); addT_("Users", owner);
    audit_(who, "shop_create", id, name);
    return { ok: true, shop: shopPub_(shop, [owner]), owner: userPub_(owner), code: showCode_(code) };
  } finally { lock.releaseLock(); }
}
function withShop_(shop, fn) { var prev = CTX.ssId; CTX.ssId = shop.sheetId; try { return fn(); } finally { CTX.ssId = prev; } }
function adminShopData_(p) {
  var shop = shopById_(p.shopId), a = { features: effFeatures_({}), perms: {} };
  PERMS.forEach(function (k) { a.perms[k] = true; });
  var d = withShop_(shop, function () { var out = all_({ features: a.features, perms: a.perms, role: "support", shopId: shop.id, userId: "SUPER", shop: shop, user: null }); delete out.session; return out; });
  d.shopId = shop.id; d.shopName = shop.name; d.sheetUrl = sheetUrl_(shop.sheetId);
  return d;
}
function adminRefreshStats_(p) {
  var shop = shopById_(p.shopId), now = new Date().toISOString();
  shop.stats = withShop_(shop, function () { return stats_(); }); shop.statsAt = now; putT_("Shops", shop);
  return { ok: true, shopId: shop.id, stats: shop.stats, statsAt: now };
}
function adminSupport_(p) {                                          // super admin works inside a shop for 2 hours; every use is audited
  var shop = shopById_(p.shopId), token = mint_("support", shop.id, "SUPPORT", superVer_(), CFG.SUPPORT_HOURS);
  audit_("super", "support_open", shop.id, shop.name);
  var s = session_(auth_(token)); s.token = token; s.exp = expiry_(CFG.SUPPORT_HOURS);
  return s;
}
function adminAudit_(p) {
  var n = Math.min(Math.max(Number(p.limit) || 100, 1), 500), sid = String(p.shopId || ""), rows = rowsT_("Audit");
  if (sid) rows = rows.filter(function (r) { return r.shopId === sid; });
  return { ok: true, rows: rows.slice(-n).reverse().map(function (r) { return { at: r.at, actor: r.actor, action: r.action, shopId: r.shopId, detail: r.detail }; }) };
}
function audit_(actor, action, shopId, detail) {
  addT_("Audit", { at: new Date().toISOString(), actor: actor, action: action, shopId: shopId || "", detail: String(detail || "").slice(0, 300) });
}

// ---------- features, limits, statistics ----------
function effFeatures_(f) {
  var o = {}; f = f || {};
  FEATURES.forEach(function (k) { o[k] = f[k] === undefined ? !DEFAULT_OFF[k] : f[k] === true; });
  o.payments = o.payments && o.orders;
  return o;
}
function features_(v) {
  if (v == null) return effFeatures_({});
  if (typeof v !== "object" || Array.isArray(v)) bad_("features");
  var o = {}; FEATURES.forEach(function (k) { if (v[k] !== undefined) { if (typeof v[k] !== "boolean") bad_("features"); o[k] = v[k]; } });
  return effFeatures_(o);
}
function limits_(v) {
  v = v || {}; if (typeof v !== "object" || Array.isArray(v)) bad_("limits");
  var staff = v.maxStaff === undefined ? 3 : Number(v.maxStaff), cust = v.maxCustomers === undefined ? 0 : Number(v.maxCustomers);
  if (!(staff >= 0 && staff <= 50) || staff !== Math.floor(staff) || !(cust >= 0 && cust <= 1000000) || cust !== Math.floor(cust)) bad_("limits");
  return { maxStaff: staff, maxCustomers: cust };
}
// Same figures as MM.shopStats in app/logic.js (a test compares them).
function stats_(today) {
  today = today || new Date().toISOString().slice(0, 10);
  var cu = rows_("customers", true), ms = rows_("measurements", true), os = rows_("orders", true), ps = rows_("payments", true), ids = {}, paidBy = {};
  var cutD = new Date(today + "T00:00:00Z"); cutD.setUTCDate(cutD.getUTCDate() - 29); var cut = cutD.toISOString().slice(0, 10);
  os.forEach(function (r) { ids[r.obj.id] = 1; });
  var pays = ps.filter(function (r) { return ids[r.obj.orderId]; }).map(function (r) { return r.obj; });
  pays.forEach(function (x) { paidBy[x.orderId] = (paidBy[x.orderId] || 0) + x.amount; });
  var out = { customers: cu.length, measurements: ms.length, orders: os.length, active: 0, overdue: 0, billed: 0, collected: 0, collected30: 0, outstanding: 0, lastActivity: "" };
  os.forEach(function (r) {
    var o = r.obj, active = o.status !== "Delivered" && o.status !== "Cancelled";
    if (active) { out.active++; if (o.dueDate && o.dueDate < today) out.overdue++; }
    if (o.status !== "Cancelled") { out.billed += o.total; out.outstanding += Math.max(0, round2_(o.total - (paidBy[o.id] || 0))); }
  });
  pays.forEach(function (x) { out.collected += x.amount; if (x.date >= cut && x.date <= today) out.collected30 += x.amount; });
  [cu, ms, os, ps].forEach(function (list) { list.forEach(function (r) { var t = r.obj.updatedAt || r.obj.createdAt || ""; if (t > out.lastActivity) out.lastActivity = t; }); });
  ["billed", "collected", "collected30", "outstanding"].forEach(function (k) { out[k] = round2_(out[k]); });
  return out;
}

// ---------- validation ----------
function clean_(entity, rec, cur) {
  var o = {}, has = function (k) { return Object.prototype.hasOwnProperty.call(rec, k); }, req = !cur;
  if (entity === "customers") {
    if (req || has("name")) o.name = name_(rec.name);
    if (req || has("phone")) o.phone = phone_(rec.phone);
    if (has("email")) o.email = email_(rec.email); else if (req) o.email = "";
    if (has("address")) o.address = str_(rec.address, 200, false, "address"); else if (req) o.address = "";
    if (has("notes")) o.notes = str_(rec.notes, 500, false, "notes"); else if (req) o.notes = "";
  } else if (entity === "measurements") {
    o.customerId = ref_("customers", rec.customerId, "customerId");
    o.garment = str_(rec.garment, 40, true, "garment");
    o.unit = oneOf_(rec.unit, ["cm", "in"], "unit");
    o.values = values_(rec.values);
    o.note = str_(rec.note, 300, false, "note");
  } else if (entity === "orders") {
    if (req || has("customerId")) o.customerId = ref_("customers", rec.customerId, "customerId");
    if (req || has("items")) { o.items = items_(rec.items); o.total = round2_(o.items.reduce(function (s, i) { return s + i.qty * i.rate; }, 0)); }
    if (req || has("status")) o.status = oneOf_(rec.status || "Received", STATUSES, "status");
    if (req || has("dueDate")) o.dueDate = date_(rec.dueDate, true, "dueDate");
    if (has("trialDate")) o.trialDate = date_(rec.trialDate, false, "trialDate"); else if (req) o.trialDate = "";
    if (has("notes")) o.notes = str_(rec.notes, 500, false, "notes"); else if (req) o.notes = "";
  } else if (entity === "payments") {
    if (req) o.orderId = ref_("orders", rec.orderId, "orderId");
    o.amount = num_(rec.amount, 0.01, 10000000, "amount");
    o.method = oneOf_(rec.method || "cash", METHODS, "method");
    o.date = date_(rec.date, true, "date");
    o.note = str_(rec.note, 200, false, "note");
  }
  return o;
}
function bad_(field) { var e = new Error("invalid_" + field); e.code = "invalid_" + field; throw e; }
function coded_(code) { var e = new Error(code); e.code = code; return e; }
function str_(v, max, required, field) { var s = String(v == null ? "" : v).replace(/\s+/g, " ").trim(); if (required && !s) bad_(field); if (s.length > max) bad_(field); return s; }
function name_(v) { var s = str_(v, 80, true, "name"); if (!/^[A-Za-zÀ-ɏऀ-ॿ0-9][A-Za-zÀ-ɏऀ-ॿ0-9 .'\-&]{0,79}$/.test(s)) bad_("name"); return s; }
function phone_(v) { var d = String(v || "").replace(/[\s\-()]/g, ""); if (!d) return ""; if (/^\+?91\d{10}$/.test(d)) d = d.replace(/^\+?91/, ""); else if (/^0\d{10}$/.test(d)) d = d.slice(1); if (!/^[6-9]\d{9}$/.test(d)) bad_("phone"); return "+91" + d; }
function email_(v) { var s = str_(v, 80, false, "email"); if (s && !/^[^\s@=+]+@[^\s@]+\.[^\s@]+$/.test(s)) bad_("email"); return s; }
function oneOf_(v, list, field) { if (list.indexOf(v) < 0) bad_(field); return v; }
function num_(v, min, max, field) { var n = Number(v); if (!isFinite(n) || n < min || n > max) bad_(field); return round2_(n); }
function round2_(n) { return Math.round(n * 100) / 100; }
function date_(v, required, field) {
  var s = String(v || ""); if (!s) { if (required) bad_(field); return ""; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) bad_(field);
  var d = new Date(s + "T00:00:00Z"); if (isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) bad_(field);
  return s;
}
function ref_(entity, id, field) {
  id = String(id || ""); if (!/^[A-Z]\d{4,}$/.test(id)) bad_(field);
  if (!rows_(entity, true).some(function (r) { return r.obj.id === id; })) bad_(field);
  return id;
}
function values_(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) bad_("values");
  var out = {}, n = 0, k;
  for (k in v) {
    if (v[k] === "" || v[k] == null) continue;
    if (!/^[A-Za-z0-9 .\/()\-]{1,30}$/.test(k) || ++n > 40) bad_("values");
    var x = Number(v[k]); if (!isFinite(x) || x < 0 || x > 500) bad_("values");
    out[k] = round2_(x);
  }
  if (!n) bad_("values");
  return out;
}
function items_(v) {
  if (!Array.isArray(v) || v.length < 1 || v.length > 20) bad_("items");
  return v.map(function (i) {
    var qty = Number(i.qty), mid = String(i.measurementId || "");
    if (!(qty >= 1 && qty <= 99) || qty !== Math.floor(qty)) bad_("items");
    if (mid && !/^M\d{4,}$/.test(mid)) bad_("items");
    return { garment: str_(i.garment, 40, true, "items"), qty: qty, rate: num_(i.rate, 0, 1000000, "items"), measurementId: mid };
  });
}

// ---------- sheets ----------
function open_(id) { return CTX.open[id] || (CTX.open[id] = SpreadsheetApp.openById(id)); }
function ctlSS_() {
  var id = prop_("CONTROL_SHEET_ID");
  if (id) return open_(id);
  var ss = SpreadsheetApp.create("MeasureMate Control");
  PropertiesService.getScriptProperties().setProperty("CONTROL_SHEET_ID", ss.getId());
  CTX.open[ss.getId()] = ss;
  return ss;
}
function shopSS_() { if (!CTX.ssId) throw coded_("server_error"); return open_(CTX.ssId); }
function sheetIn_(ss, name, headers) {
  var sh = ss.getSheetByName(name);
  if (!sh) {
    var first = ss.getSheets()[0];
    if (first && first.getName() === "Sheet1" && first.getLastRow() === 0) { sh = first; sh.setName(name); } else sh = ss.insertSheet(name);
  }
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers); sh.setFrozenRows(1); sh.getRange(1, 1, 1, headers.length).setFontWeight("bold");
    sh.getRange("A:Z").setNumberFormat("@");                  // plain text: nothing typed by a user can run as a spreadsheet formula
  }
  return sh;
}
function sheetNamed_(name, headers) { return sheetIn_(shopSS_(), name, headers); }
function ctlSheet_(t) { return sheetIn_(ctlSS_(), t, CTL[t]); }
function headers_(entity) { return ["id"].concat(ENTITIES[entity].cols, TAIL); }
function sheetFor_(entity) { return sheetNamed_(ENTITIES[entity].sheet, headers_(entity)); }
function readSheet_(name, headers) { var v = sheetNamed_(name, headers).getDataRange().getValues(); return v.slice(1); }
function findRow_(sh, id) { var v = sh.getDataRange().getValues(); for (var i = 1; i < v.length; i++) if (String(v[i][0]) === id) return { row: i + 1, values: v[i] }; return null; }
function toObj_(entity, row) {
  var h = headers_(entity), o = {};
  for (var i = 0; i < h.length; i++) {
    var v = row[i] == null ? "" : row[i];
    if (JSON_COLS[h[i]]) { try { o[h[i]] = JSON.parse(v); } catch (e) { o[h[i]] = h[i] === "items" ? [] : {}; } }
    else if (NUM_COLS[h[i]]) o[h[i]] = Number(v) || 0;
    else o[h[i]] = String(v);
  }
  return o;
}
function toRow_(entity, obj) { return headers_(entity).map(function (h) { var v = obj[h]; return JSON_COLS[h] ? JSON.stringify(v == null ? (h === "items" ? [] : {}) : v) : (v == null ? "" : v); }); }
function merge_(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in b) o[k] = b[k]; return o; }
function rows_(entity, liveOnly) {
  var sh = sheetFor_(entity), v = sh.getDataRange().getValues(), out = [];
  for (var i = 1; i < v.length; i++) { var obj = toObj_(entity, v[i]); if (liveOnly && obj.deleted === "Y") continue; out.push({ row: i + 1, obj: obj }); }
  return out;
}
function nextVersion_(customerId, garment) {
  var max = 0; rows_("measurements", false).forEach(function (r) { if (r.obj.customerId === customerId && r.obj.garment === garment && r.obj.version > max) max = r.obj.version; });
  return max + 1;
}
// Next id = highest number in column A + 1 (rows are only ever soft-deleted, so ids never repeat). Callers hold the script lock.
function nextIdIn_(sh, prefix) {
  var v = sh.getDataRange().getValues(), max = 0;
  for (var i = 1; i < v.length; i++) { var n = parseInt(String(v[i][0]).slice(1), 10); if (n > max) max = n; }
  n = max + 1; return prefix + (n < 10000 ? ("0000" + n).slice(-4) : String(n));
}
function nextId_(entity) { return nextIdIn_(sheetFor_(entity), ENTITIES[entity].prefix); }
function logStatus_(orderId, from, to, at) { sheetNamed_("OrderLog", ["orderId", "from", "to", "at"]).appendRow([orderId, from, to, at]); }
function shop_() {
  var o = { name: "", phone: "", address: "", footer: "" };
  readSheet_("Shop", ["key", "value"]).forEach(function (r) { if (r[0] in o) o[r[0]] = String(r[1]); });
  return o;
}

// ---------- control tables (Shops, Users, Audit) ----------
function tObj_(t, row) {
  var h = CTL[t], o = {};
  for (var i = 0; i < h.length; i++) {
    var v = row[i] == null ? "" : row[i];
    if (CTL_JSON[h[i]]) { try { o[h[i]] = JSON.parse(v); } catch (e) { o[h[i]] = h[i] === "perms" ? [] : {}; } }
    else o[h[i]] = String(v);
  }
  return o;
}
function tRow_(t, obj) { return CTL[t].map(function (h) { var v = obj[h]; return CTL_JSON[h] ? JSON.stringify(v == null ? (h === "perms" ? [] : {}) : v) : (v == null ? "" : String(v)); }); }
function rowsT_(t) { var v = ctlSheet_(t).getDataRange().getValues(), out = []; for (var i = 1; i < v.length; i++) out.push(tObj_(t, v[i])); return out; }
function findT_(t, id) { var v = ctlSheet_(t).getDataRange().getValues(); for (var i = 1; i < v.length; i++) if (String(v[i][0]) === id) return tObj_(t, v[i]); return null; }
function putT_(t, obj) {
  var sh = ctlSheet_(t), v = sh.getDataRange().getValues();
  for (var i = 1; i < v.length; i++) if (String(v[i][0]) === obj.id) { sh.getRange(i + 1, 1, 1, CTL[t].length).setValues([tRow_(t, obj)]); return; }
  throw coded_("not_found");
}
function addT_(t, obj) { ctlSheet_(t).appendRow(tRow_(t, obj)); }

// ---------- helpers ----------
function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k) || ""; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function err_(code) { return { ok: false, error: code }; }
function secret_() {
  var s = prop_("HMAC_SECRET");
  if (!s) { s = (Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ""); PropertiesService.getScriptProperties().setProperty("HMAC_SECRET", s); }
  return s;
}
function hmac_(msg) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(msg, secret_())); }
function safeEq_(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
