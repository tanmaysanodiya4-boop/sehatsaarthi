/**
 * SehatSaarthi business model (demo): partner hospitals pay a fixed monthly fee for software, never a
 * fee or commission per patient, and paying never changes search ranking. Only partners
 * take appointment requests in the app, and a patient's details reach a hospital only after the
 * patient ticks an explicit consent box. Premium users get an instant online consult; free users
 * are queued for a short consult. No real payment is taken anywhere.
 */

export const PARTNER_PLANS = [
  {
    id: "standard" as const,
    nameEn: "Partner",
    nameHi: "पार्टनर",
    monthlyFeeInr: 4999,
    pitchEn: "Patients who find you can ask for an appointment.",
    pitchHi: "जो मरीज़ आपको देखते हैं, वे अपॉइंटमेंट माँग सकते हैं।",
    featuresEn: [
      "Appointment requests from the app",
      "One list to call, book and close every request",
      "Partner badge on your listing",
      "Direct help from our team",
    ],
    featuresHi: [
      "ऐप से अपॉइंटमेंट अनुरोध",
      "हर अनुरोध को कॉल, बुक और बंद करने की एक सूची",
      "आपकी लिस्टिंग पर पार्टनर बैज",
      "हमारी टीम से सीधी मदद",
    ],
  },
  {
    id: "plus" as const,
    nameEn: "Partner Plus",
    nameHi: "पार्टनर प्लस",
    monthlyFeeInr: 14999,
    pitchEn: "Also see patients online and know what your city needs.",
    pitchHi: "ऑनलाइन मरीज़ भी देखें और जानें कि आपके शहर को क्या चाहिए।",
    featuresEn: [
      "Everything in Partner",
      "Online consults with patients",
      "City demand report: what patients ask for",
      "Your prices next to similar hospitals",
    ],
    featuresHi: [
      "पार्टनर की सभी सुविधाएँ",
      "मरीज़ों से ऑनलाइन परामर्श",
      "शहर की मांग रिपोर्ट: मरीज़ क्या माँगते हैं",
      "आपकी कीमतें, मिलते-जुलते अस्पतालों के साथ",
    ],
  },
];

/** What every verified hospital keeps without paying. Emergency alerts and correct facts are never sold. */
export const FREE_LISTING = {
  nameEn: "Free listing",
  nameHi: "मुफ़्त लिस्टिंग",
  pitchEn: "Your own dashboard, free for as long as you want.",
  pitchHi: "आपका अपना डैशबोर्ड, जब तक चाहें मुफ़्त।",
  featuresEn: [
    "Correct your phone, beds, services and prices",
    "Emergency alerts from patients near you",
    "See how many patients looked at you",
  ],
  featuresHi: [
    "अपना फ़ोन, बेड, सेवाएँ और कीमतें सही करें",
    "पास के मरीज़ों के इमरजेंसी अलर्ट",
    "देखें कितने मरीज़ों ने आपको देखा",
  ],
};

export type PartnerPlanId = (typeof PARTNER_PLANS)[number]["id"];

export type PartnerRow = { plan: string; status: string } | null | undefined;

/** The plan that counts right now: a paused, held or missing plan is the free listing. */
export function activePlan(partner: PartnerRow): PartnerPlanId | null {
  if (!partner || partner.status !== "active") return null;
  return partner.plan === "plus" ? "plus" : "standard";
}

export function planById(id: string | null | undefined) {
  return PARTNER_PLANS.find((p) => p.id === id) ?? null;
}

/** How many new patients in a month cover the fixed fee. Null when the value is not usable. */
export function patientsToCover(monthlyFeeInr: number, valuePerPatientInr: number): number | null {
  if (!Number.isFinite(valuePerPatientInr) || valuePerPatientInr <= 0) return null;
  return Math.ceil(monthlyFeeInr / valuePerPatientInr);
}

/** Admins can open every dashboard, but a patient's number was shared with the hospital only. */
export function maskPhone(phone: string | null | undefined): string {
  const digits = String(phone ?? "").replace(/\D/g, "");
  return digits.length < 6 ? "" : `${digits.slice(0, 2)}${"•".repeat(digits.length - 4)}${digits.slice(-2)}`;
}

export const PREMIUM_PRICE_INR = 49; // per month, demo only
export const FREE_CONSULT_MINUTES = 5;
export const PREMIUM_CONSULT_MINUTES = 20;
/** Instant calls included each month; a doctor's time costs more than ₹49 can cover without a limit. */
export const PREMIUM_CONSULTS_PER_MONTH = 1;

export type ConsultTier = "premium" | "free";

/** What a consult request gets, decided on the server from the user's plan (never from the client). */
export function consultTerms(isPremium: boolean): {
  tier: ConsultTier;
  minutes: number;
  priority: number;
  waitEn: string;
  waitHi: string;
} {
  return isPremium
    ? {
        tier: "premium",
        minutes: PREMIUM_CONSULT_MINUTES,
        priority: 10,
        waitEn: "Instant: a partner doctor calls you within about 5 minutes",
        waitHi: "तुरंत: पार्टनर डॉक्टर लगभग 5 मिनट में कॉल करेंगे",
      }
    : {
        tier: "free",
        minutes: FREE_CONSULT_MINUTES,
        priority: 0,
        waitEn: `Queued: a ${FREE_CONSULT_MINUTES}-minute call when a doctor is free`,
        waitHi: `कतार में: डॉक्टर खाली होने पर ${FREE_CONSULT_MINUTES} मिनट की कॉल`,
      };
}

/** The exact sentence the patient agrees to; stored with every request. */
export function consentText(hospitalName: string): string {
  return `I agree to share my name, phone number and this request with ${hospitalName} so they can contact me about it. SehatSaarthi shares nothing else.`;
}

export function consentTextHi(hospitalName: string): string {
  return `मैं अपना नाम, फ़ोन नंबर और यह अनुरोध ${hospitalName} के साथ साझा करने की अनुमति देता/देती हूँ ताकि वे मुझसे संपर्क कर सकें। सेहतसारथी और कुछ साझा नहीं करता।`;
}

/** Indian mobile: optional +91 / 0 prefix, then 10 digits starting 6-9. Returns the 10 digits or null. */
export function normalizeIndianMobile(raw: string): string | null {
  const digits = String(raw ?? "").replace(/[^\d]/g, "");
  const ten = digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits.length === 11 && digits.startsWith("0") ? digits.slice(1) : digits;
  return /^[6-9]\d{9}$/.test(ten) ? ten : null;
}

export function cleanText(v: unknown, max: number): string {
  return String(v ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export const LEAD_STATUSES = ["new", "contacted", "booked", "completed", "closed"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];
