const { useState, useEffect, useMemo, useRef } = React;
// htm gives style as a string; React needs an object, so convert it here.
const cssObj = (s) => Object.fromEntries(s.split(";").filter((x) => x.includes(":")).map((x) => { const i = x.indexOf(":"); return [x.slice(0, i).trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase()), x.slice(i + 1).trim()]; }));
const h = (type, props, ...kids) => React.createElement(type, props && typeof props.style === "string" ? { ...props, style: cssObj(props.style) } : props, ...kids);
const html = htm.bind(h);
const { inr, n } = VF;

/* ---------- icons, toasts, security ---------- */
const ICON = {
  shield: "M12 3l8 3v6c0 4.5-3.2 8.2-8 9.5C7.2 20.2 4 16.5 4 12V6l8-3z M9 12l2 2 4-4",
  lock: "M5 11h14v10H5z M8 11V7a4 4 0 018 0v4",
  file: "M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8l-5-5z M14 3v5h5 M9 13h6 M9 17h6",
  briefcase: "M3 8h18v12H3z M8 8V6a2 2 0 012-2h4a2 2 0 012 2v2 M3 13h18",
  store: "M4 9l1-5h14l1 5 M4 9a2.5 2.5 0 005 0 2.5 2.5 0 005 0 2.5 2.5 0 005 0 M5 12v8h14v-8 M10 20v-5h4v5",
  receipt: "M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6",
  check: "M5 12l5 5 9-10",
  upload: "M12 16V4 M7 9l5-5 5 5 M5 20h14",
  sun: "M12 8a4 4 0 100 8 4 4 0 000-8z M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4",
  moon: "M20 14.5A8.5 8.5 0 119.5 4a7 7 0 0010.5 10.5z",
  arrow: "M5 12h14 M13 6l6 6-6 6",
  zap: "M13 2L4 14h7l-1 8 9-12h-7z",
  scale: "M12 3v18 M5 7h14 M5 7l-3 7a3 3 0 006 0z M19 7l-3 7a3 3 0 006 0z",
  info: "M12 21a9 9 0 100-18 9 9 0 000 18z M12 8h.01 M11 12h1v5h1",
  alert: "M12 9v4 M12 17h.01 M10.3 3.9L2.4 18a2 2 0 001.7 3h15.8a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z",
  trash: "M4 7h16 M10 11v6 M14 11v6 M6 7l1 13h10l1-13 M9 7V4h6v3",
  key: "M15 7a4 4 0 11-3.9 4.9L3 20v-3h3v-3h3l2.1-2.1A4 4 0 0115 7z",
};
const Icon = ({ n: name, size = 18 }) => html`<svg class="ic" width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d=${ICON[name]} /></svg>`;

const toastBus = { push: null };
const toast = (msg, kind = "ok") => { if (toastBus.push) toastBus.push(msg, kind); };
function ToastHost() {
  const [list, setList] = useState([]);
  useEffect(() => { toastBus.push = (msg, kind) => { const id = Math.random(); setList((l) => [...l, { id, msg, kind }]); setTimeout(() => setList((l) => l.filter((x) => x.id !== id)), 3800); }; return () => { toastBus.push = null; }; }, []);
  return html`<div class="toasts" role="status" aria-live="polite">${list.map((t) => html`<div key=${t.id} class=${"toast " + (t.kind === "ok" ? "" : t.kind)}><${Icon} n=${t.kind === "ok" ? "check" : "info"} size=${16} />${t.msg}</div>`)}</div>`;
}

