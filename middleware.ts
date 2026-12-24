import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

const SEHAT_ACCESS_COOKIE = "sehat_sb_access";
const SEHAT_REFRESH_COOKIE = "sehat_sb_refresh";
const REFRESH_COOKIE_MAX_AGE = 60 * 60 * 24 * 14;

function cookieOpts(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

type Role = "patient" | "hospital_staff" | "admin";

async function verifyTokenAndRole(req: NextRequest): Promise<{
  reachable: boolean;
  userId: string | null;
  role: Role | null;
  facilityId: string | null;
  response: NextResponse;
}> {
  let response = NextResponse.next({ request: req });
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim() ||
    "";
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";

  if (!url || (!anonKey && !serviceKey)) {
    return {
      reachable: false,
      userId: null,
      role: null,
      facilityId: null,
      response,
    };
  }

  let userId: string | null = null;

  // 1. Standard @supabase/ssr cookie verification when ANON key is present
  if (anonKey) {
    try {
      const supabase = createServerClient(url, anonKey, {
        cookies: {
          getAll() {
            return req.cookies.getAll();
          },
          setAll(cookiesToSet) {
            for (const { name, value } of cookiesToSet) {
              req.cookies.set(name, value);
            }
            response = NextResponse.next({ request: req });
            for (const { name, value, options } of cookiesToSet) {
              response.cookies.set(name, value, options);
            }
          },
        },
      });
      const { data, error } = await supabase.auth.getUser();
      if (!error && data.user?.id) {
        userId = data.user.id;
      }
    } catch {
      // Fall back to access token check cleanly
    }
  }

  // 2. Fallback to server-managed HTTP-only access cookie
  if (!userId) {
    const token = req.cookies.get(SEHAT_ACCESS_COOKIE)?.value;
    if (token) {
      const apiKey = anonKey || serviceKey;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4_000);
      try {
        const res = await fetch(`${url.replace(/\/$/, "")}/auth/v1/user`, {
          method: "GET",
          headers: {
            apikey: apiKey,
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        });
        if (res.ok) {
          const json = (await res.json()) as { id?: string };
          if (json?.id) userId = json.id;
        }
      } catch {
        return {
          reachable: false,
          userId: null,
          role: null,
          facilityId: null,
          response,
        };
      } finally {
        clearTimeout(timer);
      }
    }
  }

  // 2b. Access token expired: renew it with the refresh token (keeps users signed in for 14 days)
  if (!userId) {
    const refreshToken = req.cookies.get(SEHAT_REFRESH_COOKIE)?.value;
    if (refreshToken) {
      const apiKey = anonKey || serviceKey;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5_000);
      try {
        const res = await fetch(`${url.replace(/\/$/, "")}/auth/v1/token?grant_type=refresh_token`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: apiKey },
          body: JSON.stringify({ refresh_token: refreshToken }),
          signal: controller.signal,
        });
        if (res.ok) {
          const json = (await res.json()) as {
            access_token?: string;
            refresh_token?: string;
            expires_in?: number;
            user?: { id?: string };
          };
          if (json.access_token && json.user?.id) {
            userId = json.user.id;
            const accessMaxAge = Math.max(60, Math.min(60 * 60 * 24 * 7, json.expires_in ?? 3600));
            // Pass the new token to this request's page, and save it in the browser.
            req.cookies.set(SEHAT_ACCESS_COOKIE, json.access_token);
            if (json.refresh_token) req.cookies.set(SEHAT_REFRESH_COOKIE, json.refresh_token);
            response = NextResponse.next({ request: req });
            response.cookies.set(SEHAT_ACCESS_COOKIE, json.access_token, cookieOpts(accessMaxAge));
            if (json.refresh_token) {
              response.cookies.set(SEHAT_REFRESH_COOKIE, json.refresh_token, cookieOpts(REFRESH_COOKIE_MAX_AGE));
            }
          }
        }
      } catch {
        // Treat as signed out below
      } finally {
        clearTimeout(timer);
      }
    }
  }

  if (!userId) {
    return {
      reachable: true,
      userId: null,
      role: null,
      facilityId: null,
      response,
    };
  }

  // 3. Read authoritative role and facility_id ONLY from public.profiles (never user_metadata)
  const restKey = serviceKey || anonKey;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4_000);
  try {
    const pRes = await fetch(
      `${url.replace(/\/$/, "")}/rest/v1/profiles?id=eq.${encodeURIComponent(
        userId
      )}&select=role,facility_id`,
      {
        headers: {
          apikey: restKey,
          Authorization: `Bearer ${restKey}`,
        },
        signal: controller.signal,
      }
    );
    if (!pRes.ok) {
      return {
        reachable: true,
        userId,
        role: "patient",
        facilityId: null,
        response,
      };
    }
    const rows = (await pRes.json()) as Array<{
      role?: Role;
      facility_id?: string | null;
    }>;
    return {
      reachable: true,
      userId,
      role: rows[0]?.role ?? "patient",
      facilityId: rows[0]?.facility_id ?? null,
      response,
    };
  } catch {
    return {
      reachable: false,
      userId,
      role: null,
      facilityId: null,
      response,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const session = await verifyTokenAndRole(req);

  if (!session.userId) {
    // Hospitals have their own login page.
    const loginUrl = new URL(pathname.startsWith("/portal") ? "/hospital/login" : "/login", req.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    if (!session.reachable) {
      loginUrl.searchParams.set("auth_unavailable", "1");
    }
    return NextResponse.redirect(loginUrl);
  }

  if (pathname.startsWith("/admin")) {
    if (session.role !== "admin") {
      const homeUrl = new URL("/", req.url);
      homeUrl.searchParams.set("denied", "admin");
      return NextResponse.redirect(homeUrl);
    }
    return session.response;
  }

  if (pathname.startsWith("/portal")) {
    if (session.role !== "hospital_staff" && session.role !== "admin") {
      return NextResponse.redirect(new URL("/hospital/register", req.url));
    }
    if (session.role === "hospital_staff" && !session.facilityId) {
      return NextResponse.redirect(new URL("/hospital/register", req.url));
    }
    return session.response;
  }

  if (pathname.startsWith("/account")) {
    return session.response;
  }

  return session.response;
}

export const config = {
  matcher: ["/portal/:path*", "/admin/:path*", "/account/:path*"],
};
