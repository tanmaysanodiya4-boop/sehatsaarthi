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
  SEHAT_ACCESS_COOKIE,
  SEHAT_REFRESH_COOKIE,
  type AppRole,
} from "@/lib/supabase/server";
import { queryDb } from "@/lib/db";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore
}

export async function POST(req: NextRequest) {
  const ip = extractClientIp(req);
  if (!checkActionRateLimit(`login:${ip}`, 15, 15 * 60_000)) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait 15 minutes and try again." },
      { status: 429 }
    );
  }

  let body: { email?: string; password?: string };
  try {
    body = (await req.json()) as { email?: string; password?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!validateEmailFormat(email) || !password) {
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  }

  const { url, anonKey, serviceRoleKey, enabled } = getServerSupabaseConfig();
  const apiKey = anonKey || serviceRoleKey;
  if (!enabled || !apiKey) {
    return NextResponse.json(
      {
        error:
          "Authentication service is not configured. Continue using SehatSaarthi in guest mode.",
        fallbackGuest: true,
      },
      { status: 503 }
    );
  }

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
      }
    );

    if (!tokenRes.ok) {
      // Deliberately return generic message (never reveal whether email exists)
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    const tokenJson = (await tokenRes.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      user?: { id?: string; email?: string };
    };

    const accessToken = tokenJson.access_token;
    const refreshToken = tokenJson.refresh_token;
    const userId = tokenJson.user?.id;
    if (!accessToken || !userId) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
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

    const isProd = process.env.NODE_ENV === "production";
    const maxAge = Math.min(60 * 60 * 24 * 7, tokenJson.expires_in ?? 3600);
    response.cookies.set(SEHAT_ACCESS_COOKIE, accessToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isProd,
      path: "/",
      maxAge,
    });
    if (refreshToken) {
      response.cookies.set(SEHAT_REFRESH_COOKIE, refreshToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: isProd,
        path: "/",
        maxAge: 60 * 60 * 24 * 14,
      });
    }

    return response;
  } catch {
    return NextResponse.json(
      {
        error:
          "Authentication service unreachable right now. You can continue using SehatSaarthi in guest mode.",
        fallbackGuest: true,
      },
      { status: 503 }
    );
  }
}
