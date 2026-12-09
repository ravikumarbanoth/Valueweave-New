# Research articles

Every public article at `/research/<slug>` is a file in this folder, named
`<slug>.mdx`. The site builds all of them ahead of time; a slug without a
published file is a 404. The admin editor at `/admin/research` no longer
changes the public site.

## Two kinds of file

- **Native MDX** (YAML front matter: `title`, `publishedAt`, `category`, …).
  Use this for new articles. See `battery-recycling-business-india.mdx`.
- **Migrated** (`---json` front matter with `"source": "supabase"`). The 42
  articles that were published from the database. `supabase` holds every
  database column exactly as it was; the body below the front matter is the
  original text, byte for byte. `render` is `"markdown"` for the four bodies
  that were never valid MDX and were always shown as plain Markdown.

## Publishing or editing

1. Add or edit the `.mdx` file.
2. Run `npm run research:validate` in `frontend/`. It will say the article is
   not in the manifest (new) or that its checksum changed (edit).
3. If the change is intended, record it:
   `node scripts/research/validate.mjs --accept <slug>`
4. Commit the file and `_manifest.json` together. The build runs the same
   validation, then checks the built pages (`scripts/research/check-build.mjs`).

To unpublish a native article set `published: false` (then `--accept` it so it
leaves the manifest), or delete the file.

## What the build checks

`_manifest.json` is the expected set of published articles; the 42 migrated
entries were written from the Supabase export, independently of the files.
The build fails if an article is missing, unexpected, unreadable, has a changed
body checksum, a database column missing or added, a non-published status, a
broken `/research/…` link, an MDX error, a U+FFFD (broken encoding), or if any
page, sitemap entry, canonical URL, JSON-LD video/FAQ or cover image is missing
from the built site.

`_import/` holds the migration's evidence: the read-only Supabase export, the
conversion report and the URL comparison report. It is not used by the site.
