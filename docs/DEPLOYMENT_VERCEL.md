# Cutover runbook: ValueWeave on Vercel (`valueweave-new-7f1t`)

The public site is the static-first build of `main`, deployed by the Vercel
project **`vw-93d7/valueweave-new-7f1t`** with **no Supabase environment
variables**. Vercel runs `npm run vercel-build` (it prefers that script over
`build`); with no Supabase settings it builds the **public site only** — the
admin and its middleware are left out of the deployment, every build gate runs,
and `/admin` is the public 404. The admin runs privately (section D).

Today `valueweave.in` and `www.valueweave.in` answer `402 DEPLOYMENT_DISABLED`:
they are attached to the old, billing-blocked project
(`ravi-kumar-banoth-s-projects/valueweave-new`).

---

## A. Before and after the merge: confirm `valueweave-new-7f1t` serves `main`

**Before merging** (Vercel dashboard → `valueweave-new-7f1t`):

1. **Settings → Environment Variables.** For **Production** (and Preview),
   delete `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
   `SUPABASE_SERVICE_ROLE_KEY` and `ADMIN_EMAILS` if present. `VW_RESEARCH_PROJECT`
   is no longer used and can go. The public site needs no variables at all.
   *(If Supabase variables were left in, Vercel would build the private admin
   app instead — the build log says which: `PUBLIC SITE build` or
   `PRIVATE ADMIN build`.)*
2. **Settings → Git.** Production Branch = `main`.
3. **Settings → Build and Deployment.** Root Directory = `frontend`, Framework
   = Next.js, Build Command = default (or `npm run vercel-build`), Output =
   default, **Ignored Build Step = automatic** (the branch guard is removed in
   this pull request; clear any custom command set in the dashboard),
   Node.js 20.x.

**Merge** the pull request (after the `content-validate` check passes).

**After the merge** Vercel builds `main` as Production:

4. **Deployments →** the newest Production deployment of `main`: the build log
   shows `vercel-build: no Supabase settings → PUBLIC SITE build` and the gate
   lines (`static build check passed: … 315 redirects served (301, one hop),
   sitemap = 935 …`). A gate failure fails the deployment, so a broken site
   never goes live.
5. **GitHub → Actions → `site-verify` → Run workflow** with
   `https://valueweave-new-7f1t.vercel.app`. It must pass all three steps:
   - 315 redirects 301 → one hop, 15 retired URLs 404, every sitemap URL 200,
     `/admin`, `/admin/sign-in`, `/admin/auth/callback` 404;
   - robots.txt, sitemap.xml (935 URLs), canonical / Open Graph / JSON-LD on
     every page;
   - Chromium with Supabase blocked: pages, search, assessment, phone menu.
   Spot checks in a browser: `/`, `/research`, `/sitemap.xml`, `/robots.txt`,
   `/district/medak` (→ `/districts/medak`), `/dashboard` (404 "feature
   retired"), `/admin` (404).

Only continue when `site-verify` passes on the `vercel.app` address.

## B. Move `valueweave.in` and `www.valueweave.in` to `valueweave-new-7f1t`

**B1. Find where the domain's DNS lives** (from any computer):
`nslookup -type=NS valueweave.in` (or <https://dnschecker.org>, type NS).
- `ns1.vercel-dns.com` / `ns2.vercel-dns.com` → DNS is hosted **by Vercel**
  (in the old account). Follow **B3-Vercel-DNS**.
- Anything else (your registrar, Cloudflare, …) → DNS is at **your
  registrar/DNS host**. Follow **B3-Registrar**.

Write down the current records for `valueweave.in` and `www` (for rollback) and,
a day ahead if you can, lower their TTL to 300 seconds.

**B2. Detach the domain from the old project** — if you can still sign in to
`ravi-kumar-banoth-s-projects`: project `valueweave-new` → Settings → Domains →
remove `valueweave.in` and `www.valueweave.in`. If the account is locked, skip
this: in B3 Vercel asks you to prove ownership instead.

**B3. Attach to `valueweave-new-7f1t`** → Settings → Domains → **Add**
`valueweave.in`. Vercel offers to add `www.valueweave.in` as well — accept,
choosing **"Redirect www.valueweave.in → valueweave.in"**, then edit the
`www.valueweave.in` entry and set the redirect status to **301 (Moved
Permanently)** (Vercel's default is 308).
- If Vercel says the domain is in use by another account, it shows a **TXT
  record** (`_vercel.valueweave.in`, value `vc-domain-verify=…`). Add it at
  your DNS host, click **Verify**; the domain then moves to this project.

**B3-Registrar** — at your DNS host, set exactly the values Vercel shows on the
Domains page (typically):

| Name | Type | Value |
| --- | --- | --- |
| `@` (valueweave.in) | `A` | `76.76.21.21` |
| `www` | `CNAME` | `cname.vercel-dns.com` |

Remove any other `A`/`AAAA` records on `@` and any other record on `www`.
Leave MX/TXT (email, verification) records alone.

**B3-Vercel-DNS** — the DNS zone sits in the old Vercel account. Either
(a) from the old account, move the domain to the `vw-93d7` team (Domains →
`valueweave.in` → Move), after which Vercel manages the records automatically;
or (b) at your **registrar**, change the nameservers away from Vercel to the
registrar's own DNS, recreate any MX/TXT records you rely on, and then add the
records in the table above.

**B4.** Wait until the Domains page shows both domains **Valid Configuration**
and a certificate issued (minutes after DNS propagates).

## C. Verify production and tell Google

1. `https://valueweave.in/` loads over HTTPS (padlock, certificate for
   valueweave.in); `http://valueweave.in/` and `https://www.valueweave.in/`
   both end at `https://valueweave.in/` (the www hop is a 301).
2. **GitHub → Actions → `site-verify`** with `https://valueweave.in`: all
   steps pass (redirects, 404s, `/admin` 404, canonical tags =
   `https://valueweave.in/…`, Open Graph, JSON-LD, sitemap, robots, browser).
3. View source of `/` and one article: `<link rel="canonical"
   href="https://valueweave.in/…">`, `og:url`, `og:image`
   (`https://valueweave.in/og-image.png`).
4. **Google Search Console** (property `valueweave.in`; add it with a DNS TXT
   record if it does not exist) → **Sitemaps** → submit
   `https://valueweave.in/sitemap.xml` (remove any old sitemap entries) →
   **URL Inspection** on `/`, one article and one redirected URL (e.g.
   `/district/medak`) → *Request indexing* for the first two.
5. For the next week: Search Console → Pages (404s, redirects), and re-run
   `site-verify` after any content merge.

## D. Rollback and the private admin

**Instant rollback (no rebuild):** `valueweave-new-7f1t` → **Deployments** →
the previous good Production deployment → ⋯ → **Instant Rollback** (Hobby
plans can roll back to the previous production deployment; on Pro, any).
Traffic switches in seconds; the domain stays attached. Then fix forward on
`main` (or `git revert` the merge) — a new Production build ends the rollback.
*DNS rollback is not useful: the previous target is the disabled project (402).*

**Running `/admin` privately** — the admin is the full application with
Supabase settings; it never runs on the public project:
- **Locally:** `frontend/.env.local` with `NEXT_PUBLIC_SUPABASE_URL` and
  `NEXT_PUBLIC_SUPABASE_ANON_KEY` (the public anon key — never the
  service-role key), then `cd frontend && npm run dev` → <http://localhost:3000/admin>.
- **As a private Vercel deployment:** create a **second** Vercel project from
  the same repository (e.g. `valueweave-admin`, Root Directory `frontend`), add
  the two Supabase variables (Production), and turn on **Deployment
  Protection** (Vercel Authentication). Its build log says `PRIVATE ADMIN
  build`. Never add `valueweave.in` to it.
- **Either way:** add `<admin address>/admin/auth/callback` to Supabase →
  Authentication → URL Configuration → Redirect URLs. Editors sign in at
  `/admin/sign-in`; only `is_admin` accounts see admin pages.
- **Publishing:** approve content in the admin, then GitHub → Actions →
  `content-sync` → Run workflow; it opens a pull request (see
  `docs/PUBLISHING.md`). Merging it rebuilds the public site.
