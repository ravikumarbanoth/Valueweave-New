# Publishing ValueWeave: Git is the source, the admin is private

Since the static-site migration (Phases 1–5) the public website is built entirely
from files in this repository. Supabase is used only by the **private admin**.
Nothing an editor does in the admin reaches the public site until it is exported
to Git and merged by pull request.

```
                editors                               everyone
                   │                                     │
   ┌───────────────▼───────────────┐      ┌──────────────▼──────────────┐
   │ Private admin (full app)      │      │ Public site (static-first)  │
   │ /admin, Supabase, sign-in     │      │ Vercel: no Supabase/admin   │
   └───────────────┬───────────────┘      └──────────────▲──────────────┘
                   │ content-sync workflow                │ build on merge
                   │ (read-only, anon key)                │
                   ▼                                      │
        pull request with frontend/content/** ──CI──► main ┘
```

## 1. Two ways to publish

### A. Write in Git (recommended for new research)

1. Add `frontend/content/research/<slug>.mdx` with YAML front matter: `title`,
   `publishedAt` (date), `category`, optionally `excerpt`, `keywords` (list),
   `faq` (list), `coverImage`, `youtubeUrl`.
2. Record it as an intentional addition:
   `cd frontend && node scripts/research/validate.mjs --accept <slug>`
   (the article manifest is the expected set of published articles; an
   unrecorded or silently changed file fails the build).
3. Open a pull request. CI (`content-validate`) runs every check below.

### B. Approve in the admin, then sync

1. Approve the article (status `published`) or CMS override in the private admin.
2. GitHub → Actions → **content-sync** → *Run workflow*. It:
   - reads, with the **public anon key only**, what an anonymous visitor may
     read: `research_articles` where `status = 'published'`, and published rows
     of the `kg_*` CMS tables (a service-role key is refused);
   - writes `frontend/content/research/<slug>.mdx` losslessly (unknown columns
     stop the export, so a new private column cannot slip through), removes
     articles that are no longer published, and writes
     `frontend/content/cms/<table>.json` with personal columns (`created_by`,
     `updated_by`, `owner`, `email`, `phone`…) dropped;
   - validates, runs the full static build with no Supabase settings, and opens
     a pull request (or, if Actions may not create pull requests in this
     repository, prints the compare link).
3. Review the diff and merge. Unchanged data produces no diff at all.

Locally, with `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`
set: `cd frontend && npm run content:sync -- --check` (dry run) or
`npm run content:sync` (write), then `npm run build`.

`/search-index.json`, the sitemap and every page are regenerated from
`frontend/content/` by the build; there is nothing else to update.

## 2. What CI checks on every pull request (`content-validate`)

| Gate | Fails when |
| --- | --- |
| Research (`scripts/research/validate.mjs`) | front matter missing or malformed; MDX does not compile; a file is not in the manifest or its body changed unrecorded; a `/research/<slug>` link points to no published article; broken text encoding |
| Static content (`scripts/static/validate-static.mjs`) | knowledge files hand-edited; unknown settings; CMS rows not published or carrying personal columns |
| Reviewed contacts (`scripts/static/contacts.mjs`) | any email, phone, Aadhaar- or PAN-like value in `content/` or `data/` that is not in `content/site/published-contacts.json`; any secret (JWT, service-role, Supabase URL, private key) — secrets can never be accepted |
| Admin/public separation (`scripts/static/check-separation.mjs`) | a public page can reach `@supabase/*`, the admin libraries (`lib/supabase-*`, `lib/settings-db.js`, `lib/knowledge-graph.js`), admin code or the middleware |
| Full build (`npm run build`, no Supabase settings) | a public page renders on request; a redirect is not a one-hop 301 to a real page; the sitemap differs from the pages; a page lacks its canonical or Open Graph tags; **any internal link** reaches a redirect, a retired URL or a 404; a secret or unreviewed contact appears in the output |
| Static export (`check-export.mjs`) | built with planted Supabase credentials in the environment, any of them appears in the output; any admin file or Supabase client code is present; `_redirects` differs from the approved table |

**A new official contact** (a helpline or training-centre number in a new
article): after checking it is a public, official contact, record it with
`node scripts/static/contacts.mjs --accept "<value>"` and commit the change to
`content/site/published-contacts.json` in the same pull request. Anything else
must be removed from the content.

## 3. Running the admin privately

The admin is the **full application** (`next build` / `next start` or
`next dev`), never the static export.

1. Create `frontend/.env.local` (never commit it):
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<public anon key>
   ```
   `NEXT_PUBLIC_` values are compiled into the browser code at build time, so
   build the admin with them set.
2. `cd frontend && npm run dev`, open `http://localhost:3000/admin`.
3. Without a session, `/admin/*` redirects to `/admin/sign-in` (Google via
   Supabase), which returns through `/admin/auth/callback` to the page you
   asked for. Only accounts with `is_admin` see admin pages; others get 403.
4. **One-time Supabase setting:** the callback URL must be allowed in Supabase
   → Authentication → URL Configuration → Redirect URLs, e.g.
   `http://localhost:3000/admin/auth/callback` and
   `https://<private-admin-host>/admin/auth/callback`. (The retired public
   `/auth/callback` is no longer used.)
5. A hosted admin belongs on a separate, access-protected Vercel project of the
   same repository with the two Supabase variables set (its build log says
   `PRIVATE ADMIN build`) — never on the public project. See
   `docs/DEPLOYMENT_VERCEL.md`, section D.

## 4. Building the public site

**Production (Vercel, `valueweave-new-7f1t`):** Vercel runs `npm run
vercel-build` (`scripts/static/vercel-build.mjs`). With no Supabase variables
it removes `app/admin` and `middleware.js` from Vercel's disposable build
checkout and runs `npm run build` with every gate, so the public deployment has
no admin route, no admin JavaScript and no middleware; `/admin` is the public
404. Redirects are served by `next.config.js` (315 exact-path 301s). The cutover
and rollback steps are in `docs/DEPLOYMENT_VERCEL.md`; verify any deployment
with the `site-verify` workflow.

**Any static host (portable alternative):** `cd frontend && npm run
static:export` builds the public site with `output: "export"` into
`frontend/out/` (without `app/admin` and `middleware.js`), writes
`out/_redirects` (315 exact-path 301s), and verifies the result. `404.html` is
the not-found page (retired features included).
