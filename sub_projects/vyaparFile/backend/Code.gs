/**
 * VyaparFile verification backend (Google Apps Script).
 *
 * Deploy it from the vyaparaitraders@gmail.com account: it then creates and owns the Google Sheet of customers.
 * What it does: sends a 6-digit OTP on WhatsApp or SMS, checks it, and saves ONLY name, phone and consent to the sheet.
 * It never receives Form 16 data, PAN, income or any tax figures.
 * Setup steps are in backend/SETUP.md. Secrets (API keys) live in Script Properties, never in this file or the web app.
 */

var CFG = {
  SHEET_NAME: "Users",
  OTP_TTL: 300,        // seconds an OTP stays valid
  MAX_TRIES: 5,        // wrong guesses before the code is burned
  SEND_LIMIT: 3,       // OTPs per phone ...
  SEND_WINDOW: 600,    // ... per 10 minutes
  DAILY_CAP: 500,      // total OTPs per day (protects your WhatsApp/SMS bill)
  TOKEN_DAYS: 30,      // how long a verified session lasts on the customer's device
};
var HEADERS = ["Name", "Phone", "Verified via", "First verified", "Last verified", "Times verified", "Consent", "Source", "Plan"];

// Run this once from the editor (Run > setup) to authorise the script and create the Google Sheet. The link appears in the log.
function setup() { Logger.log("Users sheet: " + sheet_().getParent().getUrl()); }

// ---------- web app entry points ----------
function doGet() { return json_({ ok: true, service: "vyaparfile-verify" }); }

function doPost(e) {
  try {
    var p = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    switch (p.action) {
      case "send": return json_(handleSend_(p));
      case "verify": return json_(handleVerify_(p));
      case "check": return json_(handleCheck_(p));
      case "delete": return json_(handleDelete_(p));
      default: return json_(err_("bad_request"));
    }
  } catch (ex) {
    return json_(err_("server_error"));
  }
}

// ---------- handlers ----------
function handleSend_(p) {
  var name = cleanName_(p.name), phone = normPhone_(p.phone), channel = p.channel === "sms" ? "sms" : "whatsapp";
  if (p.website) return { ok: true, ttl: CFG.OTP_TTL };           // honeypot field: bots fill it, people never see it
  if (!name) return err_("invalid_name");
  if (!phone) return err_("invalid_phone");
  if (p.consent !== true) return err_("consent_required");
  if (p.terms !== true) return err_("terms_required");           // must also accept the disclaimer
  var c = cache_(), rlKey = "rl:" + phone, n = Number(c.get(rlKey)) || 0;
  if (n >= CFG.SEND_LIMIT) return err_("too_many");
  if (bumpDaily_() > CFG.DAILY_CAP) return err_("busy");
  var otp = randomOtp_();
  c.put(rlKey, String(n + 1), CFG.SEND_WINDOW);
  c.put("otp:" + phone, JSON.stringify({ h: hmac_(otp + ":" + phone), name: name, channel: channel, tries: 0, exp: Date.now() + CFG.OTP_TTL * 1000 }), CFG.OTP_TTL);
  if (!sendOtp_(phone, otp, channel)) { c.remove("otp:" + phone); return err_("send_failed"); }
  return { ok: true, ttl: CFG.OTP_TTL };
}

function handleVerify_(p) {
  var phone = normPhone_(p.phone), otp = String(p.otp || "").replace(/\D/g, "");
  if (!phone || otp.length !== 6) return err_("invalid_code");
  var c = cache_(), raw = c.get("otp:" + phone);
  if (!raw) return err_("expired");
  var e = JSON.parse(raw), left = Math.floor((e.exp - Date.now()) / 1000);
  if (left <= 0) { c.remove("otp:" + phone); return err_("expired"); }
  if (e.tries >= CFG.MAX_TRIES) { c.remove("otp:" + phone); return err_("locked"); }
  if (!safeEq_(e.h, hmac_(otp + ":" + phone))) {
    e.tries++;
    if (e.tries >= CFG.MAX_TRIES) { c.remove("otp:" + phone); return err_("locked"); }
    c.put("otp:" + phone, JSON.stringify(e), left);                // keep the original expiry
    return err_("wrong_code");
  }
  c.remove("otp:" + phone);
  upsertUser_(e.name, phone, e.channel, cleanSource_(p.source));
  var exp = Math.floor(Date.now() / 1000) + 86400 * CFG.TOKEN_DAYS;
  return { ok: true, name: e.name, exp: exp, token: makeToken_(phone, exp) };
}

function handleCheck_(p) {
  var t = readToken_(p.token);
  return t ? { ok: true, exp: t.exp } : err_("invalid_token");
}

function handleDelete_(p) {      // "delete my details" (DPDP right to erasure)
  var t = readToken_(p.token);
  if (!t) return err_("invalid_token");
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var sh = sheet_(), row = findRow_(sh, t.phone);
    if (row) sh.deleteRow(row);
  } finally { lock.releaseLock(); }
  return { ok: true };
}

