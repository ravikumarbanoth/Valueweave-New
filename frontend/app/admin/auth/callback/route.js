import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";

// Admin OAuth callback (Phase 5): exchanges the code Supabase sends back for a
// session cookie, then returns to the admin page the editor asked for. Private
// admin deployment only (a static export leaves out app/admin). No profile or
// onboarding logic: the public accounts were retired; app/admin/layout.js
// decides whether the signed-in person is an admin.

const safeNext = (value) => (typeof value === "string" && /^\/admin(\/[\w\-/]*)?$/.test(value) ? value : "/admin");

export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  if (code) {
    const { error } = await createClient().auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${safeNext(searchParams.get("next"))}`);
  }
  return NextResponse.redirect(`${origin}/admin/sign-in?error=1`);
}
