// Small static server for local use: node scripts/serve.js  (default http://localhost:5180)
// Sends the same security headers you should configure on any real host (nginx, Cloudflare, Netlify ...).
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..", "app"), port = +process.env.PORT || 5180;
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp" };
const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://script.google.com https://script.googleusercontent.com; worker-src 'self' blob:; base-uri 'none'; form-action 'none'; object-src 'none'; frame-ancestors 'none'";
const headers = {
  "Content-Security-Policy": CSP,
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Cache-Control": "no-cache",
};
http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405, headers); return res.end(); }
  let p; try { p = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { res.writeHead(400, headers); return res.end(); }
  const f = path.normalize(path.join(root, p === "/" ? "index.html" : p));
  if (f !== root && !f.startsWith(root + path.sep)) { res.writeHead(403, headers); return res.end(); }
  fs.readFile(f, (e, b) => {
    if (e) { res.writeHead(404, headers); return res.end("Not found"); }
    res.writeHead(200, { ...headers, "Content-Type": types[path.extname(f)] || "application/octet-stream" });
    res.end(req.method === "HEAD" ? undefined : b);
  });
}).listen(port, "127.0.0.1", () => console.log("VyaparFile on http://localhost:" + port));
