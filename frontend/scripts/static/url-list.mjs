#!/usr/bin/env node
// Every URL whose content the Phase 2 static layer feeds, for compare-urls.mjs.
//   node scripts/static/url-list.mjs > urls.txt

import fs from "node:fs";
import { URL_BY_TYPE, TYPE_BY_URL, slugOf } from "../../lib/knowledge-shared.js";

const json = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const urls = ["/", "/research", "/ideas", "/districts", "/district", "/knowledge", "/ai", "/manufacturing", "/scale",
  "/network", "/readiness", "/schemes", "/skills", "/resources", "/roadmaps", "/discover", "/opportunity-radar"];
for (const t of Object.keys(TYPE_BY_URL)) urls.push(`/knowledge?type=${t}`);
for (const e of json("content/knowledge/kg_entities.json")) urls.push(`/knowledge/${URL_BY_TYPE[e.entity_type]}/${slugOf(e)}`);
for (const t of ["districts", "industries", "manufacturing", "products", "training", "skills", "schemes"])
  for (const i of json(`data/${t}.json`)) urls.push(`/knowledge/${t}/${i.slug}`);
for (const i of json("lib/idea-library/ideas.json")) urls.push(`/ideas/${i.slug}`);
for (const s of [...fs.readFileSync("lib/districts-data.js", "utf8").matchAll(/slug: "([a-z-]+)"/g)].map((m) => m[1]))
  urls.push(`/districts/${s}`, `/district/${s}`);
for (const r of json("data/scheme-support-resources.json").records) urls.push(`/schemes/${r.slug}`);
urls.push("/schemes/pradhan-mantri-mudra-yojana");
const collab = fs.readFileSync("lib/marketplace-data.js", "utf8").split("MARKETPLACE_SECTORS")[0];
for (const m of collab.matchAll(/slug: "([a-z-]+)"/g)) urls.push(`/business-ideas/${m[1]}`);
for (const s of ["telangana", "andhra-pradesh", "students", "healthcare", "agriculture", "under-5-lakhs"]) urls.push(`/opportunity-radar/${s}`);
for (const a of ["student", "job-seeker", "entrepreneur", "farmer", "skilled-worker", "business-owner"]) urls.push(`/start/${a}`);
// Request-time redirects into the knowledge pages (status and Location compared).
urls.push("/skills/welding-mig-tig-arc", "/resources/nsdc-national-skill-development-corporation",
  "/schemes/prime-minister-s-employment-generation-programme", "/knowledge/skill/this-does-not-exist");
process.stdout.write([...new Set(urls)].join("\n") + "\n");
