"use client";

// The not-found page's heading, told apart in the browser: a URL that belonged
// to a retired feature (sign-in, profiles, dashboards, collaborators, Q&A…)
// says so, anything else is an ordinary "page not found". The static HTML
// carries the ordinary heading and the full explanation, so the page is
// complete without JavaScript; this only sharpens the first line.

import { useEffect, useState } from "react";

const toRegex = (pattern) =>
  new RegExp(
    "^" +
      pattern
        .split("/")
        .map((part) => (part === ":id+" ? "[^/]+(?:/[^/]+)*" : part.startsWith(":") ? "[^/]+" : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
        .join("/") +
      "/?$"
  );

export default function RetiredNotice({ patterns }) {
  const [retired, setRetired] = useState(false);
  useEffect(() => {
    const path = window.location.pathname;
    setRetired(patterns.some((p) => toRegex(p).test(path)));
  }, [patterns]);

  return (
    <h1 className="font-display font-extrabold tracking-tight text-3xl sm:text-4xl text-ink leading-tight mb-4" data-testid="not-found-heading">
      {retired ? "This feature has been retired" : "We couldn’t find that page"}
    </h1>
  );
}
