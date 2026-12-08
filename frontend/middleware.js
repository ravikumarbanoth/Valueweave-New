import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";

// ADMIN ONLY. This is the Supabase sign-in gate for /admin, kept unchanged
// until admin is separated from the public site (Phase 5). The public site has
// no middleware: the retired account pages it used to guard (dashboard,
// onboarding, profile, connections, posting an opportunity) no longer exist and
// answer 404 from the static not-found page.
function requiresAuth(pathname) {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

export async function middleware(request) {
  let response = NextResponse.next({ request });

  // Defense-in-depth: if a non-protected route ever reaches middleware, bypass immediately
  if (!requiresAuth(request.nextUrl.pathname)) {
    return response;
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() { return request.cookies.getAll(); },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  // Refresh session and check authentication for protected routes
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.searchParams.set("auth", "required");
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/admin/:path*"],
};
