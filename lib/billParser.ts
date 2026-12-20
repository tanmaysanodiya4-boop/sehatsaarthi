/**
 * Pure hospital bill/estimate text parser using regex + fuzzy category matching.
 * Supports English, Hindi, and Hinglish billing lines.
 */

export type BillCategory =
  | "consultation"
  | "diagnostics"
  | "procedure"
  | "room"
  | "medicines"
  | "followUp"
  | "misc";

export interface ParsedLineItem {
  id: string;
  description: string;
  quantity: number;
  amount: number;
  category: BillCategory;
}

export interface ParsedBill {
  items: ParsedLineItem[];
  statedTotal?: number;
  computedTotal: number;
}

export interface SyntheticBillSample {
  id: "fair" | "inflated";
  labelEn: string;
  labelHi: string;
  treatmentId: string;
  city: "Bhopal" | "Indore" | "Jabalpur";
  hospitalType: "government" | "trust" | "private";
  roomType: "general" | "semi-private" | "private";
  rawText: string;
}

/**
 * 2 realistic SYNTHETIC bills for instant zero-OCR demo testing.
 */
export const SYNTHETIC_SAMPLE_BILLS: SyntheticBillSample[] = [
  {
    id: "fair",
    labelEn: "Fair Sample Bill (Trust Hospital · Appendectomy)",
    labelHi: "उचित बिल उदाहरण (ट्रस्ट अस्पताल · अपेन्डिक्स)",
    treatmentId: "trt-04",
    city: "Bhopal",
    hospitalType: "trust",
    roomType: "semi-private",
    rawText: `SYNTHETIC SAMPLE ESTIMATE - Narmada Janseva Trust Hospital, Bhopal
Treatment: Laparoscopic Appendectomy (3 Days Semi-Private)
Initial Surgeon Consultation & Assessment x 1 - Rs 2,200
CBC, LFT, RFT & Abdominal Ultrasound Panel x 1 - Rs 4,400
Semi-Private Ward Room & Nursing (3 days) x 3 - Rs 5,400
Laparoscopic Appendectomy Procedure & OT Charges x 1 - Rs 18,500
Inpatient Antibiotics, IV Fluids & Pharmacy x 1 - Rs 4,200
Post-op Follow-up & Suture Removal Visit x 1 - Rs 1,500
Total Payable: Rs 36,200`,
  },
  {
    id: "inflated",
    labelEn: "Inflated Sample Bill (Overpriced & Duplicate Flags)",
    labelHi: "अधिक बिल उदाहरण (ओवरचार्ज व डुप्लीकेट जांच)",
    treatmentId: "trt-04",
    city: "Bhopal",
    hospitalType: "private",
    roomType: "semi-private",
    rawText: `SYNTHETIC SAMPLE BILL - City Metro Private Care, Bhopal
Treatment: Laparoscopic Appendectomy (3 Days Semi-Private)
Specialist Surgeon Consultation Fee x 2 - Rs 9,500
Semi-Private Room & Nursing Charges x 3 - Rs 24,000
CBC, LFT & Ultrasound Abdomen Panel x 1 - Rs 8,500
CBC, LFT & Ultrasound Abdomen Panel x 1 - Rs 8,500
Surgical Procedure Package Charges x 1 - Rs 55,000
Pharmacy, Injections & Surgical Consumables x 1 - Rs 28,000
Miscellaneous & Hospital Admin Charges x 1 - Rs 18,000
Grand Total: Rs 1,51,500`,
  },
];

const CATEGORY_KEYWORDS: Record<BillCategory, string[]> = {
  room: [
    "room",
    "ward",
    "bed",
    "icu",
    "nicu",
    "nursing",
    "semi-private",
    "semi private",
    "deluxe",
    "stay",
    "कमरा",
    "वार्ड",
    "बेड",
  ],
  consultation: [
    "consult",
    "opd",
    "doctor",
    "physician",
    "surgeon fee",
    "visiting",
    "specialist",
    "परामर्श",
    "डॉक्टर",
  ],
  diagnostics: [
    "cbc",
    "blood",
    "lab",
    "pathology",
    "xray",
    "x-ray",
    "mri",
    "ct ",
    "ultrasound",
    "sonography",
    "ecg",
    "echo",
    "biopsy",
    "test",
    "panel",
    "diagnostic",
    "imaging",
    "जांच",
    "लैब",
  ],
  procedure: [
    "surgery",
    "surgical",
    "procedure",
    "operation",
    "ot ",
    "theatre",
    "anesthesia",
    "anaesthesia",
    "appendectomy",
    "cataract",
    "angioplasty",
    "stent",
    "implant",
    "delivery",
    "caesarean",
    "dialysis",
    "lithotripsy",
    "ऑपरेशन",
    "सर्जरी",
  ],
  medicines: [
    "medicine",
    "medicines",
    "pharmacy",
    "drug",
    "tablet",
    "injection",
    "saline",
    "antibiotic",
    "iv fluid",
    "consumable",
    "syringe",
    "gloves",
    "दवा",
    "दवाई",
    "दवाइयां",
    "मेडिकल",
  ],
  followUp: [
    "follow",
    "follow-up",
    "followup",
    "rehab",
    "physiotherapy",
    "dressing",
    "suture",
    "post-op",
    "post op",
    "फॉलो",
    "ड्रेसिंग",
  ],
  misc: [
    "misc",
    "miscellaneous",
    "other",
    "admin",
    "registration",
    "admission fee",
    "file charge",
    "service charge",
    "documentation",
    "अन्य",
    "प्रशासन",
  ],
};

