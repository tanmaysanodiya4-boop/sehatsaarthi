import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import dns from "node:dns";
import { queryDb } from "@/lib/db";
import { getServerSupabaseConfig } from "./config";

// Prefer IPv4 DNS resolution in Node for reliable Supabase Auth REST connectivity on Windows
try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore on runtimes without dns control
}

export const SEHAT_ACCESS_COOKIE = "sehat_sb_access";
export const SEHAT_REFRESH_COOKIE = "sehat_sb_refresh";

export type AppRole = "patient" | "hospital_staff" | "admin";

/** How long a refresh token keeps the user signed in (cookie lifetime). */
export const REFRESH_COOKIE_MAX_AGE = 60 * 60 * 24 * 14;

export interface AuthTokens {
  accessToken: string;
  refreshToken: string | null;
  expiresIn: number;
}

/** Cookie options shared by login, refresh and logout. */
export function authCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

/** Writes the access + refresh cookies on a route response. */
export function setAuthCookies(
  response: { cookies: { set: (name: string, value: string, opts: ReturnType<typeof authCookieOptions>) => unknown } },
  tokens: AuthTokens
) {
  const accessMaxAge = Math.max(60, Math.min(60 * 60 * 24 * 7, tokens.expiresIn || 3600));
  response.cookies.set(SEHAT_ACCESS_COOKIE, tokens.accessToken, authCookieOptions(accessMaxAge));
  if (tokens.refreshToken) {
    response.cookies.set(SEHAT_REFRESH_COOKIE, tokens.refreshToken, authCookieOptions(REFRESH_COOKIE_MAX_AGE));
  }
}

/**
 * Exchanges a refresh token for a new session, so a signed-in user stays signed in
 * after the 1-hour access token expires. Returns null when the refresh token is invalid.
 */
export async function refreshAuthTokens(refreshToken: string): Promise<AuthTokens | null> {
  const { url, anonKey, serviceRoleKey } = getServerSupabaseConfig();
  const apiKey = anonKey || serviceRoleKey;
  if (!url || !apiKey || !refreshToken) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6_000);
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: apiKey },
      body: JSON.stringify({ refresh_token: refreshToken }),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number };
    if (!json.access_token) return null;
    return {
      accessToken: json.access_token,
      refreshToken: json.refresh_token ?? null,
      expiresIn: json.expires_in ?? 3600,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface AuthSessionUser {
  id: string;
  email: string;
  role: AppRole;
  fullName: string;
  phone: string | null;
  facilityId: string | null;
  facilityName: string | null;
}

/**
 * Server-only Supabase admin client using SUPABASE_SERVICE_ROLE_KEY.
 * NEVER import or return this key in any client component.
 */
export function createServiceAdminClient() {
  const { url, serviceRoleKey } = getServerSupabaseConfig();
  if (!url || !serviceRoleKey) return null;
  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * Standard @supabase/ssr server client using Next.js cookie store when ANON key is configured.
 */
export async function createSsrSupabaseClient() {
  const { url, anonKey } = getServerSupabaseConfig();
  if (!url || !anonKey) return null;
  const cookieStore = await cookies();

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Ignore cookie set errors inside read-only Server Components
        }
      },
    },
  });
}

async function fetchAuthUserFromToken(
  accessToken: string
): Promise<{ id: string; email: string } | null> {
  const { url, anonKey, serviceRoleKey } = getServerSupabaseConfig();
  const apiKey = anonKey || serviceRoleKey;
  if (!url || !apiKey || !accessToken) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5_000);
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/auth/v1/user`, {
      method: "GET",
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${accessToken}`,
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { id?: string; email?: string };
    if (!json?.id) return null;
    return { id: json.id, email: json.email ?? "" };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function loadProfileFromDb(userId: string): Promise<{
  role: AppRole;
  fullName: string;
  phone: string | null;
  facilityId: string | null;
  facilityName: string | null;
} | null> {
  const res = await queryDb<{
    role: AppRole;
    full_name: string;
    phone: string | null;
    facility_id: string | null;
    facility_name: string | null;
  }>(
    `SELECT
       p.role::text AS role,
       p.full_name,
       p.phone,
       p.facility_id,
       f.name_display AS facility_name
     FROM public.profiles p
     LEFT JOIN public.facilities f ON f.id = p.facility_id
     WHERE p.id = $1
     LIMIT 1;`,
    [userId]
  );

  if (res.ok && res.rows[0]) {
    const row = res.rows[0];
    return {
      role: row.role,
      fullName: row.full_name ?? "",
      phone: row.phone,
      facilityId: row.facility_id,
      facilityName: row.facility_name,
    };
  }

  // Fallback to Supabase PostgREST with service role if PG pool is temporarily unavailable
  const { url, serviceRoleKey } = getServerSupabaseConfig();
  if (!url || !serviceRoleKey) return null;

  try {
    const resp = await fetch(
      `${url.replace(/\/$/, "")}/rest/v1/profiles?id=eq.${encodeURIComponent(
        userId
      )}&select=role,full_name,phone,facility_id`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    );
    if (!resp.ok) return null;
    const rows = (await resp.json()) as Array<{
      role: AppRole;
      full_name: string;
      phone: string | null;
      facility_id: string | null;
    }>;
    const r = rows[0];
    if (!r) return null;
    return {
      role: r.role,
      fullName: r.full_name ?? "",
      phone: r.phone,
      facilityId: r.facility_id,
      facilityName: null,
    };
  } catch {
    return null;
  }
}

/**
 * Resolves the verified authenticated user and reads role/facility strictly from public.profiles
 * (NEVER from user_metadata). Returns null gracefully in Guest Mode or when Supabase Auth is offline.
 */
export async function getServerAuthUser(
  overrideAccessToken?: string
): Promise<AuthSessionUser | null> {
  const { enabled } = getServerSupabaseConfig();
  if (!enabled) return null;

  let authIdentity: { id: string; email: string } | null = null;

  // 0. A just-refreshed token (cookies on this request are still the old ones)
  if (overrideAccessToken) {
    authIdentity = await fetchAuthUserFromToken(overrideAccessToken);
  }

  // 1. Prefer @supabase/ssr session cookie when ANON key is configured
  const ssr = authIdentity ? null : await createSsrSupabaseClient();
  if (ssr) {
    try {
      const { data, error } = await ssr.auth.getUser();
      if (!error && data.user?.id) {
        authIdentity = {
          id: data.user.id,
          email: data.user.email ?? "",
        };
      }
    } catch {
      // Fall through cleanly
    }
  }

  // 2. Fallback to server-managed HTTP-only access cookie
  if (!authIdentity) {
    const cookieStore = await cookies();
    const token = cookieStore.get(SEHAT_ACCESS_COOKIE)?.value;
    if (token) {
      authIdentity = await fetchAuthUserFromToken(token);
    }
  }

  if (!authIdentity) return null;

  const profile = await loadProfileFromDb(authIdentity.id);
  return {
    id: authIdentity.id,
    email: authIdentity.email,
    role: profile?.role ?? "patient",
    fullName: profile?.fullName ?? "",
    phone: profile?.phone ?? null,
    facilityId: profile?.facilityId ?? null,
    facilityName: profile?.facilityName ?? null,
  };
}
