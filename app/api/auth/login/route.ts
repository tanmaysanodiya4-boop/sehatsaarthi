import { NextRequest } from "next/server";
import { checkActionRateLimit, extractClientIp, validateEmailFormat } from "@/lib/authSecurity";
import { authFail, passwordSignIn } from "@/lib/authFlow";
import { getServerSupabaseConfig } from "@/lib/supabase/config";

/**
 * The message for a wrong email and a wrong password is the same on purpose,
 * so nobody can find out which emails have accounts.
 */
export async function POST(req: NextRequest) {
  const ip = extractClientIp(req);
  if (!checkActionRateLimit(`login:${ip}`, 15, 15 * 60_000)) {
    return authFail("rate_limited", "Too many sign-in attempts. Please wait 15 minutes and try again.", 429);
  }

  let body: { email?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return authFail("bad_request", "Invalid request.", 400);
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!validateEmailFormat(email) || !password) {
    return authFail("invalid_credentials", "Invalid email or password.", 401);
  }

  // Second limit per account, so one email can't be guessed from many IPs.
  if (!checkActionRateLimit(`login-email:${email}`, 10, 15 * 60_000)) {
    return authFail("rate_limited", "Too many sign-in attempts for this account. Please wait 15 minutes.", 429);
  }

  if (!getServerSupabaseConfig().enabled) {
    return authFail("unavailable", "Sign-in is not set up on this server. You can keep using SehatSaarthi as a guest.", 503);
  }

  try {
    return await passwordSignIn(email, password);
  } catch {
    return authFail("unavailable", "Could not reach the sign-in service. Please try again.", 503);
  }
}
