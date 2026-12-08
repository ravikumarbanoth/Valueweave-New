// Static-first build.
//
// Every public page is prerendered from files in Git (content/, data/, lib/).
// Two build modes share this file:
//
//   next build                      Vercel (SSG): the redirect table below is
//                                   served by the platform as 301s.
//   STATIC_EXPORT=1 next build      Standalone static directory (out/), for any
//                                   static host. Next cannot serve redirects
//                                   from an export, so the same table is written
//                                   to out/_redirects by
//                                   scripts/static/export-redirects.mjs.
//
// No middleware in either mode. Retired features (sign-in, profiles,
// dashboards, collaborators, Q&A…) have no route, so they reach the static
// not-found page (HTTP 404), which explains that the feature was retired.

const REDIRECTS = require("./content/redirects/redirects.json").redirects;
const EXPORT = process.env.STATIC_EXPORT === "1";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Research articles, knowledge data and CMS records are files read with fs
  // (lib/research.js, lib/knowledge.js, lib/cms-static.js). Anything rendered on
  // the server after the build must have them in its function bundle.
  experimental: {
    outputFileTracingIncludes: {
      "/**": ["./content/research/*.mdx", "./content/knowledge/*.json", "./content/cms/*.json"],
    },
  },
  images: EXPORT
    ? { unoptimized: true }
    : { remotePatterns: [{ protocol: "https", hostname: "**" }] },

  ...(EXPORT
    ? { output: "export" }
    : {
        // The approved table (content/redirects/redirects.json, validated by
        // scripts/static/build-redirects.mjs): exact paths, one hop, 301.
        // statusCode rather than `permanent`, which would send 308.
        async redirects() {
          return REDIRECTS.map((r) => ({ source: r.from, destination: r.to, statusCode: r.status }));
        },
      }),
};
module.exports = nextConfig;
