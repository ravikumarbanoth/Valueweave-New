import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";

// ADMIN ONLY. The Supabase sign-in gate for /admin, which runs only in the
// private admin deployment (the full application). The public site has no
// middleware: a static export leaves out app/admin and this file entirely, and
// the retired account pages it once guarded answer 404 from the static
// not-found page.
//
// Phase 5: the public sign-in pages are gone, so the admin has its own:
// /admin/sign-in (Google, via Supabase) and /admin/auth/callback (code
// exchange). Those two are open; every other /admin path needs a session, and
// app/admin/layout.js then requires is_admin.
const OPEN_ADMIN_PATHS = ["/admin/sign-in", "/admin/auth/callback"];

// The admin layout cannot see the URL, so the path is passed in a request
// header. It is set here on EVERY /admin request (any value a visitor sends is
// overwritten), so it cannot be used to skip the layout's checks.
function forward(request) {
  const headers = new Headers(request.headers);
  headers.set("x-admin-path", request.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export async function middleware(request) {
  const path = request.nextUrl.pathname;
  if (OPEN_ADMIN_PATHS.includes(path)) return forward(request);

  let response = forward(request);
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() { return request.cookies.getAll(); },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = forward(request);
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  // Refresh the session; without one, go to the admin sign-in and come back.
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin/sign-in";
    url.search = "";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/admin/:path*"],
};