// ---------- sheet ----------
function sheet_() {
  var id = prop_("SPREADSHEET_ID"), ss, created = false;
  if (id) ss = SpreadsheetApp.openById(id);
  else { ss = SpreadsheetApp.create("VyaparFile Users"); created = true; PropertiesService.getScriptProperties().setProperty("SPREADSHEET_ID", ss.getId()); }
  var sh = ss.getSheetByName(CFG.SHEET_NAME);
  if (!sh) { if (created && ss.getSheets().length === 1) { sh = ss.getSheets()[0]; sh.setName(CFG.SHEET_NAME); } else sh = ss.insertSheet(CFG.SHEET_NAME); }
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS); sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
    sh.getRange("B:B").setNumberFormat("@");                      // phone as text, so Sheets never treats it as a formula or number
  }
  return sh;
}
function findRow_(sh, phone) {
  var n = sh.getLastRow(); if (n < 2) return 0;
  var vals = sh.getRange(2, 2, n - 1, 1).getValues(), key = "+91" + phone;
  for (var i = 0; i < vals.length; i++) if (String(vals[i][0]) === key) return i + 2;
  return 0;
}
function upsertUser_(name, phone, channel, source) {
  var lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    var sh = sheet_(), row = findRow_(sh, phone), now = new Date(), via = channel === "sms" ? "SMS" : "WhatsApp";
    if (row) {
      var cur = sh.getRange(row, 1, 1, HEADERS.length).getValues()[0];
      sh.getRange(row, 1, 1, 6).setValues([[name, "+91" + phone, via, cur[3], now, (Number(cur[5]) || 0) + 1]]);
    } else {
      sh.appendRow([name, "+91" + phone, via, now, now, 1, "Contact + disclaimer accepted, " + now.toISOString(), source, ""]);
    }
  } finally { lock.releaseLock(); }
}

// ---------- OTP delivery ----------
function sendOtp_(phone, otp, channel) {
  try { return channel === "sms" ? sendSms_(phone, otp) : sendWhatsApp_(phone, otp); } catch (e) { return false; }
}
// Needs a WhatsApp Business "authentication" template with a copy-code button. See SETUP.md.
function sendWhatsApp_(phone, otp) {
  var token = prop_("WA_TOKEN"), pid = prop_("WA_PHONE_ID");
  if (!token || !pid) return false;
  var res = UrlFetchApp.fetch("https://graph.facebook.com/v21.0/" + pid + "/messages", {
    method: "post", contentType: "application/json", muteHttpExceptions: true, headers: { Authorization: "Bearer " + token },
    payload: JSON.stringify({ messaging_product: "whatsapp", to: "91" + phone, type: "template", template: { name: prop_("WA_TEMPLATE") || "vyaparfile_otp", language: { code: prop_("WA_LANG") || "en" },
      components: [{ type: "body", parameters: [{ type: "text", text: otp }] }, { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: otp }] }] } }),
  });
  return ok2xx_(res);
}
// MSG91 OTP API. India SMS needs a DLT-registered sender and template. See SETUP.md.
function sendSms_(phone, otp) {
  var key = prop_("MSG91_AUTHKEY"), tpl = prop_("MSG91_TEMPLATE_ID");
  if (!key || !tpl) return false;
  var res = UrlFetchApp.fetch("https://control.msg91.com/api/v5/otp?template_id=" + encodeURIComponent(tpl) + "&mobile=91" + phone + "&otp=" + otp,
    { method: "post", muteHttpExceptions: true, headers: { authkey: key, "Content-Type": "application/json" }, payload: "{}" });
  return ok2xx_(res);
}
function ok2xx_(res) { var c = res.getResponseCode(); return c >= 200 && c < 300; }

// ---------- helpers ----------
function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k) || ""; }
function cache_() { return CacheService.getScriptCache(); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function err_(code) { return { ok: false, error: code }; }
function normPhone_(raw) {
  var d = String(raw || "").replace(/[\s\-()]/g, "");
  if (/^\+?91\d{10}$/.test(d)) d = d.replace(/^\+?91/, ""); else if (/^0\d{10}$/.test(d)) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : "";
}
function cleanName_(raw) {
  var n = String(raw || "").replace(/\s+/g, " ").trim();
  return /^[A-Za-zÀ-ɏऀ-ॿ][A-Za-zÀ-ɏऀ-ॿ .'\-]{1,59}$/.test(n) ? n : "";   // letters only: blocks =, +, @ (spreadsheet formulas)
}
function cleanSource_(s) { return String(s || "web").replace(/[^A-Za-z0-9_\-]/g, "").slice(0, 40) || "web"; }
function randomOtp_() {
  var hex = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
  return ("000000" + (parseInt(hex.slice(0, 12), 16) % 1000000)).slice(-6);
}
function secret_() {
  var s = prop_("HMAC_SECRET");
  if (!s) { s = (Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ""); PropertiesService.getScriptProperties().setProperty("HMAC_SECRET", s); }
  return s;
}
function hmac_(msg) { return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(msg, secret_())); }
function safeEq_(a, b) { if (a.length !== b.length) return false; var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
function makeToken_(phone, exp) { var body = phone + "." + exp; return body + "." + hmac_("t:" + body); }
function readToken_(tok) {
  var parts = String(tok || "").split(".");
  if (parts.length !== 3 || !/^\d{10}$/.test(parts[0]) || !/^\d+$/.test(parts[1])) return null;
  if (!safeEq_(parts[2], hmac_("t:" + parts[0] + "." + parts[1]))) return null;
  if (Number(parts[1]) < Math.floor(Date.now() / 1000)) return null;
  return { phone: parts[0], exp: Number(parts[1]) };
}
function bumpDaily_() {
  var key = "daily_" + new Date().toISOString().slice(0, 10), props = PropertiesService.getScriptProperties();
  var n = (Number(props.getProperty(key)) || 0) + 1; props.setProperty(key, String(n)); return n;
}
