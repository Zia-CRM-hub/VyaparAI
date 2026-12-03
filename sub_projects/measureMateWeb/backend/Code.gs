/**
 * MeasureMate backend (Google Apps Script): stores a tailoring shop's records in Google Sheets.
 *
 * Deploy it from the vyaparaitraders@gmail.com account. It creates and owns the spreadsheet "MeasureMate Data"
 * with tabs: Customers, Measurements, Orders, Payments, OrderLog, Shop.
 * Access is protected by a shop passcode (Script Property PASSCODE). Every call after login needs a signed token.
 * Setup steps are in backend/SETUP.md.
 */

var CFG = { TOKEN_HOURS: 12, MAX_FAILS: 5, LOCK_SECONDS: 600 };
var STATUSES = ["Received", "Cutting", "Stitching", "Trial", "Ready", "Delivered", "Cancelled"];
var METHODS = ["cash", "upi", "card", "bank", "other"];
var ENTITIES = {
  customers:    { sheet: "Customers",    prefix: "C", cols: ["name", "phone", "email", "address", "notes"] },
  measurements: { sheet: "Measurements", prefix: "M", cols: ["customerId", "garment", "version", "unit", "values", "note"], immutable: true },
  orders:       { sheet: "Orders",       prefix: "O", cols: ["customerId", "items", "total", "status", "dueDate", "trialDate", "notes"] },
  payments:     { sheet: "Payments",     prefix: "P", cols: ["orderId", "amount", "method", "date", "note"] },
};
var TAIL = ["createdAt", "updatedAt", "deleted"];
var JSON_COLS = { items: 1, values: 1 };
var NUM_COLS = { total: 1, amount: 1, version: 1 };

// ---------- entry points ----------
function setup() { Logger.log("Data sheet: " + ss_().getUrl()); }
function doGet() { return json_({ ok: true, service: "measuremate" }); }
function doPost(e) {
  try {
    var p = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (p.action === "login") return json_(login_(p));
    if (!readToken_(p.token)) return json_(err_("invalid_token"));
    switch (p.action) {
      case "all": return json_(all_());
      case "save": return json_(save_(p));
      case "delete": return json_(remove_(p));
      case "saveShop": return json_(saveShop_(p));
      case "check": return json_({ ok: true });
      default: return json_(err_("bad_request"));
    }
  } catch (ex) {
    return json_(ex && ex.code ? err_(ex.code) : err_("server_error"));
  }
}

// ---------- auth ----------
function login_(p) {
  var pass = prop_("PASSCODE");
  if (pass.length < 6) return err_("not_configured");
  var c = CacheService.getScriptCache(), fails = Number(c.get("fails")) || 0;
  if (fails >= CFG.MAX_FAILS) return err_("locked");
  if (!safeEq_(String(p.passcode || ""), pass)) { c.put("fails", String(fails + 1), CFG.LOCK_SECONDS); return err_(fails + 1 >= CFG.MAX_FAILS ? "locked" : "wrong_passcode"); }
  c.remove("fails");
  var exp = Math.floor(Date.now() / 1000) + 3600 * CFG.TOKEN_HOURS;
  return { ok: true, exp: exp, token: exp + "." + hmac_("mm:" + exp) };
}
function readToken_(tok) {
  var parts = String(tok || "").split(".");
  if (parts.length !== 2 || !/^\d+$/.test(parts[0])) return false;
  return Number(parts[0]) > Math.floor(Date.now() / 1000) && safeEq_(parts[1], hmac_("mm:" + parts[0]));
}

// ---------- read ----------
function all_() {
  var out = { ok: true }, k;
  for (k in ENTITIES) out[k] = rows_(k, true).map(function (r) { return r.obj; });
  out.shop = shop_();
  out.log = readSheet_("OrderLog", ["orderId", "from", "to", "at"]).map(function (r) { return { orderId: r[0], from: r[1], to: r[2], at: r[3] }; });
  return out;
}

// ---------- write ----------
function save_(p) {
  var ent = ENTITIES[p.entity];
  if (!ent) return err_("bad_entity");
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
      obj = clean_(p.entity, rec, null);
      if (p.entity === "measurements") obj.version = nextVersion_(obj.customerId, obj.garment);
      obj.id = nextId_(ent.prefix); obj.createdAt = now; obj.updatedAt = now; obj.deleted = "";
      sh.appendRow(toRow_(p.entity, obj));
      if (p.entity === "orders") logStatus_(obj.id, "", obj.status, now);
    }
    return { ok: true, record: obj };
  } finally { lock.releaseLock(); }
}

function remove_(p) {
  var ent = ENTITIES[p.entity];
  if (!ent) return err_("bad_entity");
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

function saveShop_(p) {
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
function ss_() {
  var id = prop_("SPREADSHEET_ID");
  if (id) return SpreadsheetApp.openById(id);
  var ss = SpreadsheetApp.create("MeasureMate Data");
  PropertiesService.getScriptProperties().setProperty("SPREADSHEET_ID", ss.getId());
  return ss;
}
function headers_(entity) { return ["id"].concat(ENTITIES[entity].cols, TAIL); }
function sheetNamed_(name, headers) {
  var ss = ss_(), sh = ss.getSheetByName(name);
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
function nextId_(prefix) {
  var props = PropertiesService.getScriptProperties(), key = "seq_" + prefix, n = (Number(props.getProperty(key)) || 0) + 1;
  props.setProperty(key, String(n)); return prefix + (n < 10000 ? ("0000" + n).slice(-4) : String(n));
}
function logStatus_(orderId, from, to, at) { sheetNamed_("OrderLog", ["orderId", "from", "to", "at"]).appendRow([orderId, from, to, at]); }
function shop_() {
  var o = { name: "", phone: "", address: "", footer: "" };
  readSheet_("Shop", ["key", "value"]).forEach(function (r) { if (r[0] in o) o[r[0]] = String(r[1]); });
  return o;
}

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
