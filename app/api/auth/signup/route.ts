import { NextRequest, NextResponse } from "next/server";
import dns from "node:dns";
import {
  checkActionRateLimit,
  extractClientIp,
  validateEmailFormat,
  validateStrongPassword,
} from "@/lib/authSecurity";
import { getServerSupabaseConfig } from "@/lib/supabase/config";
import {
  createServiceAdminClient,
  createSsrSupabaseClient,
  SEHAT_ACCESS_COOKIE,
  SEHAT_REFRESH_COOKIE,
} from "@/lib/supabase/server";
import { queryDb } from "@/lib/db";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore
}

export async function POST(req: NextRequest) {
  const ip = extractClientIp(req);
  if (!checkActionRateLimit(`signup:${ip}`, 8, 15 * 60_000)) {
    return NextResponse.json(
      { error: "Too many signup attempts. Please wait 15 minutes and try again." },
      { status: 429 }
    );
  }

  let body: {
    email?: string;
    password?: string;
    fullName?: string;
    phone?: string;
    privacyConsent?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const fullName = typeof body.fullName === "string" ? body.fullName.trim().slice(0, 80) : "";
  const phone = typeof body.phone === "string" ? body.phone.trim().slice(0, 20) : "";

  if (!body.privacyConsent) {
    return NextResponse.json(
      { error: "Please review and accept the privacy notice before creating an account." },
      { status: 400 }
    );
  }

  if (!validateEmailFormat(email) || !fullName || fullName.length < 2) {
    return NextResponse.json(
      { error: "Please enter a valid full name and email address." },
      { status: 400 }
    );
  }

  const pwCheck = validateStrongPassword(password);
  if (!pwCheck.ok) {
    return NextResponse.json({ error: pwCheck.reason }, { status: 400 });
  }

  const { url, anonKey, serviceRoleKey, enabled } = getServerSupabaseConfig();
  const apiKey = anonKey || serviceRoleKey;
  if (!enabled || !apiKey) {
    return NextResponse.json(
      {
        error:
          "Account signup service is currently offline. Continue using SehatSaarthi in guest mode.",
        fallbackGuest: true,
      },
      { status: 503 }
    );
  }

  try {
    // Attempt standard signup first
    const signUpRes = await fetch(`${url.replace(/\/$/, "")}/auth/v1/signup`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: apiKey,
      },
      body: JSON.stringify({
        email,
        password,
        data: {
          full_name: fullName,
          phone: phone || undefined,
        },
      }),
    });

    const signUpJson = (await signUpRes.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      user?: { id?: string; email?: string };
      id?: string;
      msg?: string;
      error_description?: string;
    };

    if (!signUpRes.ok) {
      // Generic message avoids account enumeration
      return NextResponse.json(
        {
          error:
            "Unable to create account with these details. Please check your input or try signing in.",
        },
        { status: 400 }
      );
    }

    let accessToken = signUpJson.access_token;
    let refreshToken = signUpJson.refresh_token;
    let userId = signUpJson.user?.id ?? signUpJson.id;

    // For demo projects where Supabase still requires confirmation before issuing a token,
    // verify demo autoconfirm via admin client and obtain immediate session when available.
    if (!accessToken && serviceRoleKey && userId) {
      const adminClient = createServiceAdminClient();
      if (adminClient) {
        await adminClient.auth.admin.updateUserById(userId, {
          email_confirm: true,
        });
        const tokRes = await fetch(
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
        if (tokRes.ok) {
          const tok = (await tokRes.json()) as {
            access_token?: string;
            refresh_token?: string;
            user?: { id?: string };
          };
          accessToken = tok.access_token;
          refreshToken = tok.refresh_token;
          userId = tok.user?.id ?? userId;
        }
      }
    }

    if (userId) {
      // Guarantee patient profile exists cleanly
      await queryDb(
        `INSERT INTO public.profiles (id, role, full_name, phone)
         VALUES ($1, 'patient', $2, NULLIF($3, ''))
         ON CONFLICT (id) DO UPDATE
           SET full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name),
               phone = COALESCE(EXCLUDED.phone, public.profiles.phone);`,
        [userId, fullName, phone]
      );
    }

    if (anonKey && accessToken && refreshToken) {
      const ssr = await createSsrSupabaseClient();
      await ssr?.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
    }

    const response = NextResponse.json({
      ok: true,
      signedIn: Boolean(accessToken),
      user: {
        id: userId,
        email,
        role: "patient",
        fullName,
      },
    });

    if (accessToken) {
      const isProd = process.env.NODE_ENV === "production";
      response.cookies.set(SEHAT_ACCESS_COOKIE, accessToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: isProd,
        path: "/",
        maxAge: Math.min(60 * 60 * 24 * 7, signUpJson.expires_in ?? 3600),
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
    }

    return response;
  } catch {
    return NextResponse.json(
      {
        error:
          "Account signup service unreachable right now. You can continue using SehatSaarthi in guest mode.",
        fallbackGuest: true,
      },
      { status: 503 }
    );
  }
}
