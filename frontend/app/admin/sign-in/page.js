"use client";

// Admin sign-in (Phase 5). Part of the private admin deployment only: a static
// export of the public site leaves out app/admin, so this page does not exist
// on the public host. Signing in proves who you are; app/admin/layout.js then
// requires is_admin before any admin page renders.

import { useState } from "react";
import { createClient } from "@/lib/supabase-browser";

// Only return to an admin page after signing in, never to another site.
const safeNext = (value) => (typeof value === "string" && /^\/admin(\/[\w\-/]*)?$/.test(value) ? value : "/admin");

export default function AdminSignIn() {
  const [state, setState] = useState("ready");
  const params = typeof window === "undefined" ? null : new URLSearchParams(window.location.search);
  const failed = params?.get("error");

  async function signIn() {
    setState("working");
    const next = safeNext(params?.get("next"));
    const { error } = await createClient().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/admin/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) setState("error");
  }

  return (
    <div className="min-h-screen bg-[#FFFBF5] font-body flex items-center justify-center" data-testid="admin-sign-in">
      <div className="max-w-sm w-full mx-4 text-center">
        <span className="chip bg-stone-100 text-stone-600 border border-stone-200 mb-4">VALUEWEAVE ADMIN</span>
        <h1 className="font-display font-extrabold text-2xl mt-3 mb-2 text-[#1C1917]">Sign in to the admin</h1>
        <p className="text-stone-500 text-sm mb-6">
          For editors only. Content you approve here reaches the public site through the content-sync pull request.
        </p>
        {(failed || state === "error") && (
          <p className="text-sm text-red-600 mb-4" role="alert">Sign-in did not complete. Please try again.</p>
        )}
        <button type="button" onClick={signIn} disabled={state === "working"} className="btn-primary w-full" data-testid="admin-sign-in-google">
          {state === "working" ? "Opening Google…" : "Sign in with Google"}
        </button>
      </div>
    </div>
  );
}
