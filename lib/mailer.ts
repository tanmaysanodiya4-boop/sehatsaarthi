import nodemailer, { type Transporter } from "nodemailer";

/**
 * Sends SehatSaarthi's own mails (verification codes, password reset, hospital claims).
 *
 * Needs SMTP_USER and SMTP_PASS on the server. SMTP_HOST and SMTP_PORT default to Gmail,
 * where SMTP_PASS is a Google "app password", not the normal Gmail password.
 * Server only: never import this from a client component.
 */

export type MailLang = "en" | "hi";

let transporter: Transporter | null = null;

export function mailConfigured(): boolean {
  return Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
}

function getTransporter(): Transporter {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 465;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST?.trim() || "smtp.gmail.com",
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER?.trim(),
        // Google shows app passwords in groups of four; the spaces are not part of it.
        pass: process.env.SMTP_PASS?.replace(/\s+/g, ""),
      },
      connectionTimeout: 8_000,
      greetingTimeout: 8_000,
      socketTimeout: 12_000,
    });
  }
  return transporter;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

interface MailContent {
  subject: string;
  heading: string;
  lines: string[];
  code?: string;
  footer: string;
}

function render(c: MailContent, lang: MailLang): { html: string; text: string } {
  const text = [c.heading, "", ...(c.code ? [c.code, ""] : []), ...c.lines, "", c.footer].join("\n");
  const code = c.code
    ? `<p style="margin:20px 0;padding:16px;background:#f3f6f0;border-radius:12px;text-align:center;font-size:32px;font-weight:700;letter-spacing:8px;color:#275636;font-family:monospace">${escapeHtml(c.code)}</p>`
    : "";
  const html = `<!doctype html><html lang="${lang}"><body style="margin:0;background:#faf7ef;padding:24px 12px;font-family:Arial,sans-serif;color:#1f2937">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:16px;padding:28px">
<p style="margin:0 0 16px;font-weight:700;color:#275636">SehatSaarthi</p>
<h1 style="margin:0;font-size:20px;line-height:1.35">${escapeHtml(c.heading)}</h1>
${code}
${c.lines.map((l) => `<p style="margin:12px 0 0;font-size:15px;line-height:1.6">${escapeHtml(l)}</p>`).join("\n")}
<p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.5;color:#6b7280">${escapeHtml(c.footer)}</p>
</div></body></html>`;
  return { html, text };
}

/** Returns false (never throws) when the mail could not be handed to the mail server. */
async function send(to: string, content: MailContent, lang: MailLang): Promise<boolean> {
  if (!mailConfigured()) return false;
  try {
    const from = process.env.MAIL_FROM?.trim() || process.env.SMTP_USER!.trim();
    await getTransporter().sendMail({
      from: { name: "SehatSaarthi", address: from },
      to: { name: "", address: to },
      subject: content.subject,
      ...render(content, lang),
    });
    return true;
  } catch (err) {
    // The code only: SMTP error text can contain the recipient's address.
    console.error("[mail] send failed:", (err as { code?: string }).code ?? "unknown");
    return false;
  }
}

const IGNORE = {
  en: "Didn't ask for this? You can safely ignore this mail. SehatSaarthi never asks for this code on a call or in chat.",
  hi: "आपने यह नहीं माँगा था? इस मेल को अनदेखा कर दें। SehatSaarthi यह कोड कभी कॉल या चैट पर नहीं माँगता।",
};

export function sendVerifyCode(to: string, code: string, lang: MailLang) {
  return send(
    to,
    lang === "hi"
      ? {
          subject: `${code} आपका SehatSaarthi कोड है`,
          heading: "अपना ईमेल पक्का करें",
          code,
          lines: ["खाता चालू करने के लिए यह कोड वेबसाइट पर डालें। कोड एक ही बार और थोड़ी देर तक चलेगा।"],
          footer: IGNORE.hi,
        }
      : {
          subject: `${code} is your SehatSaarthi code`,
          heading: "Confirm your email",
          code,
          lines: ["Enter this code on the website to activate your account. It works once, for a short time."],
          footer: IGNORE.en,
        },
    lang
  );
}

export function sendResetCode(to: string, code: string, lang: MailLang) {
  return send(
    to,
    lang === "hi"
      ? {
          subject: `${code} पासवर्ड बदलने का कोड`,
          heading: "नया पासवर्ड बनाएँ",
          code,
          lines: ["नया पासवर्ड बनाने के लिए यह कोड वेबसाइट पर डालें। कोड एक ही बार और थोड़ी देर तक चलेगा।"],
          footer: IGNORE.hi,
        }
      : {
          subject: `${code} is your password reset code`,
          heading: "Set a new password",
          code,
          lines: ["Enter this code on the website to set a new password. It works once, for a short time."],
          footer: IGNORE.en,
        },
    lang
  );
}

/** Someone tried to sign up with an email that already has an account. */
export function sendAlreadyRegistered(to: string, lang: MailLang) {
  return send(
    to,
    lang === "hi"
      ? {
          subject: "आपका SehatSaarthi खाता पहले से है",
          heading: "इस ईमेल पर खाता पहले से बना है",
          lines: ["नया खाता बनाने की ज़रूरत नहीं है। साइन इन करें, या पासवर्ड भूल गए हों तो साइन इन पेज से उसे बदल लें।"],
          footer: "यह आपने नहीं किया? कुछ करने की ज़रूरत नहीं, आपका खाता सुरक्षित है।",
        }
      : {
          subject: "You already have a SehatSaarthi account",
          heading: "This email already has an account",
          lines: ["You don't need a new one. Sign in, or choose \"Forgot password?\" on the sign-in page to set a new password."],
          footer: "Wasn't you? Nothing to do, your account is safe.",
        },
    lang
  );
}

/** Hospital claim mails carry both languages: we don't store which one the staff member uses. */
export function sendClaimReceived(to: string, hospital: string) {
  return send(
    to,
    {
      subject: "We received your hospital request | आपका अनुरोध मिल गया",
      heading: `Request received: ${hospital}`,
      lines: [
        "Our team will check your details. We will mail you when there is a decision.",
        "हमारी टीम आपकी जानकारी जाँचेगी। फ़ैसला होते ही आपको मेल मिलेगा।",
      ],
      footer: "SehatSaarthi, hospital partners",
    },
    "en"
  );
}

export function sendClaimDecision(to: string, hospital: string, approved: boolean) {
  return send(
    to,
    approved
      ? {
          subject: "Your hospital is approved | आपका अस्पताल मंज़ूर हो गया",
          heading: `Approved: ${hospital}`,
          lines: [
            "Your own hospital dashboard is ready and free. Sign in with this email and choose Hospital.",
            "आपका अपना अस्पताल डैशबोर्ड तैयार है और मुफ़्त है। इसी ईमेल से साइन इन करें और 'अस्पताल' चुनें।",
          ],
          footer: "SehatSaarthi, hospital partners",
        }
      : {
          subject: "About your hospital request | आपके अनुरोध के बारे में",
          heading: `Not approved: ${hospital}`,
          lines: [
            "We could not confirm these details. Open the hospital registration page to see the note and send the request again.",
            "हम यह जानकारी पक्की नहीं कर सके। अस्पताल रजिस्ट्रेशन पेज पर नोट देखें और फिर से अनुरोध भेजें।",
          ],
          footer: "SehatSaarthi, hospital partners",
        },
    "en"
  );
}
