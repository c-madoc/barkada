import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // IMPORTANT: Use getUser() not getSession() — getUser() revalidates the token
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Update last_seen for authenticated users (throttled via cookie to once per 5 min)
  if (user) {
    const lastSeenCookie = request.cookies.get("last_seen_updated");
    if (!lastSeenCookie) {
      // Fire-and-forget — don't block the request
      supabase
        .from("profiles")
        .update({ last_seen: new Date().toISOString() })
        .eq("id", user.id)
        .then(() => {});

      // Set a cookie that expires in 5 minutes to throttle updates
      supabaseResponse.cookies.set("last_seen_updated", "1", {
        maxAge: 300, // 5 minutes
        httpOnly: true,
        sameSite: "lax",
        path: "/",
      });
    }
  }

  // Redirect unauthenticated users away from protected routes
  if (
    !user &&
    request.nextUrl.pathname.startsWith("/dashboard")
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/auth";
    return NextResponse.redirect(url);
  }

  // Redirect authenticated users away from auth pages (except reset-password, verify-email, and verify-mfa)
  if (
    user &&
    !request.nextUrl.pathname.startsWith("/reset-password") &&
    !request.nextUrl.pathname.startsWith("/verify-email") &&
    !request.nextUrl.pathname.startsWith("/auth/verify-mfa") &&
    (request.nextUrl.pathname.startsWith("/auth") ||
      request.nextUrl.pathname.startsWith("/forgot-password"))
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  // === Dashboard route gates (suspension + email verification) ===
  if (user && request.nextUrl.pathname.startsWith("/dashboard")) {
    // Fetch profile once for all gate checks
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, status")
      .eq("id", user.id)
      .single();

    const isAdmin = profile?.role === "admin";

    // Suspension gate — admins are exempt (they can't be suspended via UI anyway)
    if (profile?.status === "suspended" && !isAdmin) {
      if (!request.nextUrl.pathname.startsWith("/dashboard/suspended")) {
        const url = request.nextUrl.clone();
        url.pathname = "/dashboard/suspended";
        return NextResponse.redirect(url);
      }
    }

    // Unsuspended users shouldn't be on the suspended page
    if (profile?.status !== "suspended" && request.nextUrl.pathname.startsWith("/dashboard/suspended")) {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }

    // Email verification gate
    if (!user.email_confirmed_at) {
      const { data: setting } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "require_email_verification")
        .single();

      const requireVerification = setting ? setting.value === true : true;

      if (requireVerification && !isAdmin) {
        const url = request.nextUrl.clone();
        url.pathname = "/verify-email";
        return NextResponse.redirect(url);
      }
    }
  }

  return supabaseResponse;
}
