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
    featuresEn: [
      "Appointment requests from SehatSaarthi patients",
      "Appointment desk: see, confirm and close every request",
      "Partner badge on Find care",
      "Direct line to the SehatSaarthi team",
    ],
    featuresHi: [
      "सेहतसारथी मरीज़ों से अपॉइंटमेंट अनुरोध",
      "अपॉइंटमेंट डेस्क: हर अनुरोध देखें, पक्का करें और बंद करें",
      "Find care पर पार्टनर बैज",
      "सेहतसारथी टीम से सीधा संपर्क",
    ],
  },
  {
    id: "plus" as const,
    nameEn: "Partner Plus",
    nameHi: "पार्टनर प्लस",
    monthlyFeeInr: 14999,
    featuresEn: [
      "Everything in Partner",
      "Online consults from Premium patients",
      "Hospital-reported prices shown to patients",
      "Monthly demand report for your city",
    ],
    featuresHi: [
      "पार्टनर की सभी सुविधाएँ",
      "प्रीमियम मरीज़ों से ऑनलाइन परामर्श",
      "मरीज़ों को आपकी बताई कीमतें दिखेंगी",
      "आपके शहर की मासिक मांग रिपोर्ट",
    ],
  },
];

export type PartnerPlanId = (typeof PARTNER_PLANS)[number]["id"];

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
