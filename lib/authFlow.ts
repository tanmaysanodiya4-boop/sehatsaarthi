import dns from "node:dns";
import { NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { getServerSupabaseConfig } from "@/lib/supabase/config";
import { createSsrSupabaseClient, setAuthCookies, type AppRole } from "@/lib/supabase/server";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Not available on every runtime
}

/** Codes the auth screens translate into English / Hindi. */
export type AuthErrorCode =
  | "bad_request"
  | "bad_email"
  | "bad_name"
  | "bad_phone"
  | "weak_password"
  | "consent_required"
  | "cannot_create"
  | "invalid_credentials"
  | "email_not_confirmed"
  | "bad_code"
  | "mail_failed"
  | "mail_off"
  | "rate_limited"
  | "unavailable";

export function authFail(code: AuthErrorCode, error: string, status: number) {
  return NextResponse.json({ ok: false, code, error, fallbackGuest: code === "unavailable" }, { status });
}

/** POST to Supabase Auth. Throws only on network failure or timeout. */
export async function authPost(path: string, body: unknown) {
  const { url, anonKey, serviceRoleKey } = getServerSupabaseConfig();
  const res = await fetch(`${url.replace(/\/$/, "")}/auth/v1/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: anonKey || serviceRoleKey },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, json };
}

export interface AuthRecord {
  id: string;
  confirmed: boolean;
}

/** undefined = the database did not answer; null = no such account. */
export async function findAuthUser(email: string): Promise<AuthRecord | null | undefined> {
  const res = await queryDb<AuthRecord>(
    "SELECT id::text, (email_confirmed_at IS NOT NULL) AS confirmed FROM auth.users WHERE lower(email) = $1 LIMIT 1;",
    [email]
  );
  return res.ok ? res.rows[0] ?? null : undefined;
}

/** Makes sure the profile row exists. Never touches role or facility. */
export async function saveProfile(userId: string, fullName: string, phone: string): Promise<boolean> {
  const res = await queryDb(
    `INSERT INTO public.profiles (id, role, full_name, phone)
     VALUES ($1, 'patient', $2, NULLIF($3, ''))
     ON CONFLICT (id) DO UPDATE
       SET full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name),
           phone = COALESCE(EXCLUDED.phone, public.profiles.phone);`,
    [userId, fullName, phone]
  );
  return res.ok;
}

/**
 * Signs in with email + password, reads the role from public.profiles (never from
 * user metadata) and returns the response with the session cookies set.
 */
export async function passwordSignIn(email: string, password: string): Promise<NextResponse> {
  const { anonKey } = getServerSupabaseConfig();
  const { ok, status, json } = await authPost("token?grant_type=password", { email, password });

  if (!ok) {
    if (json.error_code === "email_not_confirmed") {
      return authFail("email_not_confirmed", "Please confirm your email first.", 403);
    }
    if (status === 429) {
      return authFail("rate_limited", "Too many attempts. Please wait a few minutes.", 429);
    }
    if (status >= 500) {
      return authFail("unavailable", "Sign-in service is busy right now. Please try again in a minute.", 503);
    }
    return authFail("invalid_credentials", "Invalid email or password.", 401);
  }

  const accessToken = json.access_token as string | undefined;
  const refreshToken = (json.refresh_token as string | undefined) ?? null;
  const user = json.user as { id?: string; email?: string } | undefined;
  if (!accessToken || !user?.id) {
    return authFail("invalid_credentials", "Invalid email or password.", 401);
  }

  if (anonKey && refreshToken) {
    const ssr = await createSsrSupabaseClient();
    await ssr?.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
  }

  const prof = await queryDb<{ role: AppRole; full_name: string; facility_id: string | null }>(
    "SELECT role::text AS role, full_name, facility_id FROM public.profiles WHERE id = $1 LIMIT 1;",
    [user.id]
  );
  const profile = prof.ok ? prof.rows[0] : undefined;

  const response = NextResponse.json({
    ok: true,
    signedIn: true,
    user: {
      id: user.id,
      email: user.email ?? email,
      role: profile?.role ?? "patient",
      fullName: profile?.full_name ?? "",
      facilityId: profile?.facility_id ?? null,
    },
  });
  setAuthCookies(response, {
    accessToken,
    refreshToken,
    expiresIn: (json.expires_in as number | undefined) ?? 3600,
  });
  return response;
}
