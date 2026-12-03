// Runs backend/Code.gs (Google Apps Script) in Node against in-memory stand-ins for Google's services.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), vm = require("vm"), nodeCrypto = require("crypto");
const code = fs.readFileSync(path.join(__dirname, "..", "backend", "Code.gs"), "utf8");

function makeEnv(props = {}) {
  const sent = [], rows = [], cache = new Map(), P = { ...props };
  let headerWritten = false;
  const sheet = {
    getLastRow: () => (headerWritten ? rows.length + 1 : 0),
    appendRow: (r) => { if (!headerWritten) headerWritten = true; else rows.push(r); }, setFrozenRows() {},
    getRange: (r, c, nr, nc) => ({
      setFontWeight() {}, setNumberFormat() {},
      getValues: () => (nr == null ? [[]] : rows.slice(r - 2, r - 2 + nr).map((x) => x.slice(c - 1, c - 1 + (nc || 1)))),
      setValues: (v) => { rows[r - 2] = v[0].concat(rows[r - 2].slice(v[0].length)); },
    }),
    deleteRow: (r) => rows.splice(r - 2, 1), setName() {},
  };
  const ss = { getId: () => "SHEET123", getSheetByName: () => sheet, getSheets: () => [sheet], insertSheet: () => sheet };
  const ctx = {
    console, Date, Math, JSON, Number, String, parseInt, encodeURIComponent,
    Utilities: {
      getUuid: () => nodeCrypto.randomUUID(),
      computeHmacSha256Signature: (m, k) => [...nodeCrypto.createHmac("sha256", k).update(m).digest()],
      base64EncodeWebSafe: (b) => Buffer.from(b).toString("base64url"),
    },
    CacheService: { getScriptCache: () => ({ get: (k) => (cache.has(k) ? cache.get(k) : null), put: (k, v) => cache.set(k, v), remove: (k) => cache.delete(k) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in P ? P[k] : null), setProperty: (k, v) => { P[k] = v; } }) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    SpreadsheetApp: { openById: () => ss, create: () => ss },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (t) => ({ text: t, setMimeType() { return this; } }) },
    UrlFetchApp: { fetch: (url, opt) => { sent.push({ url, opt }); return { getResponseCode: () => 200 }; } },
  };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  const post = (obj) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(obj) } }).text);
  const otpFromWhatsApp = () => JSON.parse(sent[sent.length - 1].opt.payload).template.components[0].parameters[0].text;
  return { ctx, sent, rows, post, otpFromWhatsApp, P };
}
const WA = { WA_TOKEN: "tok", WA_PHONE_ID: "123" };
const send = (e, extra = {}) => e.post({ action: "send", name: "Rahul Sharma", phone: "98765 43210", channel: "whatsapp", consent: true, terms: true, ...extra });