const TOTAL_LINE_REGEX =
  /\b(grand\s*total|net\s*payable|total\s*payable|total\s*amount|bill\s*total|sub\s*total|subtotal|total\b|कुल\s*राशि|देय\s*राशि)/i;

const IGNORE_LINE_REGEX =
  /\b(invoice|receipt|gstin|patient\s*name|uhid|date|phone|mobile|address|doctor\s*name|synthetic\s*sample|treatment:)\b/i;

/**
 * Classifies a line item description into one of our 7 billing categories
 * using keyword hits + lightweight token prefix similarity.
 */
export function classifyLineCategory(description: string): BillCategory {
  const lower = description.toLowerCase();

  let bestCategory: BillCategory = "misc";
  let bestScore = 0;

  (Object.keys(CATEGORY_KEYWORDS) as BillCategory[]).forEach((cat) => {
    let score = 0;
    for (const kw of CATEGORY_KEYWORDS[cat]) {
      if (lower.includes(kw)) {
        score += kw.length >= 6 ? 3 : 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestCategory = cat;
    }
  });

  // Fuzzy fallback for slightly OCR-garbled tokens (e.g. "pharmcy", "diagnostc")
  if (bestScore === 0) {
    const tokens = lower.split(/[^a-z]+/).filter((t) => t.length >= 4);
    for (const token of tokens) {
      const prefix = token.slice(0, 4);
      (Object.keys(CATEGORY_KEYWORDS) as BillCategory[]).forEach((cat) => {
        if (
          CATEGORY_KEYWORDS[cat].some((kw) => kw.startsWith(prefix))
        ) {
          bestCategory = cat;
          bestScore = 1;
        }
      });
    }
  }

  return bestCategory;
}

function parseNumericAmount(raw: string): number {
  const cleaned = raw.replace(/,/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

/**
 * Parses raw OCR or pasted hospital bill text into structured editable line items.
 */
export function parseBillText(rawText: string): ParsedBill {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items: ParsedLineItem[] = [];
  let statedTotal: number | undefined;

  lines.forEach((line, idx) => {
    // Extract trailing price amount (handles Rs 18,000 | ₹4,500.00 | INR 12000 | 12000)
    const amountMatch = line.match(
      /(?:rs\.?|inr|₹)?\s*([\d]{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d{3,8}(?:\.\d{1,2})?)\s*$/i
    );
    if (!amountMatch) return;

    const amount = parseNumericAmount(amountMatch[1]);
    if (amount <= 0) return;

    const prefixPart = line
      .slice(0, amountMatch.index)
      .replace(/[-–—:|]+$/, "")
      .trim();

    if (!prefixPart) return;

    if (TOTAL_LINE_REGEX.test(prefixPart)) {
      if (!/sub\s*total|subtotal/i.test(prefixPart)) {
        statedTotal = amount;
      }
      return;
    }

    if (IGNORE_LINE_REGEX.test(prefixPart) && prefixPart.length < 40) {
      return;
    }

    // Extract optional quantity ("x 3", "qty 2", or trailing standalone integer column)
    let quantity = 1;
    let description = prefixPart;

    const xQtyMatch = prefixPart.match(/\b(?:x|qty\.?)\s*(\d{1,2})\s*$/i);
    if (xQtyMatch) {
      quantity = Math.max(1, Number(xQtyMatch[1]));
      description = prefixPart.slice(0, xQtyMatch.index).trim();
    } else {
      const colQtyMatch = prefixPart.match(/\s+(\d{1,2})\s*$/);
      if (colQtyMatch && prefixPart.slice(0, colQtyMatch.index).trim().length > 3) {
        quantity = Math.max(1, Number(colQtyMatch[1]));
        description = prefixPart.slice(0, colQtyMatch.index).trim();
      }
    }

    description = description.replace(/[-–—:|]+$/, "").trim();
    if (description.length < 2) return;

    items.push({
      id: `line-${idx}-${items.length + 1}`,
      description,
      quantity,
      amount,
      category: classifyLineCategory(description),
    });
  });

  const computedTotal = items.reduce((sum, item) => sum + item.amount, 0);

  return {
    items,
    statedTotal,
    computedTotal,
  };
}
