import { estimate } from "./costEstimator";
import { getCostFactors } from "./data";
import type { BillCategory, ParsedLineItem } from "./billParser";
import type { City, HospitalType, RoomType } from "./types";

export type LineFlagSeverity = "ok" | "amber" | "red";

export interface LineStatus {
  item: ParsedLineItem;
  status: LineFlagSeverity;
  reasonsEn: string[];
  reasonsHi: string[];
}

export interface CategoryComparison {
  category: BillCategory;
  billed: number;
  expectedMid: number;
  expectedHigh: number;
  ratioToHigh: number;
  status: LineFlagSeverity;
}

export interface BillQuestion {
  en: string;
  hi: string;
}

export interface BillAnalysis {
  fairPriceScore: number; // 0-100
  totalBilled: number;
  expectedBenchmarkMid: number;
  expectedBenchmarkHigh: number;
  estimatedOvercharge: {
    low: number;
    high: number;
  };
  lineStatuses: LineStatus[];
  categoryComparisons: CategoryComparison[];
  questionsToAsk: BillQuestion[];
  summaryEn: string;
  summaryHi: string;
  flagCounts: {
    red: number;
    amber: number;
    duplicates: number;
    lumpSums: number;
    miscExcess: boolean;
    medicinesExcess: boolean;
  };
}

export interface AnalyzeBillInput {
  items: ParsedLineItem[];
  treatmentId: string;
  city: City;
  hospitalType: HospitalType;
  roomType: RoomType;
  statedTotal?: number;
}

const VAGUE_LUMP_TERMS = [
  "package",
  "lump",
  "misc",
  "miscellaneous",
  "other",
  "charges",
  "hospital",
  "admin",
  "service",
  "general",
  "ward charges",
  "surgical charges",
];

function formatInrPlain(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

function normalizeDesc(desc: string): string {
  return desc
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/g, " ")
    .trim();
}

function isVagueLumpSum(item: ParsedLineItem): boolean {
  if (item.amount < 10_000) return false;
  if (item.amount % 1000 !== 0) return false;
  const lower = item.description.toLowerCase();
  const hasVague = VAGUE_LUMP_TERMS.some((t) => lower.includes(t));
  const looksSpecific =
    /\b(stent|implant|mri|ct|cataract|appendectomy|angioplasty|dialysis)\b/i.test(
      lower
    ) && !/package|charges/i.test(lower);
  return hasVague || (item.quantity === 1 && !looksSpecific);
}

/**
 * Pure hospital bill anomaly & overcharge analyzer benchmarked against
 * /lib/costEstimator.ts for the selected treatment, city, hospital type, and room.
 */
