#!/usr/bin/env node
// Reviewed contact details (Phase 5). Runs before every build.
//
//   node scripts/static/contacts.mjs                    check
//   node scripts/static/contacts.mjs --accept <value> [<value> ...]
//                                                       record a contact detail a
//                                                       reviewer has confirmed is a
//                                                       public, official contact
//
// Research articles legitimately publish official contacts (helplines, RSETI
// and KVIC offices). Everything else that looks like personal data must not
// reach the site. So every email, phone, Aadhaar- or PAN-like value anywhere in
// content/ or data/ must be listed in content/site/published-contacts.json,
// which a person reviews. A new value — a personal phone pasted into an article,
// an editor's email in a CMS export — fails the build (and CI on every pull
// request) until someone accepts it on purpose. Secrets (JWTs, service-role,
// Supabase project URLs, private keys) fail outright and cannot be accepted.

import fs from "node:fs";
import path from "node:path";
import { matchesOf } from "./scan.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
const LIST = path.join(ROOT, "content", "site", "published-contacts.json");
const SECRET = new Set(["JWT", "service-role reference", "Supabase URL", "private key"]);
const walk = (d) => fs.readdirSync(d, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

export function contentFiles(root = ROOT) {
  return [path.join(root, "content"), path.join(root, "data")].flatMap(walk)
    .filter((f) => /\.(mdx|md|json)$/.test(f))
    .filter((f) => !f.includes(`${path.sep}_import${path.sep}`) && f !== path.join(root, "content", "site", "published-contacts.json"));
}

export function loadPublishedContacts(root = ROOT) {
  const file = path.join(root, "content", "site", "published-contacts.json");
  return new Set(JSON.parse(fs.readFileSync(file, "utf8")).contacts.map((c) => c.value));
}

function scan() {
  const found = new Map(); // value -> { kind, files:Set }
  const secrets = [];
  for (const f of contentFiles()) {
    const rel = path.relative(ROOT, f);
    for (const m of matchesOf(fs.readFileSync(f, "utf8"))) {
      if (SECRET.has(m.kind)) { secrets.push(`${rel}: ${m.kind} (${m.value.slice(0, 4)}…)`); continue; }
      if (!found.has(m.value)) found.set(m.value, { kind: m.kind, files: new Set() });
      found.get(m.value).files.add(rel);
    }
  }
  return { found, secrets };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const list = JSON.parse(fs.readFileSync(LIST, "utf8"));
  const { found, secrets } = scan();
  const accept = process.argv.includes("--accept") ? process.argv.slice(process.argv.indexOf("--accept") + 1) : [];
  if (accept.length) {
    const have = new Set(list.contacts.map((c) => c.value));
    for (const v of accept) {
      if (!found.has(v)) { console.error(`--accept ${v}: not found in content/ or data/`); process.exit(1); }
      if (!have.has(v)) list.contacts.push({ kind: found.get(v).kind, value: v, first_seen_in: [...found.get(v).files].sort()[0] });
    }
    list.contacts.sort((a, b) => a.kind.localeCompare(b.kind) || a.value.localeCompare(b.value));
    fs.writeFileSync(LIST, JSON.stringify(list, null, 2) + "\n");
    console.log(`accepted ${accept.length} value(s)`);
  }
  const allowed = new Set(list.contacts.map((c) => c.value));
  const unreviewed = [...found].filter(([v]) => !allowed.has(v));
  const unused = list.contacts.filter((c) => !found.has(c.value));
  for (const c of unused) console.log(`  note: ${c.kind} ${c.value.slice(0, 4)}… is accepted but no longer appears in the content`);
  if (secrets.length || unreviewed.length) {
    console.error(`contact review FAILED:\n  ` + [
      ...secrets.map((s) => `secret: ${s}`),
      ...unreviewed.map(([v, x]) => `unreviewed ${x.kind} "${v}" in ${[...x.files].join(", ")}`),
    ].join("\n  ") + (unreviewed.length ? `\n\nIf a value is a public, official contact, record it with:\n  node scripts/static/contacts.mjs --accept ${unreviewed.map(([v]) => JSON.stringify(v)).join(" ")}\nOtherwise remove it from the content.` : ""));
    process.exit(1);
  }
  console.log(`contact review passed: ${found.size} contact details in content, all reviewed (${list.contacts.length} accepted)`);
}
