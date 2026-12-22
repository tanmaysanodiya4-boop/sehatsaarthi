import { NextRequest, NextResponse } from "next/server";
import {
  checkActionRateLimit,
  extractClientIp,
  normalizeIndianPhone,
  validateEmailFormat,
  validateStrongPassword,
} from "@/lib/authSecurity";
import { authFail, findAuthUser, passwordSignIn, saveProfile } from "@/lib/authFlow";
import { mailConfigured, sendAlreadyRegistered, sendVerifyCode, type MailLang } from "@/lib/mailer";
import { createServiceAdminClient } from "@/lib/supabase/server";

/**
 * Creates an account in two steps: this route mails a code, /api/auth/verify checks it.
 *
 * - An email that already has an account gets the same answer as a new one, plus a mail
 *   saying so. The website never reveals who has an account.
 * - `resend: true` sends a new code to an account that is still waiting for one.
 * - Without SMTP settings no mail can be sent, so the account opens at once and the
 *   address is NOT checked.
 */
export async function POST(req: NextRequest) {
  const ip = extractClientIp(req);
  if (!checkActionRateLimit(`signup:${ip}`, 12, 15 * 60_000)) {
    return authFail("rate_limited", "Too many signup attempts. Please wait 15 minutes and try again.", 429);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return authFail("bad_request", "Invalid request.", 400);
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const fullName = typeof body.fullName === "string" ? body.fullName.trim().slice(0, 80) : "";
  const phoneInput = typeof body.phone === "string" ? body.phone.trim() : "";
  const lang: MailLang = body.lang === "hi" ? "hi" : "en";
  const resend = body.resend === true;

  if (!validateEmailFormat(email)) return authFail("bad_email", "Please enter a valid email address.", 400);

  const phone = phoneInput ? normalizeIndianPhone(phoneInput) : "";
  if (!resend) {
    if (body.privacyConsent !== true) {
      return authFail("consent_required", "Please accept the privacy notice before creating an account.", 400);
    }
    if (fullName.length < 2) return authFail("bad_name", "Please enter your full name.", 400);
    if (phone === null) return authFail("bad_phone", "Please enter a 10-digit mobile number.", 400);
  }
  const pwCheck = validateStrongPassword(password);
  if (!pwCheck.ok) return authFail("weak_password", pwCheck.reason ?? "Password is too weak.", 400);

  // Per address, so nobody's inbox can be flooded from here.
  if (!checkActionRateLimit(`auth-mail:${email}`, 5, 15 * 60_000)) {
    return authFail("rate_limited", "Too many codes sent to this email. Please wait 15 minutes.", 429);
  }

  const admin = createServiceAdminClient();
  if (!admin) {
    return authFail("unavailable", "Account signup is offline. You can keep using SehatSaarthi as a guest.", 503);
  }

  try {
    const existing = await findAuthUser(email);
    if (existing === undefined) {
      return authFail("unavailable", "Could not reach the account service. Please try again.", 503);
    }

    if (!mailConfigured()) {
      if (existing || resend) {
        return authFail("cannot_create", "Could not create this account. If you already have one, please sign in.", 400);
      }
      const { data, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName, phone: phone || undefined },
      });
      if (error || !data.user) {
        return authFail("cannot_create", "Could not create this account. If you already have one, please sign in.", 400);
      }
      if (!(await saveProfile(data.user.id, fullName, phone ?? ""))) {
        // Never leave a login without its profile.
        await admin.auth.admin.deleteUser(data.user.id);
        return authFail("unavailable", "Could not save your details. Please try again.", 503);
      }
      return await passwordSignIn(email, password);
    }

    const waiting = { ok: true, signedIn: false, needsCode: true };

    if (existing?.confirmed) {
      if (!(await sendAlreadyRegistered(email, lang))) {
        return authFail("mail_failed", "We could not send the mail. Please try again.", 502);
      }
      return NextResponse.json(waiting);
    }
    if (!existing && resend) return NextResponse.json(waiting);

    const { data, error } = await admin.auth.admin.generateLink({
      type: "signup",
      email,
      password,
      options: resend ? undefined : { data: { full_name: fullName, phone: phone || undefined } },
    });
    const code = data?.properties?.email_otp;
    const userId = data?.user?.id;
    if (error || !code || !userId) {
      return authFail("cannot_create", "Could not create this account. Please check your details.", 400);
    }
    if (!resend && !(await saveProfile(userId, fullName, phone ?? ""))) {
      if (!existing) await admin.auth.admin.deleteUser(userId);
      return authFail("unavailable", "Could not save your details. Please try again.", 503);
    }
    if (!(await sendVerifyCode(email, code, lang))) {
      return authFail("mail_failed", "We could not send the mail. Please check the address and try again.", 502);
    }
    return NextResponse.json(waiting);
  } catch {
    return authFail("unavailable", "Could not reach the account service. Please try again.", 503);
  }
}