// Optional encrypted storage. Without a passcode, data lives only in this tab (sessionStorage) and disappears when the tab closes.
// With a passcode, data is encrypted (AES-256-GCM, key from PBKDF2-SHA256, 310,000 rounds) before it touches localStorage.
const CAN_CRYPTO = !!(window.crypto && window.crypto.subtle);
const b64 = (u8) => { let s2 = ""; for (let i = 0; i < u8.length; i++) s2 += String.fromCharCode(u8[i]); return btoa(s2); };
const unb64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
const Vault = {
  KEY: "vf-vault-v1", SESSION: "vf-session-v1", key: null, salt: null,
  exists() { try { return !!localStorage.getItem(this.KEY); } catch { return false; } },
  derive(pass, salt) { return crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]).then((base) => crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"])); },
  async create(pass, data) { this.salt = crypto.getRandomValues(new Uint8Array(16)); this.key = await this.derive(pass, this.salt); await this.save(data); try { sessionStorage.removeItem(this.SESSION); } catch {} },
  async unlock(pass) { const raw = JSON.parse(localStorage.getItem(this.KEY)), salt = unb64(raw.s), key = await this.derive(pass, salt); const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(raw.i) }, key, unb64(raw.d)); this.key = key; this.salt = salt; return JSON.parse(new TextDecoder().decode(plain)); },
  async save(data) { const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, this.key, new TextEncoder().encode(JSON.stringify(data)))); localStorage.setItem(this.KEY, JSON.stringify({ v: 1, s: b64(this.salt), i: b64(iv), d: b64(ct) })); },
  lockKey() { this.key = null; },
  remove() { try { localStorage.removeItem(this.KEY); } catch {} this.key = null; this.salt = null; },
};
// ---------- phone verification (name + OTP) ----------
// Talks to the Google Apps Script in backend/Code.gs. Only name, phone and consent are sent. No tax data ever is.
const VCFG = window.VF_CONFIG || {};
const DEMO = !VCFG.API_URL && ["", "localhost", "127.0.0.1", "[::1]"].includes(location.hostname);   // local testing only: code 123456
const ERR = { invalid_name: "Please enter your full name (letters only).", invalid_phone: "Enter a valid 10-digit Indian mobile number.", consent_required: "Please tick the box to agree.", terms_required: "Please accept the disclaimer to continue.", too_many: "Too many codes requested. Please wait 10 minutes and try again.", busy: "We are very busy right now. Please try again later.", send_failed: "We could not send the code. Try the other option (WhatsApp or SMS).", wrong_code: "That code is not right. Please check and try again.", expired: "The code has expired. Please ask for a new one.", locked: "Too many wrong tries. Please ask for a new code.", network: "No connection. Please check your internet and try again.", not_configured: "Phone verification is being set up. Please check back soon.", server_error: "Something went wrong. Please try again.", invalid_code: "Enter the 6-digit code.", invalid_token: "Please verify again." };
async function api(action, body) {
  if (!VCFG.API_URL) {
    if (!DEMO) return { ok: false, error: "not_configured" };
    await new Promise((r) => setTimeout(r, 350));
    if (action === "send") return { ok: true, ttl: 300, demo: true };
    if (action === "verify") return String(body.otp) === "123456" ? { ok: true, name: body.name, token: "demo.0.demo", exp: Math.floor(Date.now() / 1000) + 86400 * 30 } : { ok: false, error: "wrong_code" };
    return { ok: true };
  }
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(VCFG.API_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action, ...body }), signal: ctl.signal, redirect: "follow", credentials: "omit", referrerPolicy: "no-referrer" });
    return await r.json();
  } catch { return { ok: false, error: "network" }; } finally { clearTimeout(timer); }
}
const UserStore = {
  KEY: "vf-user-v1",
  get() { try { const u = JSON.parse(localStorage.getItem(this.KEY)); if (u && u.token && u.exp > Date.now() / 1000) return u; } catch {} return null; },
  set(u) { try { localStorage.setItem(this.KEY, JSON.stringify(u)); } catch {} },
  clear() { try { localStorage.removeItem(this.KEY); } catch {} },
};
const normPhone = (raw) => { let d = String(raw || "").replace(/[\s\-()]/g, ""); if (/^\+?91\d{10}$/.test(d)) d = d.replace(/^\+?91/, ""); else if (/^0\d{10}$/.test(d)) d = d.slice(1); return /^[6-9]\d{9}$/.test(d) ? d : ""; };
const validName = (n2) => /^[A-Za-z\u00C0-\u024F\u0900-\u097F][A-Za-z\u00C0-\u024F\u0900-\u097F .'\-]{1,59}$/.test(String(n2 || "").replace(/\s+/g, " ").trim());
const maskPhone = (p) => (p ? "+91 " + p.slice(0, 2) + "XXXXX" + p.slice(-3) : "");

function VerifyCard({ onDone, defaultName, source }) {
  const [stage, setStage] = useState("form"), [name, setName] = useState(defaultName || ""), [phone, setPhone] = useState(""), [channel, setChannel] = useState("whatsapp"), [consent, setConsent] = useState(false), [terms, setTerms] = useState(false);
  const [otp, setOtp] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [wait, setWait] = useState(0), [hp, setHp] = useState("");
  useEffect(() => { if (wait <= 0) return; const t = setTimeout(() => setWait(wait - 1), 1000); return () => clearTimeout(t); }, [wait]);
  const p10 = normPhone(phone), off = !VCFG.API_URL && !DEMO;
  const send = async () => {
    setErr("");
    if (!validName(name)) return setErr(ERR.invalid_name);
    if (!p10) return setErr(ERR.invalid_phone);
    if (!terms) return setErr(ERR.terms_required);
    if (!consent) return setErr(ERR.consent_required);
    setBusy(true); const r = await api("send", { name: name.trim(), phone: p10, channel, consent: true, terms: true, website: hp }); setBusy(false);
    if (!r.ok) return setErr(ERR[r.error] || ERR.server_error);
    setStage("code"); setOtp(""); setWait(30);
  };
  const verify = async () => {
    setErr(""); if (otp.length !== 6) return setErr(ERR.invalid_code);
    setBusy(true); const r = await api("verify", { phone: p10, otp, name: name.trim(), source: source || "web" }); setBusy(false);
    if (!r.ok) { if (r.error === "expired" || r.error === "locked") { setStage("form"); } return setErr(ERR[r.error] || ERR.server_error); }
    onDone({ name: r.name || name.trim(), phone: maskPhone(p10), token: r.token, exp: r.exp });
  };
  const Seg = ({ v, label }) => html`<button type="button" class=${"seg" + (channel === v ? " on" : "")} onClick=${() => setChannel(v)} aria-pressed=${channel === v}>${label}</button>`;
  return html`<div class="card gate"><div class="gate-ic"><${Icon} n="shield" size=${26} /></div>
    <h2>${stage === "form" ? "Verify your number to start filing" : "Enter the 6-digit code"}</h2>
    <p>${stage === "form" ? "Your tax calculation is ready. Tell us who you are and we will unlock your step-by-step filing guide. It takes about 30 seconds." : "We sent a code on " + (channel === "sms" ? "SMS" : "WhatsApp") + " to +91 " + p10.slice(0, 2) + "XXXXX" + p10.slice(-3) + "."}</p>
    ${DEMO ? html`<${Note} kind="warn">Test mode on this computer: use the code <b>123456</b>. No message is sent.<//>` : off ? html`<${Note} kind="warn">Phone verification is being set up. Please check back soon.<//>` : null}
    ${stage === "form" ? html`<div>
      <${Text} label="Your full name" value=${name} autocomplete="name" maxlength="60" placeholder="As on your PAN card" onChange=${setName} />
      <label class="fld"><span class="lbl">Mobile number</span><div class="phone"><span>+91</span><input type="text" inputmode="numeric" autocomplete="tel-national" maxlength="14" placeholder="98765 43210" value=${phone} onInput=${(e) => setPhone(e.target.value.replace(/[^0-9 ]/g, ""))} /></div></label>
      <${Field} group=${true} label="Send my code on"><div class="segs"><${Seg} v="whatsapp" label="WhatsApp" /><${Seg} v="sms" label="SMS" /></div><//>
      <input type="text" name="website" value=${hp} onInput=${(e) => setHp(e.target.value)} tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;width:1px;height:1px;opacity:0" />
      <${Check} checked=${terms} onChange=${setTerms}>I have read and accept the disclaimer. I will verify every figure against my records and the official portals before submitting, and I am solely responsible for my return.<//>
      <${DiscDetails} label="Read the disclaimer" />
      <${Check} checked=${consent} onChange=${setConsent}>I agree that VyaparAI may store my name and mobile number to verify me and to contact me about my filing. My tax details are never sent.<//>
      ${err ? html`<${Note} kind="bad">${err}<//>` : null}
      <button class="btn primary lg" style="width:100%" onClick=${send} disabled=${busy || off}>${busy ? "Sending..." : "Send code"}</button></div>` : html`<div>
      <${Field} label="Verification code"><input class="otp" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="------" autoFocus value=${otp} onInput=${(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} onKeyDown=${(e) => e.key === "Enter" && verify()} /><//>
      ${err ? html`<${Note} kind="bad">${err}<//>` : null}
      <button class="btn primary lg" style="width:100%" onClick=${verify} disabled=${busy || otp.length !== 6}>${busy ? "Checking..." : "Verify and continue"}</button>
      <p style="margin:14px 0 0;display:flex;gap:10px;flex-wrap:wrap;justify-content:center"><button class="btn sm" onClick=${send} disabled=${busy || wait > 0}>${wait > 0 ? "Resend in " + wait + "s" : "Resend code"}</button><button class="btn sm ghost" onClick=${() => { setStage("form"); setErr(""); }}>Change number or method</button></p></div>`}
    <p class="gate-note"><${Icon} n="lock" size=${14} /> Only your name and number are shared. Your Form 16 and tax figures stay on your device.</p></div>`;
}

// ---------- disclaimer ----------
const DISC_SHORT = "VyaparFile gives estimates and guidance to help you prepare your return. It is not tax, legal or financial advice, and VyaparAI is not a Chartered Accountant, tax practitioner or registered e-filing intermediary. Please verify every figure against your Form 16, Form 26AS / AIS and the official portals before you submit. You are solely responsible for the accuracy of the information you provide and for the return you file. To the fullest extent permitted by law, VyaparAI accepts no liability for errors, omissions or discrepancies, or for any penalty, interest, notice or loss arising from use of this tool.";
const DISC_FULL = [
  ["Nature of this tool", "VyaparFile is an informational tool that helps you organise your figures, estimate tax and follow the steps for filing. Calculations use the rules and assumptions for " + VF.FY.fy + ", which may be simplified, may not reflect every amendment, notification or circular, and have not been reviewed by a Chartered Accountant. Results are estimates, not assessments."],
  ["Not professional advice", "Nothing in this tool is tax, legal, accounting or financial advice. VyaparAI is not a Chartered Accountant, tax return preparer, GST practitioner or registered e-filing intermediary, and no professional relationship is created by using it. For advice on your own situation, consult a qualified professional."],
  ["Your responsibility", "You are solely responsible for the accuracy, completeness and genuineness of the information you enter or upload; for verifying every figure against your Form 16, Form 26AS, Annual Information Statement (AIS), invoices and books, and against the official Income Tax and GST portals before you submit anything; for choosing the correct form and tax regime; for paying tax and fees on time; for e-verifying your return; and for complying with the Income-tax Act, 1961, the Central Goods and Services Tax Act, 2017 and all other applicable laws. You remain the person legally responsible for any return you file."],
  ["No filing by VyaparAI", "VyaparAI does not file or submit returns on your behalf and does not control the government portals. Their availability, rules, forms and due dates may change without notice."],
  ["Limitation of liability", "To the fullest extent permitted by law, this tool is provided \"as is\" without warranties of any kind. VyaparAI, its owners, employees and partners shall not be liable for any error, omission or discrepancy, or for any penalty, late fee, interest, tax demand, notice, assessment, delayed or denied refund, or any direct, indirect, incidental or consequential loss arising from your use of, or reliance on, this tool. Nothing here excludes any liability that cannot be excluded under applicable law."],
  ["Third-party services", "Verification messages are sent through third-party services such as WhatsApp, SMS providers and Google. VyaparAI is not responsible for delays, failures or the practices of those services."],
  ["Your data", "Your tax details are processed on your device. Your name and mobile number, if you verify, are used as described in the notice shown at sign-up."],
  ["Governing law", "This disclaimer is governed by the laws of India."],
];
const DiscDetails = ({ label = "Read the full disclaimer" }) => html`<details class="disc-full"><summary>${label}</summary>${DISC_FULL.map(([t, p]) => html`<p key=${t}><b>${t}.</b> ${p}</p>`)}</details>`;
const Disclaimer = () => html`<div class="disc" role="note"><div class="disc-h"><${Icon} n="alert" size=${16} /><b>Disclaimer</b></div><p>${DISC_SHORT}</p><${DiscDetails} /></div>`;

const maskPan = (p) => (p && p.length >= 10 ? p.slice(0, 5) + "\u2022\u2022\u2022\u2022" + p.slice(-1) : p || "-");
function useTheme() { const [t, setT] = useState(() => document.documentElement.getAttribute("data-theme") || "light"); const flip = () => { const nx = t === "dark" ? "light" : "dark"; document.documentElement.setAttribute("data-theme", nx); try { localStorage.setItem("vf-theme", nx); } catch {} setT(nx); }; return [t, flip]; }


const blank = () => ({
  path: null, step: 0, regime: "auto",
  profile: { name: "", pan: "", age: 30, gstin: "", biz: "", state: "" },
  salary: { gross: "", exempt: "", profTax: "", employerNps: "" },
  hp: { type: "none", rent: "", municipal: "", interest: "" },
  other: { savings: "", fd: "", dividend: "", misc: "" },
  business: { kind: "trader", cash: "", digital: "" },
  ded: { c80: "", nps1b: "", dSelf: "", dParents: "", parentsSenior: false, interestDed: "", eduLoan: "", donations: "" },
  flags: { capitalGains: false, foreign: false, director: false, agri: false },
  tds: "", advanceTax: "", selfAssessment: "",
  form16: null, checks: {},
  gst: { scheme: "regular", period: new Date().toISOString().slice(0, 7), sales: [{ desc: "Sales", taxable: "", rate: 18, supply: "intra" }], purchases: [{ desc: "Purchases", taxable: "", rate: 18, supply: "intra", eligible: true }], opening: { igst: "", cgst: "", sgst: "" }, compTurnover: "", compRate: 1 },
});
const upd = (o, path, val) => { const [k, ...rest] = path.split("."); return { ...o, [k]: rest.length ? upd(o[k] || {}, rest.join("."), val) : val }; };
const getp = (o, path) => path.split(".").reduce((a, k) => (a == null ? undefined : a[k]), o);
const engineData = (d) => ({ age: d.profile.age, salary: d.path === "salaried" ? d.salary : { gross: 0, employerNps: 0 }, hp: d.hp, other: d.other, business: d.path === "business" ? d.business : { kind: "none" }, ded: d.ded, flags: d.flags, tds: d.tds, advanceTax: d.advanceTax, selfAssessment: d.selfAssessment });
const FLOWS = {
  salaried: [["profile", "About you"], ["form16", "Form 16"], ["income", "Other income"], ["deductions", "Deductions"], ["compare", "Old vs new"], ["review", "Review"], ["guide", "File it"]],
  business: [["profile", "About you"], ["business", "Business income"], ["income", "Other income"], ["deductions", "Deductions"], ["compare", "Old vs new"], ["review", "Review"], ["guide", "File it"]],
  gst: [["gprofile", "GST profile"], ["gsales", "Sales"], ["gbuy", "Purchases"], ["gsummary", "Summary"], ["gguide", "File it"]],
};

/* ---------- small UI pieces ---------- */
const Field = ({ label, hint, group, children }) => (group
  ? html`<fieldset class="fld">${label ? html`<legend>${label}</legend>` : null}${children}${hint ? html`<div class="hint">${hint}</div>` : null}</fieldset>`
  : html`<label class="fld">${label ? html`<span class="lbl">${label}</span>` : null}${children}${hint ? html`<div class="hint">${hint}</div>` : null}</label>`);
const Money = ({ label, hint, value, onChange }) => html`<${Field} label=${label} hint=${hint}><div class="money"><span>₹</span><input inputmode="numeric" placeholder="0" value=${value === "" || value == null ? "" : Number(value).toLocaleString("en-IN")} onInput=${(e) => onChange(e.target.value.replace(/[^0-9]/g, ""))} /></div><//>`;
const Text = ({ label, hint, value, onChange, ...rest }) => html`<${Field} label=${label} hint=${hint}><input type="text" value=${value} onInput=${(e) => onChange(e.target.value)} ...${rest} /><//>`;
const Check = ({ checked, onChange, children }) => html`<label class="chk"><input type="checkbox" checked=${!!checked} onChange=${(e) => onChange(e.target.checked)} /><span>${children}</span></label>`;
const Note = ({ kind = "info", children }) => html`<div class=${"note " + kind}><${Icon} n=${kind === "ok" ? "check" : kind === "info" ? "info" : "alert"} size=${18} /><div>${children}</div></div>`;
const Card = ({ title, sub, children }) => html`<div class="card">${title ? html`<h2>${title}</h2>` : null}${sub ? html`<p style="color:var(--mut)">${sub}</p>` : null}${children}</div>`;
const copy = async (text, setDone) => { try { await navigator.clipboard.writeText(String(text)); setDone(true); toast("Copied to clipboard"); setTimeout(() => setDone(false), 1200); } catch {} };
const Copy = ({ v }) => { const [ok, setOk] = useState(false); return html`<button class="btn sm ghost" onClick=${() => copy(Math.round(n(v)), setOk)}>${ok ? "Copied" : "Copy"}</button>`; };
const validPan = (p) => /^[A-Z]{5}\d{4}[A-Z]$/.test(String(p || "").toUpperCase());
const validGstin = (g) => /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(String(g || "").toUpperCase());

/* ---------- Tax-flow steps ---------- */
function Profile({ d, set }) {
  const p = d.profile, biz = d.path === "business";
  return html`<${Card} title="About you" sub="Nothing leaves your device. Your details stay in this browser until you clear them.">
    <div class="cols"><${Text} label="Full name (as on PAN)" value=${p.name} onChange=${(v) => set("profile.name", v)} />
    <${Text} label=${html`PAN${validPan(p.pan) ? html`<span class="valid"><${Icon} n="check" size=${14} /> Valid format</span>` : null}`} value=${p.pan} placeholder="ABCDE1234F" maxlength="10" onChange=${(v) => set("profile.pan", v.toUpperCase())} hint=${p.pan && !validPan(p.pan) ? "PAN looks incomplete. Format: 5 letters, 4 digits, 1 letter." : ""} /></div>
    <${Field} label="Your age on 31 March 2026"><select value=${p.age} onChange=${(e) => set("profile.age", +e.target.value)}><option value="30">Below 60</option><option value="65">60 to 79 (senior citizen)</option><option value="82">80 or above (super senior)</option></select><//>
    ${biz ? html`<${Field} label="What do you do?"><select value=${d.business.kind} onChange=${(e) => set("business.kind", e.target.value)}><option value="trader">Trader, shop, manufacturer or service business</option><option value="professional">Professional (doctor, lawyer, designer, consultant ...)</option></select><//>` : null}
    <${Field} group=${true} label="Tick anything that applies to you (this decides your ITR form)">
      <${Check} checked=${d.flags.capitalGains} onChange=${(v) => set("flags.capitalGains", v)}>Sold shares, mutual funds, property or crypto this year<//>
      <${Check} checked=${d.flags.foreign} onChange=${(v) => set("flags.foreign", v)}>Foreign bank account, assets or income<//>
      <${Check} checked=${d.flags.director} onChange=${(v) => set("flags.director", v)}>Company director, or hold unlisted shares<//>
      <${Check} checked=${d.flags.agri} onChange=${(v) => set("flags.agri", v)}>Agricultural income above ₹5,000<//>
    <//>
  <//>`;
}

function Form16Step({ d, set, update }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [file, setFile] = useState(null), [pwd, setPwd] = useState(""), [needPwd, setNeedPwd] = useState(false), [over, setOver] = useState(false), [paste, setPaste] = useState("");
  const MAP = { gross: "salary.gross", exempt: "salary.exempt", profTax: "salary.profTax", employerNps: "salary.employerNps", c80: "ded.c80", nps1b: "ded.nps1b", dSelf: "ded.dSelf", interestDed: "ded.interestDed", tds: "tds" };
  const apply = (text, name) => {
    const r = VF16.parseForm16(text);
    if (!r.found.gross) { setErr("We could not find the salary figures in this file. Check that it is Form 16 Part B, or type the values below."); return; }
    setErr("");
    update((p) => { let x = { ...p }; for (const [k, path] of Object.entries(MAP)) if (r.values[k] != null) x = upd(x, path, Math.round(r.values[k])); x = upd(x, "profile.pan", p.profile.pan || r.meta.pan || ""); x = upd(x, "profile.name", p.profile.name || r.meta.name || ""); x.form16 = { name, found: r.found, count: r.foundCount, total: r.total, taxableIncome: r.values.taxableIncome || null, meta: r.meta }; return x; });
    toast("Form 16 read: " + r.foundCount + " fields filled in. Please check them.");
  };
  const read = async (f, password) => {
    setBusy(true); setErr(""); setFile(f); setNeedPwd(false);
    try {
      if (f.size > 10 * 1024 * 1024) throw new Error("big");
      const isPdf = /\.pdf$/i.test(f.name) || f.type === "application/pdf";
      if (!isPdf) { if (!/\.txt$/i.test(f.name) || f.size > 2 * 1024 * 1024) throw new Error("type"); apply(await f.text(), f.name); return; }
      const buf = await f.arrayBuffer();
      if (String.fromCharCode(...new Uint8Array(buf.slice(0, 5))) !== "%PDF-") throw new Error("type");   // check the real file signature, not just the name
      pdfjsLib.GlobalWorkerOptions.workerSrc = "vendor/pdf.worker.min.js";
      // isEvalSupported:false closes the known pdf.js script-execution risk (CVE-2024-4367); XFA forms and remote fetches are off.
      const pdf = await pdfjsLib.getDocument({ data: buf, password, isEvalSupported: false, enableXfa: false, disableAutoFetch: true, disableStream: true }).promise;
      if (pdf.numPages > 20) throw new Error("pages");
      let text = "";
      for (let i = 1; i <= pdf.numPages; i++) { const c = await (await pdf.getPage(i)).getTextContent(); text += c.items.map((t) => t.str + (t.hasEOL ? "\n" : " ")).join("") + "\n"; }
      if (text.trim().length < 40) throw new Error("scan");
      apply(text, f.name);
    } catch (e) {
      if (e && e.name === "PasswordException") { setNeedPwd(true); setErr(password ? "That password did not work. Try again." : "This Form 16 is password protected."); }
      else if (e && e.message === "big") setErr("This file is larger than 10 MB. A Form 16 is usually under 1 MB.");
      else if (e && e.message === "type") setErr("Please choose a genuine PDF file (or a .txt copy of the text).");
      else if (e && e.message === "pages") setErr("This PDF has too many pages to be a Form 16.");
      else if (e && e.message === "scan") setErr("This PDF looks like a scanned picture, so we cannot read the text. Type the values below (they are on Part B of your Form 16).");
      else setErr("We could not read this file. You can type the values below instead.");
    } finally { setBusy(false); }
  };
  const f16 = d.form16, FIELDS = VF16.FIELDS.filter((x) => MAP[x[0]]);
  const cmp = useMemo(() => (f16 && f16.taxableIncome ? VF.compareRegimes(engineData(d)) : null), [d]);
  let match = null;
  if (cmp) { const o = Math.abs(cmp.old.taxable - f16.taxableIncome) <= 20, nw = Math.abs(cmp.new.taxable - f16.taxableIncome) <= 20; match = o ? "old" : nw ? "new" : "none"; }
  return html`<${Card} title="Upload your Form 16" sub="We read your salary, deductions and TDS straight from the PDF, right here in your browser. The file is not uploaded anywhere.">
    <div class=${"drop" + (over ? " over" : "")} onDragOver=${(e) => { e.preventDefault(); setOver(true); }} onDragLeave=${() => setOver(false)} onDrop=${(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files[0]) read(e.dataTransfer.files[0]); }}>
      <${Icon} n="upload" size=${38} />
      <p><b>Drop your Form 16 PDF here</b><br /><span style="color:var(--mut)">or choose a file</span></p>
      <input type="file" id="f16" accept=".pdf,.txt,application/pdf,text/plain" style="display:none" onChange=${(e) => e.target.files[0] && read(e.target.files[0])} />
      <button class="btn primary" onClick=${() => document.getElementById("f16").click()} disabled=${busy}>${busy ? "Reading..." : "Choose Form 16"}</button>
      <button class="btn" style="margin-left:8px" onClick=${() => { setFile(null); apply(VF16.SAMPLE, "Sample Form 16"); }}>Try a sample</button>
    </div>
    ${needPwd ? html`<div class="note warn" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">Password (usually your PAN in small letters plus date of birth as ddmmyy): <input type="text" style="max-width:200px" value=${pwd} onInput=${(e) => setPwd(e.target.value)} /> <button class="btn sm primary" onClick=${() => read(file, pwd)}>Unlock</button></div>` : err ? html`<${Note} kind="warn">${err}<//>` : null}
    ${f16 ? html`<${Note} kind="ok"><b>${f16.name}</b>: read ${f16.count} of ${f16.total} fields. ${f16.meta && f16.meta.employer ? "Employer: " + f16.meta.employer + ". " : ""}Please check each value below against your Form 16.<//>` : null}
    ${match === "old" || match === "new" ? html`<${Note} kind="ok">Our tax working under the <b>${match === "old" ? "old" : "new"} regime</b> matches the taxable income on your Form 16 (${inr(f16.taxableIncome)}). Good sign.<//>` : match === "none" ? html`<${Note} kind="warn">Taxable income on your Form 16 (${inr(f16.taxableIncome)}) differs from our working. Check the values below, or ask your employer which regime they used.<//>` : null}
    <h3 style="margin-top:14px">Salary details</h3>
    <table class="t"><tbody>${FIELDS.map(([k, label]) => html`<tr key=${k}><td>${label}</td><td style="width:200px"><div class="money"><span>₹</span><input inputmode="numeric" placeholder="0" value=${getp(d, MAP[k]) === "" ? "" : Number(getp(d, MAP[k])).toLocaleString("en-IN")} onInput=${(e) => set(MAP[k], e.target.value.replace(/[^0-9]/g, ""))} /></div></td><td style="width:110px">${f16 ? (f16.found[k] ? html`<span class="tag ok">Found</span>` : html`<span class="tag no">Check</span>`) : null}</td></tr>`)}</tbody></table>
    <p class="hint" style="color:var(--mut);font-size:13px;margin-top:8px">Standard deduction is added automatically. Exempt allowances and most deductions only help under the old regime; we compare both for you.</p>
    <details style="margin-top:10px"><summary style="cursor:pointer;font-weight:600">Paste Form 16 text instead</summary><textarea rows="5" placeholder="Paste text copied from your Form 16 PDF" value=${paste} onInput=${(e) => setPaste(e.target.value)}></textarea><button class="btn sm" style="margin-top:8px" onClick=${() => apply(paste, "Pasted text")}>Read pasted text</button></details>
  <//>`;
}

function Income({ d, set }) {
  const h = d.hp;
  return html`<${Card} title="Other income" sub="Interest and rent are not in your Form 16 but must be in your return. Check your bank interest certificates and AIS.">
    <h3>Interest and other</h3>
    <div class="cols"><${Money} label="Savings account interest" value=${d.other.savings} onChange=${(v) => set("other.savings", v)} />
    <${Money} label="FD / RD interest" value=${d.other.fd} onChange=${(v) => set("other.fd", v)} />
    <${Money} label="Dividends" value=${d.other.dividend} onChange=${(v) => set("other.dividend", v)} />
    <${Money} label="Any other income" hint="Gifts above ₹50,000 from non-relatives, winnings and so on" value=${d.other.misc} onChange=${(v) => set("other.misc", v)} /></div>
    <h3 style="margin-top:8px">House property</h3>
    <${Field}><select value=${h.type} onChange=${(e) => set("hp.type", e.target.value)}><option value="none">No house property</option><option value="self">One self-occupied house with a home loan</option><option value="let">House given on rent</option></select><//>
    ${h.type !== "none" ? html`<div class="cols">${h.type === "let" ? html`<${Money} label="Rent received in the year" value=${h.rent} onChange=${(v) => set("hp.rent", v)} /><${Money} label="Municipal tax paid" value=${h.municipal} onChange=${(v) => set("hp.municipal", v)} />` : null}<${Money} label="Home loan interest paid" hint=${h.type === "self" ? "Old regime allows up to ₹2,00,000" : "A 30% standard deduction on rent is applied automatically"} value=${h.interest} onChange=${(v) => set("hp.interest", v)} /></div>` : null}
  <//>`;
}

function BusinessStep({ d, set }) {
  const b = d.business, inc = VF.businessIncome(b), total = n(b.cash) + n(b.digital), prof = b.kind === "professional";
  return html`<${Card} title=${prof ? "Professional receipts" : "Business turnover"} sub=${prof ? "Under section 44ADA, 50% of your receipts is treated as profit. No books needed (limit ₹50 lakh, or ₹75 lakh if 95% or more is digital)." : "Under section 44AD, 8% of turnover is treated as profit (6% on digital receipts). No books needed up to ₹2 crore, or ₹3 crore if cash is 5% or less."}>
    <div class="cols"><${Money} label=${prof ? "Receipts in cash or cheque" : "Turnover received in cash or cheque"} value=${b.cash} onChange=${(v) => set("business.cash", v)} />
    <${Money} label=${prof ? "Receipts by UPI, bank transfer, card" : "Turnover received digitally (UPI, bank, card)"} value=${b.digital} onChange=${(v) => set("business.digital", v)} /></div>
    <${Note} kind="info">Deemed profit: <b>${inr(inc)}</b> on ${inr(total)} ${prof ? "receipts" : "turnover"}. You may declare a higher profit, never a lower one without audit.<//>
    <${Money} label="Advance tax already paid" value=${d.advanceTax} onChange=${(v) => set("advanceTax", v)} />
    <${Money} label="TDS deducted by your customers (see Form 26AS / AIS)" value=${d.tds} onChange=${(v) => set("tds", v)} />
  <//>`;
}

function Deductions({ d, set }) {
  const cmp = VF.compareRegimes(engineData(d));
  const Cap = (v, cap) => (n(v) > cap ? html`<span style="color:var(--warn)"> Only ${inr(cap)} counts.</span>` : null);
  return html`<${Card} title="Deductions" sub="These reduce tax only under the old regime. Fill what you have; we compare both regimes on the next screen.">
    <div class="cols"><${Money} label="80C: PF, PPF, LIC, ELSS, tuition fees, home loan principal" hint=${html`Limit ₹1,50,000.${Cap(d.ded.c80, 150000)}`} value=${d.ded.c80} onChange=${(v) => set("ded.c80", v)} />
    <${Money} label="80CCD(1B): extra NPS contribution" hint=${html`Limit ₹50,000.${Cap(d.ded.nps1b, 50000)}`} value=${d.ded.nps1b} onChange=${(v) => set("ded.nps1b", v)} />
    <${Money} label="80D: health insurance for self and family" hint=${"Limit " + inr(d.profile.age >= 60 ? 50000 : 25000)} value=${d.ded.dSelf} onChange=${(v) => set("ded.dSelf", v)} />
    <div><${Money} label="80D: health insurance for parents" hint=${"Limit " + inr(d.ded.parentsSenior ? 50000 : 25000)} value=${d.ded.dParents} onChange=${(v) => set("ded.dParents", v)} /><${Check} checked=${d.ded.parentsSenior} onChange=${(v) => set("ded.parentsSenior", v)}>My parents are senior citizens<//></div>
    <${Money} label=${d.profile.age >= 60 ? "80TTB: interest on deposits (senior citizens)" : "80TTA: savings account interest"} hint=${"Limit " + inr(d.profile.age >= 60 ? 50000 : 10000)} value=${d.ded.interestDed} onChange=${(v) => set("ded.interestDed", v)} />
    <${Money} label="80E: education loan interest" hint="No limit, for 8 years" value=${d.ded.eduLoan} onChange=${(v) => set("ded.eduLoan", v)} />
    <${Money} label="80G: donations (eligible amount)" value=${d.ded.donations} onChange=${(v) => set("ded.donations", v)} /></div>
    ${d.path === "salaried" ? html`<${Money} label="80CCD(2): employer NPS contribution" hint="Works in both regimes. Filled from Form 16 if found." value=${d.salary.employerNps} onChange=${(v) => set("salary.employerNps", v)} />` : null}
    <${Note} kind="info">With these figures, the <b>${cmp.best === "old" ? "old" : "new"} regime</b> saves you ${inr(cmp.saving)}.<//>
  <//>`;
}

const ROWS = [["Salary after standard deduction", "salaryTaxable"], ["House property", "hp"], ["Other sources", "other"], ["Business / profession (presumptive)", "biz"], ["Gross total income", "gti", 1], ["Deductions", "dedTotal"], ["Taxable income", "taxable", 1], ["Tax on slabs", "slabTax"], ["Rebate u/s 87A", "rebate"], ["Surcharge", "surcharge"], ["Health and education cess (4%)", "cess"], ["Total tax", "total", 1], ["Tax already paid (TDS, advance)", "paid"], ["Tax to pay (refund if negative)", "payable", 1]];
function Compare({ d, set }) {
  const c = VF.compareRegimes(engineData(d)), chosen = d.regime === "auto" ? c.best : d.regime;
  const col = (r, key) => html`<td class=${"r" + (c.best === key ? " best" : "")}>${r}</td>`;
  return html`<${Card} title="Old regime or new regime?" sub="We worked out your tax both ways. Pick one for your return (you can switch until you file).">
    <${Note} kind="ok">The <b>${c.best === "old" ? "old" : "new"} regime</b> is cheaper for you by <b>${inr(c.saving)}</b>.<//>
    <div style="overflow-x:auto"><table class="t"><thead><tr><th></th><th class="r">Old regime</th><th class="r">New regime</th></tr></thead><tbody>
      ${ROWS.map(([label, key, bold]) => html`<tr key=${key} class=${bold ? "tot" : ""}><td>${label}</td>${col(inr(c.old[key]), "old")}${col(inr(c.new[key]), "new")}</tr>`)}
    </tbody></table></div>
    <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap">
      <button class=${"btn" + (chosen === "new" ? " primary" : "")} onClick=${() => set("regime", "new")}>File under new regime</button>
      <button class=${"btn" + (chosen === "old" ? " primary" : "")} onClick=${() => set("regime", "old")}>File under old regime</button>
      ${d.regime !== "auto" ? html`<button class="btn ghost" onClick=${() => set("regime", "auto")}>Use the cheaper one</button>` : null}
    </div>
    ${d.path === "business" && chosen === "old" ? html`<${Note} kind="warn">Business and professional income: the new regime is the default. To use the old regime you must file Form 10-IEA before the due date, and switching back later is restricted.<//>` : null}
  <//>`;
}

function useResult(d) { const c = VF.compareRegimes(engineData(d)), chosen = d.regime === "auto" ? c.best : d.regime; return { c, chosen, r: c[chosen] }; }
function Review({ d, set }) {
  const { r, chosen } = useResult(d), itr = VF.itrForm(engineData(d), r), warns = [];
  if (!validPan(d.profile.pan)) warns.push("PAN is missing or looks wrong.");
  if (d.path === "salaried" && n(d.salary.gross) > 0 && n(d.tds) === 0) warns.push("Salary entered but no TDS. Check Form 16 Part A.");
  if (!d.form16 && d.path === "salaried") warns.push("No Form 16 was read. Make sure the salary figures are typed correctly.");
  warns.push("Match interest, dividends and any capital gains with your AIS on the income tax portal before filing.");
  return html`<${Card} title="Review your return" sub="Check everything once. This is the data you will enter on the income tax portal.">
    <${Note} kind=${itr.reasons.length ? "warn" : "ok"}>Suggested form: <b>${itr.form}</b>${itr.reasons.length ? html`<br />Because: ${itr.reasons.join("; ")}. ${itr.form === "ITR-2" || itr.form === "ITR-3" ? "Our guided filing covers ITR-1 and ITR-4. For this form, please take help from a CA." : ""}` : ""}<//>
    <table class="t"><tbody>
      <tr><td>Name</td><td class="r">${d.profile.name || "-"}</td></tr><tr><td>PAN</td><td class="r">${maskPan(d.profile.pan)}</td></tr>
      <tr><td>Regime</td><td class="r">${chosen === "old" ? "Old" : "New"} regime</td></tr>
      <tr><td>Gross total income</td><td class="r">${inr(r.gti)}</td></tr><tr><td>Deductions</td><td class="r">${inr(r.dedTotal)}</td></tr><tr><td>Taxable income</td><td class="r">${inr(r.taxable)}</td></tr>
      <tr><td>Total tax with cess</td><td class="r">${inr(r.total)}</td></tr><tr><td>Tax already paid</td><td class="r">${inr(r.paid)}</td></tr>
      <tr class="tot"><td>${r.payable > 0 ? "Tax to pay" : "Refund expected"}</td><td class="r">${inr(Math.abs(r.payable))}</td></tr>
    </tbody></table>
    ${d.path === "salaried" ? html`<div class="cols" style="margin-top:14px"><${Money} label="Advance tax paid" value=${d.advanceTax} onChange=${(v) => set("advanceTax", v)} /><${Money} label="Self-assessment tax paid" value=${d.selfAssessment} onChange=${(v) => set("selfAssessment", v)} /></div>` : html`<${Money} label="Self-assessment tax already paid" value=${d.selfAssessment} onChange=${(v) => set("selfAssessment", v)} />`}
    ${warns.map((w, i) => html`<${Note} key=${i} kind=${i === warns.length - 1 ? "info" : "warn"}>${w}<//>`)}
    <${Disclaimer} />
    <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" onClick=${() => window.print()}>Print or save as PDF</button><button class="btn" onClick=${() => downloadJson(d, r, itr, chosen)}>Download data (JSON)</button></div>
  <//>`;
}
function downloadJson(d, r, itr, chosen) {
  const blob = new Blob([JSON.stringify({ generatedBy: "VyaparFile", fy: VF.FY.fy, ay: VF.FY.ay, form: itr.form, regime: chosen, profile: { name: d.profile.name, pan: maskPan(d.profile.pan) }, computation: r, note: "Draft. " + DISC_SHORT }, null, 2)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "vyaparfile-" + VF.FY.ay.replace(/\s/g, "") + ".json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function dueBanner() {
  const t = new Date(), due = new Date(2026, 6, 31), belated = new Date(2026, 11, 31, 23, 59, 59);
  if (t <= due) return ["info", "Due date for salaried and non-audit filers is 31 July 2026. Check the portal in case it has been extended."];
  if (t <= belated) return ["warn", "The 31 July 2026 due date has passed. You can still file a belated return until 31 December 2026, with a late fee under section 234F (₹1,000 if total income is up to ₹5 lakh, else ₹5,000) and interest on tax due."];
  return ["bad", "The belated-return window for " + VF.FY.ay + " has closed. You may still be able to file an updated return (ITR-U) under section 139(8A), with extra tax. Please consult a CA."];
}
const Steps = ({ d, set, items }) => html`<div>${items.map((s, i) => { const k = "s" + i, done = d.checks[k]; return html`<div key=${k} class=${"acc" + (done ? " done" : "")}><button onClick=${() => set("checks." + k, !done)}><span class="box">${done ? "✓" : ""}</span><span>${s[0]}</span></button><div class="body">${s[1]}${s[2] ? html` <a href=${s[2]} target="_blank" rel="noopener">Open portal</a>` : null}</div></div>`; })}<p style="color:var(--mut)">${items.filter((_, i) => d.checks["s" + i]).length} of ${items.length} steps done. Tap a step to tick it off.</p></div>`;

function Guide({ d, set }) {
  const { r, chosen } = useResult(d), itr = VF.itrForm(engineData(d), r), [kind, msg] = dueBanner(), biz = d.path === "business";
  const L = chosen === "old" ? 1 : 0;
  const fields = [["Gross salary (Schedule S)", d.path === "salaried" ? n(d.salary.gross) : 0], ["Standard deduction", r.std], ["Income from house property", r.hp], ["Income from other sources", r.other], ...(biz ? [["Presumptive business income", r.biz]] : []), ["Gross total income", r.gti], ["Total deductions (Chapter VI-A)", r.dedTotal], ["Total income", r.taxable], ["Tax payable with cess", r.total], ["TDS / taxes paid", r.paid], [r.payable > 0 ? "Net tax payable" : "Refund", Math.abs(r.payable)]];
  const steps = [
    ["Keep your documents ready", "PAN, Aadhaar (linked to PAN), Form 16, Form 26AS and AIS (download from the portal), bank interest certificates, and the bank account number where you want any refund."],
    ["Log in to the income tax portal", "Use your PAN as user ID. If you are new, register first.", "https://www.incometax.gov.in/iec/foportal/"],
    ["Start the return", "Go to e-File, then Income Tax Returns, then File Income Tax Return. Choose " + VF.FY.ay + ", mode Online, status Individual."],
    ["Choose the form: " + itr.form, "Select " + (biz ? "ITR-4" : "ITR-1") + " when the portal asks. " + (itr.reasons.length ? "Our check suggests a different form because: " + itr.reasons.join("; ") + ". Ask a CA." : "Your answers fit this form.")],
    ["Check the pre-filled data", "The portal pre-fills salary, TDS and interest from your AIS. Compare with the figures below. If they differ, find out why before you change anything."],
    ["Pick the tax regime: " + (chosen === "old" ? "Old" : "New"), chosen === "old" ? "Untick the new-regime option when the portal asks. " + (biz ? "Business income needs Form 10-IEA first." : "") : "The new regime is the default, so keep it selected."],
    ["Enter income and deductions", "Copy each figure from the table below into the matching portal field. Deductions go in the Chapter VI-A section."],
    ["Pay any balance tax", r.payable > 0 ? "You owe " + inr(r.payable) + ". Pay it as self-assessment tax (e-Pay Tax, challan 280), then enter the challan details in the return." : "Nothing to pay. " + (r.payable < 0 ? "Add your bank account (pre-validated) to receive the refund of " + inr(-r.payable) + "." : "")],
    ["Preview and submit", "Review the full computation on the portal. It should match " + inr(r.total) + " total tax. Then submit."],
    ["E-verify within 30 days", "Easiest is Aadhaar OTP. You can also use net banking or a DSC. A return is not valid until verified."],
    ["Save your acknowledgement", "Download the ITR-V/acknowledgement and the filed JSON. Keep them for at least 6 years."],
  ];
  return html`<${Card} title="File your return, step by step" sub="Filing happens on the government portal. We tell you exactly what to click and what to enter.">
    <${Note} kind=${kind}>${msg}<//>
    <${Disclaimer} />
    <${Steps} d=${d} set=${set} items=${steps} />
    <h3 style="margin-top:16px">Figures to enter on the portal</h3>
    <table class="t"><tbody>${fields.map(([l, v]) => html`<tr key=${l}><td>${l}</td><td class="r">${inr(v)}</td><td style="width:80px"><${Copy} v=${v} /></td></tr>`)}</tbody></table>
    <${Note} kind="info">VyaparFile does not submit your return for you. Direct submission needs a government-approved e-filing intermediary licence, which is on our roadmap.<//>
  <//>`;
}

/* ---------- GST steps ---------- */
function GProfile({ d, set }) {
  const g = d.gst, p = d.profile;
  return html`<${Card} title="GST profile" sub="Tell us how you are registered. Not registered yet? You only need GST above ₹40 lakh (goods) or ₹20 lakh (services) turnover, so most small shops do not.">
    <div class="cols"><${Text} label=${html`GSTIN${validGstin(p.gstin) ? html`<span class="valid"><${Icon} n="check" size=${14} /> Valid format</span>` : null}`} value=${p.gstin} placeholder="27ABCDE1234F1Z5" maxlength="15" onChange=${(v) => set("profile.gstin", v.toUpperCase())} hint=${p.gstin && !validGstin(p.gstin) ? "GSTIN should be 15 characters." : ""} /><${Text} label="Business name" value=${p.biz} onChange=${(v) => set("profile.biz", v)} /></div>
    <${Field} label="Your scheme"><select value=${g.scheme} onChange=${(e) => set("gst.scheme", e.target.value)}><option value="regular">Regular (file GSTR-1 and GSTR-3B)</option><option value="composition">Composition (pay a small flat percentage)</option></select><//>
    <${Field} label="Return period"><input type="month" value=${g.period} onChange=${(e) => set("gst.period", e.target.value)} style="max-width:220px" /><//>
    ${g.scheme === "composition" ? html`<div class="cols"><${Money} label="Turnover in the quarter" value=${g.compTurnover} onChange=${(v) => set("gst.compTurnover", v)} /><${Field} label="Composition rate"><select value=${g.compRate} onChange=${(e) => set("gst.compRate", +e.target.value)}><option value="1">1% (traders, manufacturers)</option><option value="5">5% (restaurants)</option><option value="6">6% (service providers)</option></select><//></div>` : null}
  <//>`;
}
function Rows({ d, set, list, purchases }) {
  const rows = d.gst[list], put = (next) => set("gst." + list, next), setRow = (i, k, v) => put(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return html`<div>
    ${rows.map((r, i) => html`<div key=${i} class=${"rowx" + (purchases ? " p" : "")}>
      <input type="text" placeholder="Description" value=${r.desc} onInput=${(e) => setRow(i, "desc", e.target.value)} />
      <div class="money"><span>₹</span><input inputmode="numeric" placeholder="Taxable value" value=${r.taxable === "" ? "" : Number(r.taxable).toLocaleString("en-IN")} onInput=${(e) => setRow(i, "taxable", e.target.value.replace(/[^0-9]/g, ""))} /></div>
      <select value=${r.rate} onChange=${(e) => setRow(i, "rate", +e.target.value)}>${VF.RATES.map((x) => html`<option key=${x} value=${x}>${x}%</option>`)}</select>
      <select value=${r.supply} onChange=${(e) => setRow(i, "supply", e.target.value)}><option value="intra">Same state</option><option value="inter">Other state</option></select>
      ${purchases ? html`<label class="chk" style="padding:0"><input type="checkbox" checked=${r.eligible !== false} onChange=${(e) => setRow(i, "eligible", e.target.checked)} /><span>ITC</span></label>` : null}
      <button class="btn sm ghost" onClick=${() => put(rows.filter((_, j) => j !== i))} aria-label="Remove">✕</button></div>`)}
    <button class="btn sm" onClick=${() => put([...rows, { desc: "", taxable: "", rate: 18, supply: "intra", ...(purchases ? { eligible: true } : {}) }])}>+ Add a line</button></div>`;
}
function GSales({ d, set }) {
  if (d.gst.scheme === "composition") return html`<${Card} title="Sales"><${Note} kind="info">Composition dealers do not collect tax on invoices, so there is nothing to enter here. Continue to the summary.<//><//>`;
  return html`<${Card} title="Sales in the month" sub="Add your sales grouped by GST rate. Use 'Same state' for sales within your state (CGST + SGST) and 'Other state' for IGST.">
    <${Rows} d=${d} set=${set} list="sales" /><${Note} kind="info">Current rates are 0%, 5%, 18% and 40%. Older rates (12%, 28%) are kept for past periods. Check the rate for each item with your CA.<//><//>`;
}
function GBuy({ d, set }) {
  if (d.gst.scheme === "composition") return html`<${Card} title="Purchases"><${Note} kind="info">Composition dealers cannot claim input tax credit, so nothing to enter here.<//><//>`;
  return html`<${Card} title="Purchases and input tax credit" sub="Add purchases from GST-registered suppliers. Untick ITC for items you cannot claim (personal use, food, motor cars and similar).">
    <${Rows} d=${d} set=${set} list="purchases" purchases=${true} />
    <h3 style="margin-top:16px">Credit brought forward</h3>
    <div class="cols"><${Money} label="IGST" value=${d.gst.opening.igst} onChange=${(v) => set("gst.opening.igst", v)} /><${Money} label="CGST" value=${d.gst.opening.cgst} onChange=${(v) => set("gst.opening.cgst", v)} /><${Money} label="SGST" value=${d.gst.opening.sgst} onChange=${(v) => set("gst.opening.sgst", v)} /></div><//>`;
}
function GSummary({ d }) {
  const g = VF.computeGst({ ...d.gst, sales: d.gst.sales, purchases: d.gst.purchases, opening: d.gst.opening });
  if (g.scheme === "composition") return html`<${Card} title="Composition tax"><table class="t"><tbody><tr><td>Turnover</td><td class="r">${inr(g.turnover)}</td></tr><tr><td>Rate</td><td class="r">${g.rate}%</td></tr><tr class="tot"><td>Tax to pay (CGST + SGST)</td><td class="r">${inr(g.total)}</td></tr></tbody></table><${Note} kind="info">File ${g.form}.<//><${Disclaimer} /><//>`;
  const row = (l, o) => html`<tr key=${l}><td>${l}</td><td class="r">${inr(o.igst)}</td><td class="r">${inr(o.cgst)}</td><td class="r">${inr(o.sgst)}</td><td class="r">${inr(o.igst + o.cgst + o.sgst)}</td></tr>`;
  return html`<${Card} title="Your GSTR-3B summary" sub=${"Outward taxable value " + inr(g.taxableOut) + ", eligible purchases " + inr(g.taxableIn)}>
    <div style="overflow-x:auto"><table class="t"><thead><tr><th></th><th class="r">IGST</th><th class="r">CGST</th><th class="r">SGST</th><th class="r">Total</th></tr></thead><tbody>
      ${row("Tax on sales (3.1)", g.out)}${row("Input tax credit (4A)", g.itc)}${row("Cash to pay (6.1)", g.cash)}${row("Credit carried forward", g.carry)}</tbody></table></div>
    <${Note} kind=${g.total > 0 ? "warn" : "ok"}>${g.total > 0 ? html`You need to pay <b>${inr(g.total)}</b> in cash for this period.` : html`<b>Nothing to pay in cash.</b> ${g.carryTotal > 0 ? "You carry forward " + inr(g.carryTotal) + " of credit." : ""}`}<//>
    <${Note} kind="info">Late-fee and interest are not calculated here. Draft rules: have your CA confirm before filing.<//><${Disclaimer} /><//>`;
}
function GGuide({ d, set }) {
  const g = VF.computeGst(d.gst), [y, m] = d.gst.period.split("-").map(Number), nx = (day) => new Date(y, m, day).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
  const comp = g.scheme === "composition", cash = g.cash;
  const steps = comp ? [
    ["Log in to the GST portal", "Use your GST user ID.", "https://www.gst.gov.in/"],
    ["Open CMP-08", "Services, then Returns, then Returns Dashboard. Choose the quarter and open CMP-08."],
    ["Enter your tax", "Outward supplies " + inr(g.turnover) + ". Tax payable " + inr(g.total) + " (half CGST, half SGST)."],
    ["Pay and file", "Create the challan, pay by net banking or UPI, then submit with EVC or DSC. Due by the 18th after the quarter ends."],
    ["Annual return", "File GSTR-4 once a year, due 30 April."],
  ] : [
    ["Log in to the GST portal", "Use your GST user ID.", "https://www.gst.gov.in/"],
    ["File GSTR-1 first", "Services, Returns, Returns Dashboard, choose the period, GSTR-1. Enter invoice-wise sales. Due " + nx(11) + "."],
    ["Open GSTR-3B", "Same dashboard, GSTR-3B, then Prepare Online. Due " + nx(20) + " (monthly filers; quarterly filers get 22nd or 24th)."],
    ["Fill section 3.1 and 4", "Table 3.1(a) outward taxable supplies " + inr(g.taxableOut) + ". Table 4(A) eligible ITC: IGST " + inr(g.itc.igst) + ", CGST " + inr(g.itc.cgst) + ", SGST " + inr(g.itc.sgst) + "."],
    ["Pay tax in section 6.1", g.total > 0 ? "Cash to pay: IGST " + inr(cash.igst) + ", CGST " + inr(cash.cgst) + ", SGST " + inr(cash.sgst) + ". Create the challan from the portal and pay." : "Nothing to pay in cash. Set off using your credit ledger."],
    ["Preview, submit and file", "Check the figures match the summary here. File with EVC (OTP) or DSC. File even if your sales are nil."],
    ["Keep records", "Download the return PDF. Keep invoices and returns for 6 years."],
  ];
  return html`<${Card} title="File your GST return, step by step" sub=${"Period: " + d.gst.period}><${Disclaimer} /><${Steps} d=${d} set=${set} items=${steps} /><${Note} kind="info">VyaparFile does not file on your behalf yet. Direct filing needs a GST Suvidha Provider (GSP) partnership, which is on our roadmap.<//><//>`;
}

/* ---------- shell ---------- */
function Live({ d }) {
  if (d.path === "gst") { const g = VF.computeGst(d.gst); return html`<div class="est"><small>GST payable this period</small><div class="big">${inr(g.total)}</div><div class="row"><span>Tax on sales</span><span>${inr(g.outTotal || g.total)}</span></div>${g.itcTotal != null ? html`<div class="row"><span>Input credit</span><span>${inr(g.itcTotal)}</span></div>` : null}</div>`; }
  const { r, chosen } = useResult(d);
  return html`<div class="est"><small>${r.payable > 0 ? "Estimated tax to pay" : "Estimated refund"}</small><div class="big">${inr(Math.abs(r.payable))}</div>
    <div class="row"><span>Regime</span><span>${chosen === "old" ? "Old" : "New"}</span></div><div class="row"><span>Taxable income</span><span>${inr(r.taxable)}</span></div><div class="row"><span>Total tax</span><span>${inr(r.total)}</span></div><div class="row"><span>Paid so far</span><span>${inr(r.paid)}</span></div></div>`;
}
const SCREENS = { profile: Profile, form16: Form16Step, income: Income, business: BusinessStep, deductions: Deductions, compare: Compare, review: Review, guide: Guide, gprofile: GProfile, gsales: GSales, gbuy: GBuy, gsummary: GSummary, gguide: GGuide };

function Wizard({ d, set, update, go, exit, user, onVerified }) {
  const flow = FLOWS[d.path], cur = flow[d.step] || flow[0], Screen = SCREENS[cur[0]], last = d.step === flow.length - 1;
  const gated = (cur[0] === "guide" || cur[0] === "gguide") && !user;       // filing steps need a verified name and phone
  const pct = Math.round(((d.step + 1) / flow.length) * 100), left = Math.max(1, (flow.length - d.step - 1) * 2);
  useEffect(() => { window.scrollTo(0, 0); }, [d.step]);
  return html`<div class="wrap"><div class="wizhead"><div class="wizmeta"><span>Step ${d.step + 1} of ${flow.length}: <b>${cur[1]}</b></span><span>${last ? "Last step" : "About " + left + " min left"}</span></div>
      <div class="track" role="progressbar" aria-label="Progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${pct}><div class="fill" style=${"width:" + pct + "%"}></div></div></div>
    <div class="layout">
      <ol class="steps" aria-label="Steps">${flow.map(([k, label], i) => html`<li key=${k} aria-current=${i === d.step ? "step" : null} class=${i === d.step ? "on" : i < d.step ? "done" : ""} onClick=${() => i < d.step && go(i)}><span class="n">${i < d.step ? html`<${Icon} n="check" size=${14} />` : i + 1}</span><span class="t">${label}</span></li>`)}</ol>
      <div class="enter" key=${cur[0] + (gated ? "-gate" : "")}>${gated ? html`<${VerifyCard} onDone=${onVerified} defaultName=${d.profile.name} source=${d.path} />` : html`<${Screen} d=${d} set=${set} update=${update} />`}
        <div class="nav"><button class="btn" onClick=${() => (d.step === 0 ? exit() : go(d.step - 1))}>\u2190 ${d.step === 0 ? "Home" : "Back"}</button>${gated ? null : last ? html`<button class="btn primary" onClick=${exit}>Done</button>` : html`<button class="btn primary" onClick=${() => go(d.step + 1)}>Continue \u2192</button>`}</div></div>
      <div class="side"><${Live} d=${d} /><div class="secure"><${Icon} n="lock" size=${18} /><span>Your tax details stay on this device. Only your name and phone are shared, to verify you.</span></div></div></div>
    <div class="mbar"><span>${d.path === "gst" ? "GST payable" : "Tax estimate"}</span><b><${MiniLive} d=${d} /></b></div></div>`;
}
function MiniLive({ d }) { if (d.path === "gst") return inr(VF.computeGst(d.gst).total); const { r } = useResult(d); return (r.payable > 0 ? "Pay " : "Refund ") + inr(Math.abs(r.payable)); }

function Pricing({ back }) {
  return html`<div class="wrap sec" style="padding-top:34px"><h1>Simple, nominal pricing</h1><p style="color:var(--mut)">Planned plans for when VyaparFile launches as a service. Today the full tool is free to try and nothing is charged.</p>
    <div class="plans">
      <div class="plan"><h3>Free</h3><div class="price">₹0</div><ul><li>Tax calculator, old vs new regime</li><li>Form 16 reading</li><li>Step-by-step guides</li></ul></div>
      <div class="plan hot"><h3>Salaried</h3><div class="price">₹199 <small>per return</small></div><ul><li>Everything in Free</li><li>Saved returns and previous years</li><li>PDF summary for your records</li><li>Reminders before due dates</li></ul></div>
      <div class="plan"><h3>Business</h3><div class="price">₹499 <small>per month</small></div><ul><li>Monthly GSTR-1 and 3B workings</li><li>ITR-4 presumptive filing</li><li>Invoice and purchase import</li><li>Up to 3 team members</li></ul></div>
      <div class="plan"><h3>CA / Accountant</h3><div class="price">Custom</div><ul><li>Many clients in one dashboard</li><li>Review and approve before filing</li></ul></div>
    </div><p class="foot">Prices are placeholders and may change before launch.</p><button class="btn" onClick=${back}>← Back</button></div>`;
}

function Landing({ start, pricing, security }) {
  const Path = ({ k, icon, t, p }) => html`<button class="path" onClick=${() => start(k)}><span class="path-ic"><${Icon} n=${icon} size=${26} /></span><h3>${t}</h3><p>${p}</p><span class="go">Start <${Icon} n="arrow" size=${16} /></span></button>`;
  const Step = ({ i, t, p }) => html`<div class="tile"><span class="num">${i}</span><b>${t}</b><p>${p}</p></div>`;
  return html`<div>
    <section class="bannersec"><div class="wrap"><div class="banner"><img src="assets/banner.jpg" width="1400" height="933" alt="VyaparAI: file GST and taxes, made easier for you" fetchpriority="high" /></div>
      <div class="paths" id="paths">
        <${Path} k="salaried" icon="briefcase" t="I am a salaried person" p="Upload Form 16. We fill your salary, deductions and TDS, then guide you to file ITR-1." />
        <${Path} k="business" icon="store" t="I run a shop or business" p="Simple tax for traders and professionals (ITR-4). No books needed." />
        <${Path} k="gst" icon="receipt" t="I need to file GST" p="Work out your GSTR-3B: tax on sales, input credit and cash to pay." /></div></div></section>
    <div class="wrap">
      <div class="trust"><span><${Icon} n="lock" size=${18} /> Tax details stay on your device</span><span><${Icon} n="scale" size=${18} /> Old vs new regime compared</span><span><${Icon} n="check" size=${18} /> Free to try</span><span><${Icon} n="file" size=${18} /> ${VF.FY.ay}</span></div>
      <div class="sec"><h2>How it works</h2><div class="grid4"><${Step} i="1" t="Tell us about you" p="A few plain questions. No tax jargon." /><${Step} i="2" t="Upload or type" p="Your Form 16 is read on your device." /><${Step} i="3" t="Compare" p="Old and new regime side by side." /><${Step} i="4" t="File" p="Verify your number, then follow the checklist." /></div></div>
      <div class="sec about"><div><h2>Part of VyaparAI</h2><p class="sub">VyaparAI is a multi-business support app for small businesses: customers, orders, inventory, sales, payments and now tax filing.</p><button class="btn" onClick=${security}><${Icon} n="shield" size=${16} /> How we protect your data</button> <button class="btn ghost" onClick=${pricing}>Planned pricing</button></div><img class="emblem" src="assets/emblem.jpg" width="900" height="900" loading="lazy" alt="VyaparAI serves every kind of small business" /></div>
      <div class="sec faq"><h2>Common questions</h2>
        <details><summary>Can VyaparFile file my return for me?</summary><p>Not yet. It prepares your figures and guides each step. You submit on the official portal.</p></details>
        <details><summary>Is my Form 16 uploaded anywhere?</summary><p>No. It is read inside your browser. We only ask for your name and mobile number, to verify you before the filing steps.</p></details>
        <details><summary>Are the tax rules checked?</summary><p>They follow ${VF.FY.fy} but are still awaiting a CA review. Treat the numbers as a careful draft and verify before you submit.</p></details></div>
      <div class="foot"><${Disclaimer} /></div></div></div>`;
}

function SecurityView({ prot, protect, unprotect, clear, back, user, signOut, deleteContact }) {
  const [a, setA] = useState(""), [b, setB] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const submit = async () => { if (a.length < 6) return setErr("Use at least 6 characters."); if (a !== b) return setErr("The two passcodes do not match."); setBusy(true); try { await protect(a); setA(""); setB(""); setErr(""); } catch { setErr("This browser could not set up encryption."); } setBusy(false); };
  const Item = ({ icon, t, p }) => html`<div class="feat"><span class="feat-ic"><${Icon} n=${icon} size=${22} /></span><b>${t}</b><p>${p}</p></div>`;
  return html`<div class="wrap sec" style="padding-top:34px"><h1>Security and privacy</h1><p class="sub">What this app does with your data, and what it cannot do.</p>
    <div class="grid4">
      <${Item} icon="lock" t="Tax details stay on your device" p="Your Form 16, income and tax figures are read and calculated in your browser. They are never sent to us." />
      <${Item} icon="key" t="What we do collect" p="Only your name, mobile number, the time you verified and your consent. We use them to verify you and to contact you about your filing." />
      <${Item} icon="file" t="Safe file reading" p="Form 16 files must be genuine PDFs under 10 MB and 20 pages. The PDF engine runs with script features turned off." />
      <${Item} icon="shield" t="Encrypted if you choose" p="Without a passcode your tax data lives only in this tab. With a passcode it is encrypted (AES-256-GCM) on this device." />
      <${Item} icon="zap" t="Auto-clear" p="After 15 minutes of no activity the app clears your tax data, or locks it if you set a passcode." />
      <${Item} icon="trash" t="You are in control" p="Delete your tax data or your contact details at any time. PAN is masked on review screens, printouts and exports." /></div>
    <div class="card"><h2>Your contact details</h2>${user ? html`<p>Verified as <b>${user.name}</b>, ${user.phone}.</p><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn" onClick=${signOut}>Sign out on this device</button><button class="btn danger" onClick=${deleteContact}><${Icon} n="trash" size=${16} /> Delete my details from VyaparAI</button></div>` : html`<p style="color:var(--mut)">You have not verified yet. You will be asked just before the filing steps.</p>`}</div>
    <div class="card"><h2>Protect saved tax data with a passcode</h2>
      ${!CAN_CRYPTO ? html`<${Note} kind="warn">This browser does not support the encryption we use, so saving is switched off. Your data stays in this tab only.<//>` : prot ? html`<${Note} kind="ok">Saved data on this device is <b>encrypted</b>. You will be asked for the passcode when you return.<//><button class="btn" onClick=${unprotect}>Remove passcode and encrypted copy</button>` : html`<p style="color:var(--mut)">Keep your return between visits without leaving it readable on this device. If you forget the passcode we cannot recover your data.</p>
        <div class="cols"><${Field} label="New passcode"><input type="password" autocomplete="new-password" value=${a} onInput=${(e) => setA(e.target.value)} /><//><${Field} label="Repeat passcode"><input type="password" autocomplete="new-password" value=${b} onInput=${(e) => setB(e.target.value)} /><//></div>
        ${err ? html`<${Note} kind="bad">${err}<//>` : null}<button class="btn primary" onClick=${submit} disabled=${busy || !a}>${busy ? "Encrypting..." : "Encrypt and save"}</button>`}</div>
    <div class="card"><h2>Delete my tax data</h2><p>Removes everything you entered from this browser, including any encrypted copy.</p><button class="btn danger" onClick=${clear}><${Icon} n="trash" size=${16} /> Delete tax data</button></div>
    <${Note} kind="info">No app can protect you from a device that already has malware, or from someone watching your screen. On a shared or public computer, use a private window and delete your data when you finish.<//>
    <button class="btn" onClick=${back}>\u2190 Back</button></div>`;
}

function LockScreen({ onUnlock, reset }) {
  const [p, setP] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const run = async () => { setBusy(true); setErr(""); try { onUnlock(await Vault.unlock(p)); } catch { setErr("Wrong passcode. Please try again."); setBusy(false); } };
  return html`<div class="lock"><div class="lockcard"><div class="big"><${Icon} n="lock" size=${28} /></div><h2>Unlock VyaparFile</h2><p style="color:var(--mut)">Your saved return is encrypted on this device.</p>
    <input type="password" placeholder="Passcode" autoFocus value=${p} onInput=${(e) => setP(e.target.value)} onKeyDown=${(e) => e.key === "Enter" && p && run()} />
    ${err ? html`<div class="note bad"><${Icon} n="alert" size=${18} /><div>${err}</div></div>` : null}
    <button class="btn primary lg" style="width:100%" onClick=${run} disabled=${busy || !p}>${busy ? "Unlocking..." : "Unlock"}</button>
    <p style="margin:14px 0 0"><button class="btn sm ghost" onClick=${() => confirm("Delete the saved data and start fresh?") && reset()}>Forgot passcode? Delete saved data</button></p></div></div>`;
}

function renderPrint(pr, d) {
  const el = document.getElementById("printArea"); if (!el) return;
  const mk = (tag, text) => { const e = document.createElement(tag); if (text != null) e.textContent = text; return e; };   // textContent only: no HTML injection
  el.replaceChildren();
  if (!pr) { el.append(mk("p", "Open a tax return to print its summary.")); return; }
  el.append(mk("h1", "VyaparFile summary: " + VF.FY.ay), mk("p", [d.profile.name, maskPan(d.profile.pan), pr.chosen + " regime", "DRAFT, verify before filing"].filter(Boolean).join(" | ")));
  const t = mk("table"), hr = mk("tr"); hr.append(mk("th", "Item"), mk("th", "Amount")); t.append(hr);
  ROWS.forEach(([l, k]) => { const r = mk("tr"); r.append(mk("td", l), mk("td", VF.inr(pr.r[k]))); t.append(r); });
  el.append(t, mk("p", "Disclaimer: " + DISC_SHORT));
}

function App({ initial, onLock }) {
  const [d, setD] = useState(() => initial || blank());
  const [view, setView] = useState(initial && initial.path ? "wizard" : "home");
  const [prot, setProt] = useState(!!Vault.key);
  const [user, setUser] = useState(() => UserStore.get());
  const [theme, flipTheme] = useTheme();
  const dRef = useRef(d), saveT = useRef(0);
  dRef.current = d;
  useEffect(() => { clearTimeout(saveT.current); saveT.current = setTimeout(() => { try { if (Vault.key) Vault.save(d); else if (d.path) sessionStorage.setItem(Vault.SESSION, JSON.stringify(d)); } catch {} }, 300); }, [d]);
  useEffect(() => {   // auto-clear (or lock) after 15 minutes without activity
    let t; const LIMIT = 15 * 60 * 1000;
    const fire = async () => {
      if (Vault.key) { try { await Vault.save(dRef.current); } catch {} Vault.lockKey(); onLock(); }
      else if (dRef.current.path) { try { sessionStorage.removeItem(Vault.SESSION); } catch {} setD(blank()); setView("home"); toast("Cleared after 15 minutes of inactivity to protect your data.", "warn"); }
    };
    const reset = () => { clearTimeout(t); t = setTimeout(fire, LIMIT); }, evs = ["mousemove", "keydown", "touchstart", "click", "scroll"];
    evs.forEach((e) => window.addEventListener(e, reset, { passive: true })); reset();
    return () => { clearTimeout(t); evs.forEach((e) => window.removeEventListener(e, reset)); };
  }, []);
  const pr = d.path && d.path !== "gst" ? useResult(d) : null;
  useEffect(() => { renderPrint(pr, d); }, [d]);
  const set = (path, val) => setD((p) => upd(p, path, val));
  const update = (fn) => setD(fn);
  const go = (i) => setD((p) => ({ ...p, step: i }));
  const start = (path) => { setD((p) => (p.path === path ? p : { ...blank(), path, profile: { ...blank().profile, name: p.profile.name, pan: p.profile.pan } })); setView("wizard"); };
  const protect = async (pass) => { await Vault.create(pass, dRef.current); setProt(true); toast("Your saved data is now encrypted."); };
  const unprotect = () => { Vault.remove(); setProt(false); try { sessionStorage.setItem(Vault.SESSION, JSON.stringify(dRef.current)); } catch {} toast("Passcode removed. Data now stays in this tab only.", "warn"); };
  const clear = () => { if (!confirm("Delete everything you entered on this device?")) return; try { sessionStorage.removeItem(Vault.SESSION); } catch {} Vault.remove(); setProt(false); setD(blank()); setView("home"); toast("Your tax data was deleted from this device."); };
  const onVerified = (u) => { UserStore.set(u); setUser(u); setD((p) => (p.profile.name ? p : upd(p, "profile.name", u.name))); toast("Verified. Your filing steps are unlocked."); };
  const signOut = () => { UserStore.clear(); setUser(null); toast("Signed out on this device."); };
  const deleteContact = async () => {
    if (!user || !confirm("Delete your name and phone number from VyaparAI?")) return;
    const r = await api("delete", { token: user.token });
    if (r.ok) { UserStore.clear(); setUser(null); toast("Your details were deleted from VyaparAI."); } else toast("Could not delete right now. Please try again.", "bad");
  };
  const home = () => setView("home"), back = () => setView(d.path ? "wizard" : "home");
  return html`<div><a class="sr" href="#main">Skip to content</a>
    <header class="top"><div class="wrap"><button class="brand" onClick=${home} aria-label="VyaparAI VyaparFile home"><img class="brandlogo" src="assets/logo.png" width="345" height="200" alt="VyaparAI" /><span class="brandsub">File</span></button><span class="pill">${VF.FY.ay}</span>
      <nav><button class="navbtn" onClick=${() => setView("pricing")}>Pricing</button><button class="navbtn" onClick=${() => setView("security")}><${Icon} n=${prot ? "lock" : "shield"} size=${16} /><span class="lbl2">Security</span></button>${d.path ? html`<button class="navbtn" onClick=${() => setView("wizard")}>Continue</button>` : null}${user ? html`<span class="userchip" title=${user.phone}><span class="av">${user.name.slice(0, 1).toUpperCase()}</span><span class="lbl2">${user.name.split(" ")[0]}</span></span>` : null}<button class="navbtn iconbtn" onClick=${flipTheme} aria-label="Switch colour theme"><${Icon} n=${theme === "dark" ? "sun" : "moon"} size=${18} /></button></nav></div></header>
    <main id="main">${view === "home" ? html`<${Landing} start=${start} pricing=${() => setView("pricing")} security=${() => setView("security")} />` : view === "pricing" ? html`<${Pricing} back=${back} />` : view === "security" ? html`<${SecurityView} prot=${prot} protect=${protect} unprotect=${unprotect} clear=${clear} back=${back} user=${user} signOut=${signOut} deleteContact=${deleteContact} />` : html`<${Wizard} d=${d} set=${set} update=${update} go=${go} exit=${home} user=${user} onVerified=${onVerified} />`}</main></div>`;
}

function Root() {
  const [boot, setBoot] = useState(() => {
    if (Vault.exists()) return { locked: true };
    try { const s = JSON.parse(sessionStorage.getItem(Vault.SESSION)); if (s && s.path) return { data: { ...blank(), ...s } }; } catch {}
    return { data: null };
  });
  return html`<div>${boot.locked ? html`<${LockScreen} onUnlock=${(data) => setBoot({ data: { ...blank(), ...data } })} reset=${() => { Vault.remove(); setBoot({ data: null }); }} />` : html`<${App} initial=${boot.data} onLock=${() => setBoot({ locked: true })} />`}<${ToastHost} /></div>`;
}
ReactDOM.createRoot(document.getElementById("root")).render(html`<${Root} />`);