test("full flow: send, verify, row saved with name and phone only", () => {
  const e = makeEnv(WA); assert.deepEqual(send(e), { ok: true, ttl: 300 });
  assert.match(e.sent[0].url, /graph\.facebook\.com\/v21\.0\/123\/messages/); assert.equal(JSON.parse(e.sent[0].opt.payload).to, "919876543210");
  const otp = e.otpFromWhatsApp(); assert.match(otp, /^\d{6}$/);
  const v = e.post({ action: "verify", phone: "9876543210", otp, source: "salaried" });
  assert.equal(v.ok, true); assert.equal(v.name, "Rahul Sharma"); assert.ok(v.token);
  assert.equal(e.rows.length, 1);
  const [name, phone, via, , , times, consent, source, plan] = e.rows[0];
  assert.equal(name, "Rahul Sharma"); assert.equal(phone, "+919876543210"); assert.equal(via, "WhatsApp"); assert.equal(times, 1); assert.match(consent, /^Contact \+ disclaimer accepted, 20/); assert.equal(source, "salaried"); assert.equal(plan, "");
  assert.equal(e.rows[0].length, 9);   // exactly the 9 sheet columns: nothing about tax or Form 16
});
test("OTP is not stored in plain text and is single use", () => {
  const e = makeEnv(WA); send(e); const otp = e.otpFromWhatsApp();
  assert.ok(![...e.ctx.CacheService.getScriptCache().get("otp:9876543210").matchAll(new RegExp(otp, "g"))].length);
  assert.equal(e.post({ action: "verify", phone: "9876543210", otp }).ok, true);
  assert.equal(e.post({ action: "verify", phone: "9876543210", otp }).error, "expired");
});
test("wrong code is rejected, and 5 wrong tries burn the OTP", () => {
  const e = makeEnv(WA); send(e); const otp = e.otpFromWhatsApp(), bad = otp === "000000" ? "111111" : "000000";
  for (let i = 0; i < 4; i++) assert.equal(e.post({ action: "verify", phone: "9876543210", otp: bad }).error, "wrong_code");
  assert.equal(e.post({ action: "verify", phone: "9876543210", otp: bad }).error, "locked");
  assert.equal(e.post({ action: "verify", phone: "9876543210", otp }).error, "expired");
  assert.equal(e.rows.length, 0);
});
test("validation: name, phone, consent", () => {
  const e = makeEnv(WA);
  assert.equal(send(e, { name: "" }).error, "invalid_name"); assert.equal(send(e, { name: "=HYPERLINK(\"x\")" }).error, "invalid_name"); assert.equal(send(e, { name: "A" }).error, "invalid_name");
  assert.equal(send(e, { phone: "12345" }).error, "invalid_phone"); assert.equal(send(e, { phone: "5876543210" }).error, "invalid_phone");
  assert.equal(send(e, { consent: false }).error, "consent_required"); assert.equal(send(e, { terms: false }).error, "terms_required"); assert.equal(send(e, { terms: undefined }).error, "terms_required");
  assert.equal(e.sent.length, 0);
  for (const ok of ["+91 98765-43210", "09876543210", "919876543210", "9123456789"]) assert.equal(send(e, { phone: ok }).ok, true, ok);
});
test("rate limit: 3 OTPs per phone per window", () => {
  const e = makeEnv(WA); for (let i = 0; i < 3; i++) assert.equal(send(e).ok, true);
  assert.equal(send(e).error, "too_many"); assert.equal(e.sent.length, 3);
});
test("honeypot field silently stops bots", () => {
  const e = makeEnv(WA); assert.equal(send(e, { website: "http://spam" }).ok, true); assert.equal(e.sent.length, 0);
});
test("SMS channel uses MSG91; missing provider config fails safely", () => {
  const e = makeEnv({ MSG91_AUTHKEY: "k", MSG91_TEMPLATE_ID: "t" }); assert.equal(send(e, { channel: "sms" }).ok, true);
  assert.match(e.sent[0].url, /control\.msg91\.com\/api\/v5\/otp\?template_id=t&mobile=919876543210&otp=\d{6}/);
  const none = makeEnv({}); assert.equal(send(none).error, "send_failed");
  assert.equal(none.post({ action: "verify", phone: "9876543210", otp: "123456" }).error, "expired");   // failed send leaves no code behind
});
test("returning user updates the same row", () => {
  const e = makeEnv(WA);
  for (let i = 0; i < 2; i++) { send(e); e.post({ action: "verify", phone: "9876543210", otp: e.otpFromWhatsApp() }); }
  assert.equal(e.rows.length, 1); assert.equal(e.rows[0][5], 2);
});
test("token check, tamper and delete my details", () => {
  const e = makeEnv(WA); send(e); const v = e.post({ action: "verify", phone: "9876543210", otp: e.otpFromWhatsApp() });
  assert.equal(e.post({ action: "check", token: v.token }).ok, true);
  assert.equal(e.post({ action: "check", token: v.token.replace("9876543210", "9876543211") }).ok, false);
  assert.equal(e.post({ action: "check", token: "junk" }).ok, false);
  assert.equal(e.post({ action: "delete", token: v.token }).ok, true); assert.equal(e.rows.length, 0);
  assert.equal(e.post({ action: "delete", token: "bad.token.here" }).ok, false);
});
test("unknown action and bad JSON do not crash", () => {
  const e = makeEnv(WA); assert.equal(e.post({ action: "dump" }).error, "bad_request");
  assert.equal(JSON.parse(e.ctx.doPost({ postData: { contents: "{not json" } }).text).error, "server_error");
});