export function analyzeBill(input: AnalyzeBillInput): BillAnalysis {
  const { items, treatmentId, city, hospitalType, roomType } = input;
  const est = estimate({
    treatmentId,
    city,
    hospitalType,
    roomType,
  });
  const factors = getCostFactors();

  const totalBilled =
    items.reduce((s, i) => s + Math.max(0, i.amount), 0) ||
    input.statedTotal ||
    0;

  const bandFactor = est ? 1 + est.range.bandPercent / 100 : 1.16;
  const stayDays = est?.treatment.typicalStayDays ?? 1;
  const cFactor = factors.cityFactors[city] ?? 1.0;
  const hFactor = factors.hospitalTypeFactors[hospitalType] ?? 1.0;
  const rFactor = factors.roomFactors[roomType] ?? 1.0;

  const roomMid =
    stayDays > 0
      ? Math.round(stayDays * 2200 * cFactor * hFactor * rFactor)
      : 500;

  // Expected mid & high ceilings per category
  const categoryMid: Record<BillCategory, number> = {
    consultation: Math.max(300, est?.itemized.consultation ?? 600),
    diagnostics: Math.max(500, est?.itemized.diagnostics ?? 2000),
    procedure: Math.max(500, est?.itemized.procedure ?? 15000),
    room: Math.max(400, roomMid),
    medicines: Math.max(400, est?.itemized.medicines ?? 2000),
    followUp: Math.max(300, est?.itemized.followUp ?? 800),
    misc: Math.max(300, Math.round((est?.mlEstimate ?? 10000) * 0.05)),
  };

  const categoryHigh: Record<BillCategory, number> = {
    consultation: Math.round(categoryMid.consultation * bandFactor),
    diagnostics: Math.round(categoryMid.diagnostics * bandFactor),
    procedure: Math.round(categoryMid.procedure * bandFactor),
    room: Math.round(categoryMid.room * 1.25),
    medicines: Math.round(categoryMid.medicines * bandFactor),
    followUp: Math.round(categoryMid.followUp * bandFactor),
    misc: Math.round(categoryMid.misc * 1.2),
  };

  // Sum billed amounts by category
  const billedByCat: Record<BillCategory, number> = {
    consultation: 0,
    diagnostics: 0,
    procedure: 0,
    room: 0,
    medicines: 0,
    followUp: 0,
    misc: 0,
  };
  for (const item of items) {
    billedByCat[item.category] += Math.max(0, item.amount);
  }

  // Build category comparison table
  const categoriesOrder: BillCategory[] = [
    "consultation",
    "diagnostics",
    "room",
    "procedure",
    "medicines",
    "followUp",
    "misc",
  ];

  const categoryComparisons: CategoryComparison[] = categoriesOrder
    .filter((cat) => billedByCat[cat] > 0)
    .map((cat) => {
      const billed = billedByCat[cat];
      const expectedMid = categoryMid[cat];
      const expectedHigh = categoryHigh[cat];
      const ratio = expectedHigh > 0 ? billed / expectedHigh : 1;

      let status: LineFlagSeverity = "ok";
      if (ratio > 2.0) status = "red";
      else if (ratio > 1.5) status = "amber";

      return {
        category: cat,
        billed,
        expectedMid,
        expectedHigh,
        ratioToHigh: Math.round(ratio * 100) / 100,
        status,
      };
    });

  // Special checks: misc > 10% of total, medicines share excess
  const miscExcess =
    totalBilled > 0 && billedByCat.misc / totalBilled > 0.1;

  const expectedMedShare = est
    ? Math.max((est.treatment.breakdown.medicines + 12) / 100, 0.35)
    : 0.35;
  const medicinesExcess =
    totalBilled > 0 &&
    (billedByCat.medicines / totalBilled > expectedMedShare ||
      billedByCat.medicines > categoryHigh.medicines * 1.5);

  // Detect duplicates
  const seenKeys = new Map<string, number>();
  const duplicateIds = new Set<string>();
  for (const item of items) {
    const key = `${normalizeDesc(item.description)}|${item.amount}`;
    const count = seenKeys.get(key) ?? 0;
    if (count >= 1 && item.amount > 0) {
      duplicateIds.add(item.id);
    }
    seenKeys.set(key, count + 1);
  }

  // Per-line evaluation
  let redCount = 0;
  let amberCount = 0;
  let lumpSumCount = 0;

  const compMap = new Map(categoryComparisons.map((c) => [c.category, c]));

  const lineStatuses: LineStatus[] = items.map((item) => {
    const reasonsEn: string[] = [];
    const reasonsHi: string[] = [];
    let severity: LineFlagSeverity = "ok";

    const catComp = compMap.get(item.category);
    if (catComp && catComp.ratioToHigh > 2.0) {
      severity = "red";
      reasonsEn.push(
        `Category total (${formatInrPlain(catComp.billed)}) is ${catComp.ratioToHigh.toFixed(1)}× the expected upper range (${formatInrPlain(catComp.expectedHigh)}).`
      );
      reasonsHi.push(
        `इस श्रेणी की कुल राशि (${formatInrPlain(catComp.billed)}) अपेक्षित उच्च सीमा (${formatInrPlain(catComp.expectedHigh)}) से ${catComp.ratioToHigh.toFixed(1)} गुना है।`
      );
    } else if (catComp && catComp.ratioToHigh > 1.5) {
      severity = "amber";
      reasonsEn.push(
        `Category total (${formatInrPlain(catComp.billed)}) is ${catComp.ratioToHigh.toFixed(1)}× above the expected upper range (${formatInrPlain(catComp.expectedHigh)}).`
      );
      reasonsHi.push(
        `इस श्रेणी की कुल राशि (${formatInrPlain(catComp.billed)}) अपेक्षित उच्च सीमा (${formatInrPlain(catComp.expectedHigh)}) से ${catComp.ratioToHigh.toFixed(1)} गुना अधिक है।`
      );
    }

    if (duplicateIds.has(item.id)) {
      severity = "red";
      reasonsEn.push("Possible duplicate line item with identical description and amount.");
      reasonsHi.push("समान विवरण और राशि के साथ संभावित डुप्लीकेट लाइन।");
    }

    if (isVagueLumpSum(item)) {
      lumpSumCount += 1;
      if (severity === "ok") severity = "amber";
      reasonsEn.push("Unusually round lump sum without itemized sub-breakdown.");
      reasonsHi.push("बिना विस्तृत विभाजन के एकमुश्त गोल राशि।");
    }

    if (item.category === "misc" && miscExcess) {
      severity = "red";
      reasonsEn.push("Miscellaneous / other charges exceed 10% of the total bill.");
      reasonsHi.push("अन्य / विविध शुल्क कुल बिल के 10% से अधिक हैं।");
    }

    if (item.category === "medicines" && medicinesExcess) {
      if (severity === "ok") severity = "amber";
      reasonsEn.push("Medicines share is unusually high relative to typical procedure costs.");
      reasonsHi.push("दवाइयों का हिस्सा सामान्य उपचार लागत की तुलना में काफी अधिक है।");
    }

    if (severity === "red") redCount += 1;
    else if (severity === "amber") amberCount += 1;

    return {
      item,
      status: severity,
      reasonsEn,
      reasonsHi,
    };
  });

  // Fair price score (0-100)
  let penalty = 0;
  for (const cat of categoryComparisons) {
    if (cat.status === "red") penalty += 18;
    else if (cat.status === "amber") penalty += 9;
  }
  penalty += duplicateIds.size * 14;
  penalty += lumpSumCount * 8;
  if (miscExcess) penalty += 12;
  if (medicinesExcess) penalty += 8;

  const fairPriceScore = Math.max(5, Math.min(100, Math.round(100 - penalty)));

  // Estimated overcharge range
  let overLow = 0;
  let overHigh = 0;
  for (const cat of categoryComparisons) {
    if (cat.status !== "ok") {
      overLow += Math.max(0, cat.billed - cat.expectedHigh);
      overHigh += Math.max(0, cat.billed - cat.expectedMid);
    }
  }
  if (miscExcess) {
    const allowedMisc = Math.round(totalBilled * 0.05);
    overLow = Math.max(overLow, Math.max(0, billedByCat.misc - allowedMisc));
  }
  overLow = Math.round(overLow);
  overHigh = Math.max(overLow, Math.round(overHigh));

  // Generate 5 tailored Questions to Ask the Hospital
  const questions: BillQuestion[] = [];

  if (duplicateIds.size > 0) {
    questions.push({
      en: "Why are identical diagnostic panels or line items billed more than once on this bill?",
      hi: "इस बिल में समान जांच या शुल्क एक से अधिक बार क्यों जोड़े गए हैं?",
    });
  }
  if (miscExcess) {
    questions.push({
      en: `Miscellaneous/admin charges are ${formatInrPlain(billedByCat.misc)} (>10% of the bill). Can you share an exact item-by-item breakup?`,
      hi: `विविध/प्रशासनिक शुल्क ${formatInrPlain(billedByCat.misc)} (बिल का 10% से अधिक) हैं। क्या आप इसका मद-वार विवरण दे सकते हैं?`,
    });
  }
  if (lumpSumCount > 0) {
    questions.push({
      en: "Can you split the round lump-sum package charges into surgeon fee, OT time, anesthesia, and consumables?",
      hi: "क्या आप एकमुश्त पैकेज राशि को सर्जन फीस, ओटी, एनेस्थीसिया और सामग्री में अलग-अलग दिखा सकते हैं?",
    });
  }
  if (medicinesExcess) {
    questions.push({
      en: "Please share the pharmacy batch-wise bill and confirm whether generic (Jan Aushadhi) alternatives can be used.",
      hi: "कृपया दवाइयों का बैच-वार बिल दें और बताएं कि क्या जन औषधि जेनेरिक विकल्प उपयोग किए जा सकते हैं।",
    });
  }
  const roomComp = compMap.get("room");
  if (roomComp && roomComp.status !== "ok") {
    questions.push({
      en: `Room/nursing charges (${formatInrPlain(roomComp.billed)}) look higher than typical ${roomType} rates. Are extra nursing or equipment fees bundled in?`,
      hi: `रूम/नर्सिंग शुल्क (${formatInrPlain(roomComp.billed)}) सामान्य ${roomType} दर से अधिक दिख रहे हैं। क्या इसमें अतिरिक्त उपकरण शुल्क जुड़ा है?`,
    });
  }

  const defaultQuestions: BillQuestion[] = [
    {
      en: "Is this estimate eligible for PM-JAY (Ayushman Bharat) or state scheme package caps at your hospital?",
      hi: "क्या यह उपचार आपके अस्पताल में आयुष्मान भारत (PM-JAY) या राज्य योजना पैकेज दरों के अंतर्गत आता है?",
    },
    {
      en: "Which items in this estimate are fixed package costs versus variable charges that could change during stay?",
      hi: "इस अनुमान में कौन से शुल्क निश्चित पैकेज हैं और कौन से भर्ती के दौरान बदल सकते हैं?",
    },
    {
      en: "Are post-discharge follow-up visits and suture/dressing checks included in the surgical package?",
      hi: "क्या डिस्चार्ज के बाद की फॉलो-अप जांच और ड्रेसिंग इस पैकेज में शामिल हैं?",
    },
    {
      en: "Can we buy prescribed non-emergency medicines from an outside or Jan Aushadhi pharmacy?",
      hi: "क्या हम गैर-आपातकालीन दवाइयां बाहर या जन औषधि केंद्र से खरीद सकते हैं?",
    },
    {
      en: "Could you provide a signed, GST/itemized final bill format before discharge?",
      hi: "क्या आप डिस्चार्ज से पहले हस्ताक्षरित और विस्तृत मद-वार बिल उपलब्ध करा सकते हैं?",
    },
  ];

  for (const q of defaultQuestions) {
    if (questions.length >= 5) break;
    questions.push(q);
  }

  const expectedBenchmarkMid = est?.mlEstimate ?? totalBilled;
  const expectedBenchmarkHigh = est?.range.high ?? totalBilled;

  const summaryEn =
    overHigh > 0
      ? `Total billed is ${formatInrPlain(totalBilled)} against an indicative upper benchmark of ${formatInrPlain(expectedBenchmarkHigh)}. Fair Price Score is ${fairPriceScore}/100 with ${redCount} high-risk and ${amberCount} elevated line items, suggesting an indicative overcharge range of ${formatInrPlain(overLow)}–${formatInrPlain(overHigh)}.`
      : `Total billed is ${formatInrPlain(totalBilled)}, which aligns well with our indicative benchmark (${formatInrPlain(expectedBenchmarkMid)}–${formatInrPlain(expectedBenchmarkHigh)}). Fair Price Score is ${fairPriceScore}/100 with no major overcharge anomalies detected.`;

  const summaryHi =
    overHigh > 0
      ? `कुल बिल ${formatInrPlain(totalBilled)} है, जबकि सांकेतिक उच्च सीमा ${formatInrPlain(expectedBenchmarkHigh)} है। फेयर प्राइस स्कोर ${fairPriceScore}/100 है (${redCount} गंभीर और ${amberCount} मध्यम फ्लैग), और संभावित अतिरिक्त शुल्क ${formatInrPlain(overLow)}–${formatInrPlain(overHigh)} हो सकता है।`
      : `कुल बिल ${formatInrPlain(totalBilled)} है, जो हमारे सांकेतिक मानक (${formatInrPlain(expectedBenchmarkMid)}–${formatInrPlain(expectedBenchmarkHigh)}) के अनुरूप है। फेयर प्राइस स्कोर ${fairPriceScore}/100 है और कोई बड़ा ओवरचार्ज फ्लैग नहीं मिला।`;

  return {
    fairPriceScore,
    totalBilled,
    expectedBenchmarkMid,
    expectedBenchmarkHigh,
    estimatedOvercharge: {
      low: overLow,
      high: overHigh,
    },
    lineStatuses,
    categoryComparisons,
    questionsToAsk: questions.slice(0, 5),
    summaryEn,
    summaryHi,
    flagCounts: {
      red: redCount,
      amber: amberCount,
      duplicates: duplicateIds.size,
      lumpSums: lumpSumCount,
      miscExcess,
      medicinesExcess,
    },
  };
}
