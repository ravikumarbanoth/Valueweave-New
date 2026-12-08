#!/usr/bin/env node
// A minimal static host for a static export, with Cloudflare Pages semantics.
// For local and CI verification only; nothing here is deployed.
//
//   node scripts/static/serve-static.mjs --dir <out> --port 3003
//
//   - _redirects: exact-path rules ("/from /to 301"), applied first;
//   - clean URLs: /path serves /path.html (or /path/index.html);
//   - anything else: 404.html with HTTP 404.

import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const DIR = path.resolve(arg("--dir") || "out");
const PORT = Number(arg("--port") || 3003);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json",
  ".txt": "text/plain; charset=utf-8", ".xml": "application/xml", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon",
  ".woff2": "font/woff2", ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg" };

const rules = new Map(fs.readFileSync(path.join(DIR, "_redirects"), "utf8").split("\n")
  .filter((l) => l && !l.startsWith("#")).map((l) => l.split(/\s+/)).map(([from, to, status]) => [from, { to, status: Number(status) }]));

const file = (p) => {
  const candidates = p === "/" ? ["index.html"] : [p, `${p}.html`, path.join(p, "index.html")];
  for (const c of candidates) {
    const f = path.join(DIR, c);
    if (f.startsWith(DIR) && fs.existsSync(f) && fs.statSync(f).isFile()) return f;
  }
  return null;
};

http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  const p = decodeURIComponent(url.pathname);
  const rule = rules.get(p);
  if (rule) { res.writeHead(rule.status, { Location: rule.to }); return res.end(); }
  const f = file(p);
  if (f) { res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); return fs.createReadStream(f).pipe(res); }
  res.writeHead(404, { "Content-Type": TYPES[".html"] });
  fs.createReadStream(path.join(DIR, "404.html")).pipe(res);
}).listen(PORT, () => console.log(`serving ${DIR} on http://localhost:${PORT} (${rules.size} redirects)`));
