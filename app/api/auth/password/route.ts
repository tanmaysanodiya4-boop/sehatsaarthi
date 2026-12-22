import { after, NextRequest, NextResponse } from "next/server";
import { checkActionRateLimit, extractClientIp, validateEmailFormat } from "@/lib/authSecurity";
import { authFail } from "@/lib/authFlow";
import { mailConfigured, sendResetCode, type MailLang } from "@/lib/mailer";
import { createServiceAdminClient } from "@/lib/supabase/server";

/**
 * "Forgot password": mails a code that /api/auth/verify accepts with a new password.
 * The answer is the same, and just as fast, whether or not the email has an account.
 */
export async function POST(req: NextRequest) {
  const ip = extractClientIp(req);
  if (!checkActionRateLimit(`reset:${ip}`, 10, 15 * 60_000)) {
    return authFail("rate_limited", "Too many requests. Please wait 15 minutes.", 429);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return authFail("bad_request", "Invalid request.", 400);
  }
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const lang: MailLang = body.lang === "hi" ? "hi" : "en";
  if (!validateEmailFormat(email)) return authFail("bad_email", "Please enter a valid email address.", 400);

  if (!mailConfigured()) {
    return authFail("mail_off", "Password reset by email is not set up on this server yet.", 503);
  }
  if (!checkActionRateLimit(`auth-mail:${email}`, 5, 15 * 60_000)) {
    return authFail("rate_limited", "Too many codes sent to this email. Please wait 15 minutes.", 429);
  }
  const admin = createServiceAdminClient();
  if (!admin) return authFail("unavailable", "Account service is offline.", 503);

  after(async () => {
    try {
      const { data } = await admin.auth.admin.generateLink({ type: "recovery", email });
      const code = data?.properties?.email_otp;
      if (code) await sendResetCode(email, code, lang);
    } catch {
      console.error("[auth] could not create a reset code");
    }
  });

  return NextResponse.json({ ok: true, needsCode: true });
}
