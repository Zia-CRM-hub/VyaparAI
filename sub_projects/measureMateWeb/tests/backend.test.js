// Runs backend/Code.gs (Google Apps Script) in Node against an in-memory stand-in for Google Sheets.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), vm = require("vm"), nodeCrypto = require("crypto");
const code = fs.readFileSync(path.join(__dirname, "..", "backend", "Code.gs"), "utf8");

function makeEnv(props = { PASSCODE: "shop-secret-9" }) {
  const P = { ...props }, cache = new Map(), sheets = new Map();
  const mkSheet = (name) => {
    const sh = { name, data: [], fmt: [],
      getName: () => sh.name, setName: (n) => { sheets.delete(sh.name); sh.name = n; sheets.set(n, sh); },
      getLastRow: () => sh.data.length, appendRow: (r) => sh.data.push(r.slice()), setFrozenRows() {},
      getDataRange: () => ({ getValues: () => sh.data.map((r) => r.slice()) }),
      getRange: (a, b, c, d) => {
        if (typeof a === "string") return { setNumberFormat: (f) => sh.fmt.push(f), setFontWeight() {} };
        return { setFontWeight() {}, setNumberFormat() {},
          getValues: () => sh.data.slice(a - 1, a - 1 + c).map((r) => r.slice(b - 1, b - 1 + d)),
          setValues: (v) => { v.forEach((row, i) => { const r = (sh.data[a - 1 + i] = sh.data[a - 1 + i] || []); row.forEach((x, j) => { r[b - 1 + j] = x; }); }); },
          clearContent: () => { for (let i = 0; i < c; i++) for (let j = 0; j < d; j++) if (sh.data[a - 1 + i]) sh.data[a - 1 + i][b - 1 + j] = ""; } };
      } };
    sheets.set(name, sh); return sh;
  };
  mkSheet("Sheet1");
  const ss = { getUrl: () => "https://sheet", getId: () => "SID", getSheetByName: (n) => sheets.get(n) || null, getSheets: () => [...sheets.values()], insertSheet: (n) => mkSheet(n) };
  const ctx = {
    console, Date, Math, JSON, Number, String, Array, Object, isFinite, parseInt, Error, Logger: { log() {} },
    Utilities: { getUuid: () => nodeCrypto.randomUUID(), computeHmacSha256Signature: (m, k) => [...nodeCrypto.createHmac("sha256", k).update(m).digest()], base64EncodeWebSafe: (b) => Buffer.from(b).toString("base64url") },
    CacheService: { getScriptCache: () => ({ get: (k) => (cache.has(k) ? cache.get(k) : null), put: (k, v) => cache.set(k, v), remove: (k) => cache.delete(k) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in P ? P[k] : null), setProperty: (k, v) => { P[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    SpreadsheetApp: { openById: () => ss, create: () => ss },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (t) => ({ text: t, setMimeType() { return this; } }) },
  };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  const raw = (obj) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(obj) } }).text);
  const e = { ctx, sheets, raw, P };
  e.login = (passcode = "shop-secret-9") => raw({ action: "login", passcode });
  e.token = e.login().token;
  e.post = (obj) => raw({ token: e.token, ...obj });
  e.save = (entity, record) => e.post({ action: "save", entity, record });
  return e;
}
const cust = (extra = {}) => ({ name: "Priya Nair", phone: "98765 43210", ...extra });
const items = [{ garment: "Blouse", qty: 2, rate: 450.5 }, { garment: "Lehenga", qty: 1, rate: 3000 }];

