// How strong the source behind a fact is. Pure, safe in the browser (moved
// from lib/intelligence.js, which imports the Supabase client, so that the
// public knowledge components do not pull it into the browser bundle).

/**
 * How strong the source behind a fact is.
 *
 * PX PHASE 3. These labels used to be "Government-grade source", "Portal or
 * news source" and "Community or qualitative" — a taxonomy written for whoever
 * scores the research. "Community or qualitative" in particular tells a reader
 * nothing except that they have not understood something.
 *
 * They now name the source in the words a reader would use for it. The bands
 * and the thresholds are unchanged, so nothing about the scoring moved — only
 * what the chip says.
 */
export function confidenceBand(confidence) {
  const n = Number(confidence) || 0;
  if (n >= 70) return { label: "Official source", tone: "bg-teal-50 text-teal-700 border-teal-100" };
  if (n >= 55) return { label: "Published source", tone: "bg-amber-50 text-amber-700 border-amber-100" };
  if (n > 0) return { label: "Local knowledge", tone: "bg-stone-50 text-stone-600 border-stone-200" };
  return { label: "Written by our team", tone: "bg-stone-50 text-stone-500 border-stone-200" };
}
