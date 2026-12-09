// Personal-data and secret patterns shared by the static validators.

const ALLOWED_EMAILS = new Set(["valueweave.team@gmail.com"]);
const PATTERNS = [
  ["email", /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g],
  ["mobile number", /(?<![\w-])(?:\+?91[\s-]?)?[6-9]\d{9}(?![\w-])/g],
  ["landline number", /(?<![\w-])0\d{2,4}[\s-]\d{6,8}(?![\w-])/g],
  ["Aadhaar-like number", /(?<![\w-])\d{4}\s\d{4}\s\d{4}(?![\w-])/g],
  ["PAN-like number", /\b[A-Z]{5}\d{4}[A-Z]\b/g],
  ["JWT", /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+/g],
  ["service-role reference", /service[_-]?role/gi],
  ["Supabase URL", /[a-z0-9]{20}\.supabase\.co/g],
  ["private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
];
// Every match, with the allowed site address left out.
export function matchesOf(text) {
  const found = [];
  for (const [kind, rx] of PATTERNS) {
    for (const m of text.matchAll(rx)) {
      if (kind === "email" && ALLOWED_EMAILS.has(m[0].toLowerCase())) continue;
      found.push({ kind, value: m[0] });
    }
  }
  return found;
}
export function scanText(label, text) {
  const found = [];
  for (const [kind, rx] of PATTERNS) {
    for (const m of text.matchAll(rx)) {
      if (kind === "email" && ALLOWED_EMAILS.has(m[0].toLowerCase())) continue;
      found.push(`${label}: ${kind} found (${m[0].slice(0, 4)}…)`);
    }
  }
  return found;
}
