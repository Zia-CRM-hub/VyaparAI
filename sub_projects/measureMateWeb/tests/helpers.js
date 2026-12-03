// Runs backend/Code.gs (Google Apps Script) in Node against an in-memory stand-in for Google Sheets.
const fs = require("fs"), path = require("path"), vm = require("vm"), nodeCrypto = require("crypto");
const code = fs.readFileSync(path.join(__dirname, "..", "backend", "Code.gs"), "utf8");

function makeEnv(props = { SUPER_CODE: "super-secret-code" }) {
  const P = { ...props }, cache = new Map(), books = new Map();
  const mkBook = (name) => {
    const sheets = new Map(), id = "SS" + (books.size + 1);
    const mkSheet = (n) => {
      const sh = { name: n, data: [], fmt: [],
        getName: () => sh.name, setName: (x) => { sheets.delete(sh.name); sh.name = x; sheets.set(x, sh); },
        getLastRow: () => sh.data.length, appendRow: (r) => sh.data.push(r.slice()), setFrozenRows() {},
        getDataRange: () => ({ getValues: () => sh.data.map((r) => r.slice()) }),
        getRange: (a, b, c, d) => {
          if (typeof a === "string") return { setNumberFormat: (f) => sh.fmt.push(f), setFontWeight() {} };
          return { setFontWeight() {}, setNumberFormat() {},
            getValues: () => sh.data.slice(a - 1, a - 1 + c).map((r) => r.slice(b - 1, b - 1 + d)),
            setValues: (v) => { v.forEach((row, i) => { const r = (sh.data[a - 1 + i] = sh.data[a - 1 + i] || []); row.forEach((x, j) => { r[b - 1 + j] = x; }); }); },
            clearContent: () => { for (let i = 0; i < c; i++) for (let j = 0; j < d; j++) if (sh.data[a - 1 + i]) sh.data[a - 1 + i][b - 1 + j] = ""; } };
        } };
      sheets.set(n, sh); return sh;
    };
    mkSheet("Sheet1");
    const ss = { name, id, sheets, getUrl: () => "https://sheet/" + id, getId: () => id, getSheetByName: (n) => sheets.get(n) || null, getSheets: () => [...sheets.values()], insertSheet: (n) => mkSheet(n) };
    books.set(id, ss); return ss;
  };
  const ctx = {
    console, Date, Math, JSON, Number, String, Array, Object, isFinite, parseInt, Error, Logger: { log() {} },
    Utilities: { getUuid: () => nodeCrypto.randomUUID(), computeHmacSha256Signature: (m, k) => [...nodeCrypto.createHmac("sha256", k).update(m).digest()], base64EncodeWebSafe: (b) => Buffer.from(b).toString("base64url") },
    CacheService: { getScriptCache: () => ({ get: (k) => (cache.has(k) ? cache.get(k) : null), put: (k, v) => cache.set(k, v), remove: (k) => cache.delete(k) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in P ? P[k] : null), setProperty: (k, v) => { P[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    SpreadsheetApp: { openById: (id) => books.get(id), create: (n) => mkBook(n) },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (t) => ({ text: t, setMimeType() { return this; } }) },
  };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  const raw = (obj) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(obj) } }).text);
  const e = { ctx, books, raw, P, cache };
  e.book = (nameStart) => [...books.values()].find((b) => b.name.startsWith(nameStart));
  e.ctl = () => e.book("MeasureMate Control");
  e.superLogin = (code = props.SUPER_CODE) => raw({ action: "login", code });
  e.admin = (obj) => raw({ token: (e._st = e._st || e.superLogin().token), ...obj });
  e.createShop = (shop = {}) => e.admin({ action: "adminShopSave", shop: { name: "Royal Tailors", ownerName: "Ravi Kumar", ownerPhone: "9876543210", ...shop } });
  e.login = (shopId, code) => raw({ action: "login", shopId, code });
  // A ready-to-use shop session: shop created, owner has changed the first-time code.
  e.openShop = (shop = {}) => {
    const r = e.createShop(shop), first = e.login(r.shop.id, r.code), ch = raw({ action: "changeCode", token: first.token, current: r.code, code: "OWNER-pass-77" });
    const s = { r, id: r.shop.id, token: ch.token, post: (obj) => raw({ token: s.token, ...obj }), save: (entity, record) => s.post({ action: "save", entity, record }) };
    return s;
  };
  return e;
}
const cust = (extra = {}) => ({ name: "Priya Nair", phone: "98765 43210", ...extra });
const items = [{ garment: "Blouse", qty: 2, rate: 450.5 }, { garment: "Lehenga", qty: 1, rate: 3000 }];
module.exports = { makeEnv, cust, items, code, vm };
