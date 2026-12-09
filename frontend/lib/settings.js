// Public site settings — static. Read from content/site/settings.json at build.
//
// Same exports as before (getPlatformSettings, getSetting, setting, enabled), so
// every caller is unchanged. What changed: no Supabase query, and no
// `unstable_cache({ revalidate: 60 })`, which used to give EVERY page a
// 60-second regeneration because the shared footer calls this. Settings now
// change by pull request and redeploy, like content.
//
// The admin environment keeps the Supabase-backed version in lib/settings-db.js.

import SITE from "@/content/site/settings.json";
import { DEFAULT_PLATFORM_SETTINGS } from "@/lib/settings-schema";

const SETTINGS = Object.freeze({ ...DEFAULT_PLATFORM_SETTINGS, ...(SITE.settings || {}) });

export async function getPlatformSettings() {
  return { ...SETTINGS };
}

/** Synchronous access, for client components (the file is bundled, small and public). */
export function getStaticSettings() {
  return SETTINGS;
}

export async function getSetting(key) {
  return SETTINGS[key];
}

export function setting(settings, key) {
  return settings?.[key] ?? DEFAULT_PLATFORM_SETTINGS[key];
}

export function enabled(settings, key) {
  const value = setting(settings, key);
  return value === true || value === "true";
}