test("login: right passcode gives a token, wrong ones lock out after 5", () => {
  const e = makeEnv(); assert.equal(e.login().ok, true);
  for (let i = 0; i < 4; i++) assert.equal(e.login("nope").error, "wrong_passcode");
  assert.equal(e.login("nope").error, "locked"); assert.equal(e.login().error, "locked");
});
test("login refuses to run until a passcode of 6+ characters is set", () => {
  assert.equal(makeEnv.call(null, {}).raw({ action: "login", passcode: "x" }).error, "not_configured");
  assert.equal(makeEnv({ PASSCODE: "123" }).raw({ action: "login", passcode: "123" }).error, "not_configured");
});
test("every data call needs a valid token", () => {
  const e = makeEnv();
  for (const a of ["all", "save", "delete", "saveShop"]) { assert.equal(e.raw({ action: a }).error, "invalid_token"); assert.equal(e.raw({ action: a, token: "1.abc" }).error, "invalid_token"); }
  assert.equal(e.raw({ action: "all", token: e.token.replace(/.$/, (c) => (c === "A" ? "B" : "A")) }).error, "invalid_token");
  assert.equal(e.raw({ action: "all", token: "1.x" }).error, "invalid_token");
});
test("customers: create, validate, update, list", () => {
  const e = makeEnv(), r = e.save("customers", cust());
  assert.equal(r.ok, true); assert.equal(r.record.id, "C0001"); assert.equal(r.record.phone, "+919876543210");
  assert.equal(e.save("customers", cust({ name: "=HYPERLINK(1)" })).error, "invalid_name");
  assert.equal(e.save("customers", cust({ name: "" })).error, "invalid_name");
  assert.equal(e.save("customers", cust({ phone: "12345" })).error, "invalid_phone");
  assert.equal(e.save("customers", cust({ email: "a b" })).error, "invalid_email");
  assert.equal(e.save("customers", { name: "No Phone" }).ok, true);
  const u = e.save("customers", { id: "C0001", notes: "Prefers silk" }); assert.equal(u.record.notes, "Prefers silk"); assert.equal(u.record.name, "Priya Nair");
  const all = e.post({ action: "all" }); assert.equal(all.customers.length, 2);
  assert.equal(e.save("customers", { id: "C9999", notes: "x" }).error, "not_found");
});
test("measurements are versioned and immutable", () => {
  const e = makeEnv(); e.save("customers", cust());
  const m1 = e.save("measurements", { customerId: "C0001", garment: "Blouse", unit: "in", values: { Bust: 34, Waist: "28.5", Empty: "" } });
  assert.equal(m1.record.version, 1); assert.deepEqual(m1.record.values, { Bust: 34, Waist: 28.5 });
  assert.equal(e.save("measurements", { customerId: "C0001", garment: "Blouse", unit: "in", values: { Bust: 35 } }).record.version, 2);
  assert.equal(e.save("measurements", { customerId: "C0001", garment: "Kurta", unit: "cm", values: { Chest: 96 } }).record.version, 1);
  assert.equal(e.save("measurements", { id: m1.record.id, values: { Bust: 1 } }).error, "immutable");
  assert.equal(e.save("measurements", { customerId: "C0009", garment: "Blouse", unit: "in", values: { Bust: 1 } }).error, "invalid_customerId");
  assert.equal(e.save("measurements", { customerId: "C0001", garment: "Blouse", unit: "yd", values: { Bust: 1 } }).error, "invalid_unit");
  assert.equal(e.save("measurements", { customerId: "C0001", garment: "Blouse", unit: "in", values: { Bust: -1 } }).error, "invalid_values");
  assert.equal(e.save("measurements", { customerId: "C0001", garment: "Blouse", unit: "in", values: {} }).error, "invalid_values");
  assert.equal(e.save("measurements", { customerId: "C0001", garment: "Blouse", unit: "in", values: { "=cmd": 5 } }).error, "invalid_values");
});
test("orders: total is computed on the server, status changes are logged", () => {
  const e = makeEnv(); e.save("customers", cust());
  const o = e.save("orders", { customerId: "C0001", items, dueDate: "2026-12-20", total: 1 });
  assert.equal(o.ok, true); assert.equal(o.record.total, 3901); assert.equal(o.record.status, "Received");
  assert.equal(e.save("orders", { id: o.record.id, status: "Stitching" }).record.status, "Stitching");
  assert.equal(e.save("orders", { id: o.record.id, status: "Flying" }).error, "invalid_status");
  const log = e.post({ action: "all" }).log; assert.deepEqual(log.map((l) => [l.from, l.to]), [["", "Received"], ["Received", "Stitching"]]);
  const u = e.save("orders", { id: o.record.id, items: [{ garment: "Shirt", qty: 3, rate: 100 }] }); assert.equal(u.record.total, 300);
  assert.equal(e.save("orders", { customerId: "C0001", items: [], dueDate: "2026-12-20" }).error, "invalid_items");
  assert.equal(e.save("orders", { customerId: "C0001", items: [{ garment: "Shirt", qty: 0, rate: 5 }], dueDate: "2026-12-20" }).error, "invalid_items");
  assert.equal(e.save("orders", { customerId: "C0001", items, dueDate: "2026-02-30" }).error, "invalid_dueDate");
  assert.equal(e.save("orders", { customerId: "C0001", items, dueDate: "tomorrow" }).error, "invalid_dueDate");
  assert.equal(e.save("orders", { customerId: "C0099", items, dueDate: "2026-12-20" }).error, "invalid_customerId");
});
test("payments need a real order and a positive amount", () => {
  const e = makeEnv(); e.save("customers", cust()); const o = e.save("orders", { customerId: "C0001", items, dueDate: "2026-12-20" }).record;
  const p = e.save("payments", { orderId: o.id, amount: 1000, method: "upi", date: "2026-12-05" });
  assert.equal(p.ok, true); assert.equal(p.record.id, "P0001");
  assert.equal(e.save("payments", { orderId: o.id, amount: 0, date: "2026-12-05" }).error, "invalid_amount");
  assert.equal(e.save("payments", { orderId: o.id, amount: 5, method: "barter", date: "2026-12-05" }).error, "invalid_method");
  assert.equal(e.save("payments", { orderId: "O9999", amount: 5, date: "2026-12-05" }).error, "invalid_orderId");
});
test("delete is soft: the row stays in the sheet but leaves the app", () => {
  const e = makeEnv(); e.save("customers", cust()); e.save("customers", { name: "Anita Rao" });
  const o = e.save("orders", { customerId: "C0001", items, dueDate: "2026-12-20" }).record;
  assert.equal(e.post({ action: "delete", entity: "customers", id: "C0001" }).error, "has_orders");
  assert.equal(e.post({ action: "delete", entity: "orders", id: o.id }).ok, true);
  assert.equal(e.post({ action: "delete", entity: "customers", id: "C0001" }).ok, true);
  const all = e.post({ action: "all" }); assert.deepEqual(all.customers.map((c) => c.id), ["C0002"]); assert.equal(all.orders.length, 0);
  assert.equal(e.sheets.get("Customers").data.length, 3);                       // header + both rows still stored
  assert.equal(e.sheets.get("Customers").data[1][e.sheets.get("Customers").data[0].indexOf("deleted")], "Y");
  assert.equal(e.post({ action: "delete", entity: "customers", id: "C7777" }).error, "not_found");
});
test("ids keep counting and never repeat", () => {
  const e = makeEnv(); const ids = []; for (let i = 0; i < 12; i++) ids.push(e.save("customers", { name: "Cust " + i }).record.id);
  assert.equal(new Set(ids).size, 12); assert.equal(ids[0], "C0001"); assert.equal(ids[11], "C0012");
});
test("shop details save and come back; values stay plain text", () => {
  const e = makeEnv(); assert.equal(e.post({ action: "saveShop", shop: { name: "Royal Tailors", phone: "9876543210", address: "MG Road", footer: "Thank you" } }).ok, true);
  e.post({ action: "saveShop", shop: { name: "Royal Tailors 2", footer: "Visit again" } });
  assert.deepEqual(e.post({ action: "all" }).shop, { name: "Royal Tailors 2", phone: "", address: "", footer: "Visit again" });
  assert.equal(e.post({ action: "saveShop", shop: { name: "x".repeat(81) } }).error, "invalid_shop_name");
  assert.ok(e.sheets.get("Customers") === undefined || e.sheets.get("Customers").fmt.includes("@"));
  e.save("customers", { name: "Test" }); assert.ok(e.sheets.get("Customers").fmt.includes("@"));
});
test("unknown actions, entities and bad JSON are handled", () => {
  const e = makeEnv(); assert.equal(e.post({ action: "drop" }).error, "bad_request"); assert.equal(e.save("secrets", {}).error, "bad_entity");
  assert.equal(JSON.parse(e.ctx.doPost({ postData: { contents: "{oops" } }).text).error, "server_error");
});
