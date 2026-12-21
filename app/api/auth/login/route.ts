import { NextRequest, NextResponse } from "next/server";
import dns from "node:dns";
import {
  checkActionRateLimit,
  extractClientIp,
  validateEmailFormat,
} from "@/lib/authSecurity";
import { getServerSupabaseConfig } from "@/lib/supabase/config";
import {
  createSsrSupabaseClient,
  setAuthCookies,
  type AppRole,
} from "@/lib/supabase/server";
import { queryDb } from "@/lib/db";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore
}

/**
 * Error codes the sign-in form translates into English / Hindi.
 * The message for a wrong email and a wrong password is the same on purpose,
 * so nobody can find out which emails have accounts.
 */
type LoginErrorCode =
  | "invalid_credentials"
  | "email_not_confirmed"
  | "rate_limited"
  | "unavailable"
  | "bad_request";

function fail(code: LoginErrorCode, error: string, status: number) {
  return NextResponse.json(
    { ok: false, code, error, fallbackGuest: code === "unavailable" },
    { status }
  );
}

export async function POST(req: NextRequest) {
  const ip = extractClientIp(req);
  if (!checkActionRateLimit(`login:${ip}`, 15, 15 * 60_000)) {
    return fail("rate_limited", "Too many sign-in attempts. Please wait 15 minutes and try again.", 429);
  }

  let body: { email?: string; password?: string };
  try {
    body = (await req.json()) as { email?: string; password?: string };
  } catch {
    return fail("bad_request", "Invalid request.", 400);
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!validateEmailFormat(email) || !password) {
    return fail("invalid_credentials", "Invalid email or password.", 401);
  }

  // Second limit per account, so one email can't be guessed from many IPs.
  if (!checkActionRateLimit(`login-email:${email}`, 10, 15 * 60_000)) {
    return fail("rate_limited", "Too many sign-in attempts for this account. Please wait 15 minutes.", 429);
  }

  const { url, anonKey, serviceRoleKey, enabled } = getServerSupabaseConfig();
  const apiKey = anonKey || serviceRoleKey;
  if (!enabled || !apiKey) {
    return fail("unavailable", "Sign-in is not set up on this server. You can keep using SehatSaarthi as a guest.", 503);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const tokenRes = await fetch(
      `${url.replace(/\/$/, "")}/auth/v1/token?grant_type=password`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: apiKey,
        },
        body: JSON.stringify({ email, password }),
        signal: controller.signal,
      }
    );

    if (!tokenRes.ok) {
      let errorCode = "";
      try {
        const errJson = (await tokenRes.json()) as { error_code?: string };
        errorCode = errJson.error_code ?? "";
      } catch {
        // Non-JSON error body
      }
      if (errorCode === "email_not_confirmed") {
        return fail("email_not_confirmed", "Please confirm your email first. Check your inbox for the link.", 403);
      }
      if (tokenRes.status >= 500) {
        return fail("unavailable", "Sign-in service is busy right now. Please try again in a minute.", 503);
      }
      return fail("invalid_credentials", "Invalid email or password.", 401);
    }

    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      user?: { id?: string; email?: string };
    };

    const accessToken = tokenJson.access_token;
    const refreshToken = tokenJson.refresh_token ?? null;
    const userId = tokenJson.user?.id;
    if (!accessToken || !userId) {
      return fail("invalid_credentials", "Invalid email or password.", 401);
    }

    // Sync @supabase/ssr cookies when ANON key is configured
    if (anonKey && refreshToken) {
      const ssr = await createSsrSupabaseClient();
      await ssr?.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
    }

    // Always read authoritative role & facility_id from public.profiles
    const profRes = await queryDb<{
      role: AppRole;
      full_name: string;
      facility_id: string | null;
    }>(
      "SELECT role::text AS role, full_name, facility_id FROM public.profiles WHERE id = $1 LIMIT 1;",
      [userId]
    );
    const profile = profRes.ok ? profRes.rows[0] : undefined;

    const response = NextResponse.json({
      ok: true,
      user: {
        id: userId,
        email: tokenJson.user?.email ?? email,
        role: profile?.role ?? "patient",
        fullName: profile?.full_name ?? "",
        facilityId: profile?.facility_id ?? null,
      },
    });

    setAuthCookies(response, {
      accessToken,
      refreshToken,
      expiresIn: tokenJson.expires_in ?? 3600,
    });

    return response;
  } catch {
    return fail(
      "unavailable",
      "Could not reach the sign-in service. Check your internet, or keep using SehatSaarthi as a guest.",
      503
    );
  } finally {
    clearTimeout(timer);
  }
}
