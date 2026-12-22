import type { AuthErrorCode } from "@/lib/authFlow";

/** Codes from the server, plus the ones the forms find by themselves. */
export type AuthMessageCode = AuthErrorCode | "network" | "empty";

export const AUTH_ERRORS: Record<AuthMessageCode, { en: string; hi: string }> = {
  invalid_credentials: {
    en: "Email or password is wrong. Please check and try again.",
    hi: "ईमेल या पासवर्ड गलत है। कृपया जाँचकर फिर से कोशिश करें।",
  },
  email_not_confirmed: {
    en: "Please confirm your email first.",
    hi: "पहले अपना ईमेल पक्का करें।",
  },
  rate_limited: {
    en: "Too many attempts. For your safety, please wait 15 minutes.",
    hi: "बहुत ज़्यादा कोशिशें हुईं। सुरक्षा के लिए 15 मिनट बाद कोशिश करें।",
  },
  unavailable: {
    en: "We could not reach the account service. Please try again. Everything else still works without an account.",
    hi: "खाता सेवा से संपर्क नहीं हुआ। फिर से कोशिश करें। बाकी सब बिना खाते के चलता रहेगा।",
  },
  bad_request: {
    en: "Something went wrong. Please try again.",
    hi: "कुछ गड़बड़ हुई। कृपया फिर से कोशिश करें।",
  },
  network: {
    en: "No internet connection. Please check your network and try again.",
    hi: "इंटरनेट नहीं है। नेटवर्क जाँचकर फिर से कोशिश करें।",
  },
  empty: {
    en: "Please enter your email and password.",
    hi: "कृपया ईमेल और पासवर्ड डालें।",
  },
  bad_email: {
    en: "This email doesn't look right (example: name@gmail.com).",
    hi: "ईमेल सही नहीं लग रहा (उदाहरण: name@gmail.com)।",
  },
  bad_name: {
    en: "Please enter your full name.",
    hi: "कृपया अपना पूरा नाम लिखें।",
  },
  bad_phone: {
    en: "Please enter a 10-digit mobile number, or leave it empty.",
    hi: "10 अंकों का मोबाइल नंबर डालें, या खाली छोड़ दें।",
  },
  weak_password: {
    en: "The password needs 8 characters with a capital letter, a small letter and a number.",
    hi: "पासवर्ड में 8 अक्षर हों: एक बड़ा अक्षर, एक छोटा अक्षर और एक अंक।",
  },
  consent_required: {
    en: "Please tick the privacy box to continue.",
    hi: "आगे बढ़ने के लिए गोपनीयता वाले बॉक्स पर टिक करें।",
  },
  cannot_create: {
    en: "We could not create this account. If you already have one, please sign in.",
    hi: "यह खाता नहीं बन सका। अगर पहले से खाता है, तो साइन इन करें।",
  },
  bad_code: {
    en: "This code is wrong or too old. Check the newest mail, or ask for a new code.",
    hi: "यह कोड गलत है या पुराना हो गया। सबसे नया मेल देखें, या नया कोड मँगाएँ।",
  },
  mail_failed: {
    en: "We could not send the mail. Check the email address and try again.",
    hi: "मेल नहीं भेजा जा सका। ईमेल जाँचकर फिर से कोशिश करें।",
  },
  mail_off: {
    en: "Password reset by email is not switched on yet. Please contact the SehatSaarthi team.",
    hi: "ईमेल से पासवर्ड बदलना अभी चालू नहीं है। कृपया SehatSaarthi टीम से संपर्क करें।",
  },
};

export interface AuthReply<U = unknown> {
  ok: boolean;
  code?: AuthMessageCode;
  signedIn?: boolean;
  needsCode?: boolean;
  user?: U;
}

/** POST that never throws: a lost connection comes back as `code: "network"`. */
export async function authRequest<U = unknown>(path: string, body: unknown): Promise<AuthReply<U>> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      credentials: "same-origin",
    });
  } catch {
    return { ok: false, code: "network" };
  }
  const json = (await res.json().catch(() => ({}))) as Partial<AuthReply<U>>;
  if (res.ok && json.ok) return { ...json, ok: true };
  return { ok: false, code: json.code && json.code in AUTH_ERRORS ? json.code : "bad_request" };
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function passwordRules(password: string) {
  return [
    { ok: password.length >= 8, en: "8+ characters", hi: "8+ अक्षर" },
    { ok: /[A-Z]/.test(password), en: "Capital letter (A-Z)", hi: "बड़ा अक्षर (A-Z)" },
    { ok: /[a-z]/.test(password), en: "Small letter (a-z)", hi: "छोटा अक्षर (a-z)" },
    { ok: /\d/.test(password), en: "Number (0-9)", hi: "अंक (0-9)" },
  ];
}
