// Tests the browser-side encrypted storage (Vault in app/app.js) by running its real source in Node's WebCrypto.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "app", "app.js"), "utf8");
const part = src.slice(src.indexOf("const CAN_CRYPTO"), src.indexOf("// ---------- phone verification"));
const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const build = () => { const ls = mem(), ss = mem(); const { Vault } = new Function("window", "localStorage", "sessionStorage", "crypto", "btoa", "atob", "TextEncoder", "TextDecoder", "Uint8Array", part + "\nreturn { Vault };")({ crypto: globalThis.crypto }, ls, ss, globalThis.crypto, btoa, atob, TextEncoder, TextDecoder, Uint8Array); return { Vault, ls }; };
const data = { profile: { pan: "ABCPS1234K", name: "Rahul Sharma" }, salary: { gross: 1440000 } };

test("vault: stores nothing readable and round-trips", async () => {
  const { Vault, ls } = build(); await Vault.create("correct horse", data);
  const blob = ls.getItem("vf-vault-v1");
  assert.ok(!/ABCPS|Sharma|1440000/.test(blob));
  Vault.lockKey(); assert.deepEqual(await Vault.unlock("correct horse"), data);
});
test("vault: wrong passcode and tampered data are rejected", async () => {
  const { Vault, ls } = build(); await Vault.create("correct horse", data); Vault.lockKey();
  await assert.rejects(() => Vault.unlock("wrong pass")); assert.equal(Vault.key, null);
  const j = JSON.parse(ls.getItem("vf-vault-v1")), d = Buffer.from(j.d, "base64"); d[5] ^= 1; j.d = d.toString("base64"); ls.setItem("vf-vault-v1", JSON.stringify(j));
  await assert.rejects(() => Vault.unlock("correct horse"));
});
test("vault: fresh salt and IV on every create", async () => {
  const { Vault, ls } = build(); await Vault.create("pass-one", data); const a = JSON.parse(ls.getItem("vf-vault-v1")); await Vault.create("pass-one", data); const b = JSON.parse(ls.getItem("vf-vault-v1"));
  assert.notEqual(a.s, b.s); assert.notEqual(a.i, b.i);
});
test("PAN mask hides the middle digits", () => {
  const f = new Function(src.slice(src.indexOf("const maskPan"), src.indexOf("function useTheme")) + "\nreturn maskPan;")();
  assert.equal(f("ABCPS1234K"), "ABCPS••••K"); assert.equal(f(""), "-");
});
