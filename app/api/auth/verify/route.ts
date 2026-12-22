import { NextRequest } from "next/server";
import {
  checkActionRateLimit,
  extractClientIp,
  validateEmailFormat,
  validateStrongPassword,
} from "@/lib/authSecurity";
import { authFail, authPost, passwordSignIn } from "@/lib/authFlow";
import { createServiceAdminClient } from "@/lib/supabase/server";

/**
 * Checks a mailed code, then signs the person in. Used for a new account
 * (`purpose: "signup"`) and for a new password (`purpose: "reset"`).
 *
 * The password always comes with the code and is set only after the code is right.
 * So someone who signed up earlier with another person's email can't keep a working
 * password once the real owner confirms the address.
 */
export async function POST(req: NextRequest) {
  const ip = extractClientIp(req);
  if (!checkActionRateLimit(`verify:${ip}`, 20, 15 * 60_000)) {
    return authFail("rate_limited", "Too many attempts. Please wait 15 minutes.", 429);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return authFail("bad_request", "Invalid request.", 400);
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const code = typeof body.code === "string" ? body.code.replace(/\D/g, "") : "";
  const password = typeof body.password === "string" ? body.password : "";
  const purpose = body.purpose === "reset" ? "recovery" : "signup";

  if (!validateEmailFormat(email)) return authFail("bad_email", "Please enter a valid email address.", 400);
  const pwCheck = validateStrongPassword(password);
  if (!pwCheck.ok) return authFail("weak_password", pwCheck.reason ?? "Password is too weak.", 400);
  if (code.length < 6 || code.length > 10) return authFail("bad_code", "This code is not right.", 400);
  if (!checkActionRateLimit(`verify-email:${email}`, 8, 15 * 60_000)) {
    return authFail("rate_limited", "Too many attempts. Please wait 15 minutes.", 429);
  }

  const admin = createServiceAdminClient();
  if (!admin) return authFail("unavailable", "Account service is offline.", 503);

  try {
    const check = await authPost("verify", { type: purpose, email, token: code });
    const user = check.json.user as { id?: string } | undefined;
    if (!check.ok || !user?.id) {
      if (check.status >= 500) return authFail("unavailable", "Account service is busy. Please try again.", 503);
      return authFail("bad_code", "This code is wrong or too old.", 400);
    }

    const { error } = await admin.auth.admin.updateUserById(user.id, { password });
    if (error) {
      return authFail("unavailable", "Could not save your password. Please ask for a new code.", 503);
    }
    // Ends every older session, on all devices.
    const token = check.json.access_token as string | undefined;
    if (token) await admin.auth.admin.signOut(token, "global").catch(() => undefined);

    return await passwordSignIn(email, password);
  } catch {
    return authFail("unavailable", "Could not reach the account service. Please try again.", 503);
  }
}
