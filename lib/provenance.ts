/**
 * Single source of truth for "where do these numbers come from?" wording and counts.
 *
 * Fed by the data layer (useDataTrust().trustCounts — live Postgres counts from /api/data/snapshot,
 * or the JSON fallback). Pure module: usable from client components, API routes and the
 * `npm run docs:sources` script.
 *
 * Honesty rules (enforced by lib/__tests__/provenance.test.ts):
 *  - "Official" HBP wording only when hbpOfficial > 0 (rows in hbp_rates with provenance='official').
 *    NOTE: treatments.provenance === "official" only means "PM-JAY covered" (db/seed-stage-c.ts),
 *    it is NOT an imported government rate, so it is never counted here.
 *  - Hospital-specific prices are always Modeled; doctors are always Demo profiles;
 *    scheme flags are illustrative unless verified; cost records are synthetic.
 *  - The phrase "government price references" is never used.
 */
import { MODEL_FACTS } from "./modelFacts";

export type Lang = "en" | "hi";
export type TrustLevel =
  | "Official"
  | "Map data"
  | "Derived"
  | "Modeled"
  | "Demo"
  | "Hospital-verified"
  | "Synthetic";

export interface ProvenanceCountsInput {
  mode: "live" | "offline";
  totalFacilities: number;
  osmFacilities?: number;
  derivedFacilities?: number;
  totalTreatments: number;
  hbpOfficial: number;
  hbpModeled: number;
  totalDoctors?: number;
  totalPrices?: number;
  totalCostRecords?: number;
  verifiedPmjay?: number;
  nullPmjay?: number;
  hospitalVerifiedFacilities?: number;
  showDemoRatings?: boolean;
}

export interface ProvenanceSummary {
  mode: "live" | "offline";
  facilities: { total: number; osm: number; derived: number; synthetic: number };
  hbp: { official: number; total: number; hasOfficial: boolean };
  procedures: number;
  hospitalPrices: number;
  doctors: number;
  costRecords: number;
  mlTrainingRows: number;
  scheme: { verified: number; unknown: number };
  hospitalVerified: number;
  showDemoRatings: boolean;
}

const n = (v: number) => v.toLocaleString("en-IN");

export function summarizeProvenance(c: ProvenanceCountsInput): ProvenanceSummary {
  const osm = c.osmFacilities ?? 0;
  const derived = c.derivedFacilities ?? 0;
  const live = c.mode === "live";
  const hbpTotal = c.hbpOfficial + c.hbpModeled > 0 ? c.hbpOfficial + c.hbpModeled : c.totalTreatments;
  return {
    mode: c.mode,
    facilities: {
      total: c.totalFacilities,
      osm: live ? osm : 0,
      derived: live ? derived : 0,
      // Offline JSON fallback hospitals (data/hospitals.json) are synthetic demo records.
      synthetic: live
        ? Math.max(0, c.totalFacilities - osm - derived - (c.hospitalVerifiedFacilities ?? 0))
        : c.totalFacilities,
    },
    hbp: { official: c.hbpOfficial, total: hbpTotal, hasOfficial: c.hbpOfficial > 0 },
    procedures: c.totalTreatments,
    hospitalPrices: c.totalPrices ?? 0,
    doctors: c.totalDoctors ?? 0,
    costRecords: c.totalCostRecords ?? 0,
    mlTrainingRows: MODEL_FACTS.totalRows,
    scheme: { verified: c.verifiedPmjay ?? 0, unknown: c.nullPmjay ?? 0 },
    hospitalVerified: c.hospitalVerifiedFacilities ?? 0,
    showDemoRatings: c.showDemoRatings !== false,
  };
}

/** HBP reference-rate sentence. Never says "official" unless official rows exist. */
export function hbpSentence(p: ProvenanceSummary, lang: Lang = "en"): string {
  if (p.hbp.hasOfficial) {
    return lang === "hi"
      ? `${n(p.hbp.total)} में से ${n(p.hbp.official)} प्रक्रियाओं के लिए आधिकारिक सरकारी (PM-JAY HBP) संदर्भ दरें`
      : `Official government (PM-JAY HBP) reference rates for ${n(p.hbp.official)} of ${n(p.hbp.total)} procedures`;
  }
  return lang === "hi"
    ? "संदर्भ कीमतें सांकेतिक हैं (आधिकारिक आयात लंबित)"
    : "Reference prices are illustrative (official import pending)";
}

/** Facilities sentence, true for whatever data is loaded. */
export function facilitySentence(p: ProvenanceSummary, lang: Lang = "en"): string {
  const f = p.facilities;
  if (f.osm > 0) {
    return lang === "hi"
      ? `${n(f.osm)} अस्पताल/क्लिनिक स्थान OpenStreetMap से${f.derived ? `, ${n(f.derived)} व्युत्पन्न` : ""}`
      : `${n(f.osm)} hospital & clinic locations from OpenStreetMap${f.derived ? `, ${n(f.derived)} derived` : ""}`;
  }
  return lang === "hi"
    ? `${n(f.synthetic)} डेमो अस्पताल (ऑफ़लाइन सिंथेटिक डेटा)`
    : `${n(f.synthetic)} demo hospitals (offline synthetic data)`;
}

/** The one footer / "about the data" paragraph, used everywhere. */
export function footerStatement(p: ProvenanceSummary, lang: Lang = "en"): string {
  const loc =
    p.facilities.osm > 0
      ? lang === "hi"
        ? "अस्पतालों के स्थान OpenStreetMap से हैं।"
        : "Hospital locations come from OpenStreetMap."
      : lang === "hi"
        ? "अभी ऑफ़लाइन डेमो अस्पताल दिख रहे हैं; लाइव मोड में स्थान OpenStreetMap से आते हैं।"
        : "Offline demo hospitals are shown right now; in live mode hospital locations come from OpenStreetMap.";
  const rest =
    lang === "hi"
      ? "अस्पताल की कीमतें, डॉक्टर, रेटिंग और योजना कवरेज फ्लैग मॉडल किए गए या डेमो मान हैं, असली कोटेशन या असली लोग नहीं।"
      : "Hospital prices, doctors, ratings and scheme coverage flags are modeled or demo values, not real quotes or real people.";
  const hbp = p.hbp.hasOfficial
    ? lang === "hi"
      ? "जहाँ 'Official' लिखा है वहाँ सरकारी HBP संदर्भ दरें उपयोग की गई हैं।"
      : "Government HBP reference rates are used where marked 'Official'."
    : lang === "hi"
      ? "संदर्भ कीमतें अभी सांकेतिक हैं (आधिकारिक HBP आयात लंबित)।"
      : "Reference prices are illustrative for now (official HBP import pending).";
  return `${loc} ${rest} ${hbp}`;
}

/** Cost-page formula note for one treatment estimate. */
export function costSourceNote(p: ProvenanceSummary, lang: Lang = "en"): string {
  if (p.hbp.hasOfficial) {
    return lang === "hi"
      ? "आधिकारिक HBP संदर्भ दर (जहाँ उपलब्ध) × मॉडल किए गए अस्पताल/शहर/कमरा गुणक = मॉडल अनुमान। यह कोटेशन नहीं है।"
      : "Official HBP reference rate (where available) × modeled hospital, city and room multipliers = modeled estimate. Not a quote.";
  }
  return lang === "hi"
    ? "सांकेतिक संदर्भ कीमत (आधिकारिक HBP आयात लंबित) × मॉडल किए गए अस्पताल/शहर/कमरा गुणक = मॉडल अनुमान। यह कोटेशन नहीं है।"
    : "Illustrative reference price (official HBP import pending) × modeled hospital, city and room multipliers = modeled estimate. Not a quote.";
}

export interface InfoFact {
  id: string;
  en: string;
  hi: string;
}

/** Facts for the header info strip and home hero — same sentences as everywhere else. */
export function infoStripFacts(p: ProvenanceSummary): InfoFact[] {
  return [
    { id: "mapped", en: facilitySentence(p, "en"), hi: facilitySentence(p, "hi") },
    { id: "refs", en: hbpSentence(p, "en"), hi: hbpSentence(p, "hi") },
    {
      id: "modeled",
      en: "Hospital prices are modeled estimates, not quotes",
      hi: "अस्पताल कीमतें मॉडल अनुमान हैं, कोटेशन नहीं",
    },
  ];
}

export interface SourceRow {
  element: string;
  source: string;
  trust: TrustLevel;
  count: number | null;
  usage: string;
  limits: string;
}

/** The "Where do these numbers come from?" table (EN; used on /trust and in docs/DATA_SOURCES.md). */
export function sourceTable(p: ProvenanceSummary): SourceRow[] {
  const rows: SourceRow[] = [];
  if (p.facilities.osm > 0) {
    rows.push({
      element: "Hospital & clinic locations",
      source: "OpenStreetMap (ODbL)",
      trust: "Map data",
      count: p.facilities.osm,
      usage: "Map, Find care, distance, City Insights",
      limits: "Community-mapped; may be missing, outdated or approximately located",
    });
  }
  if (p.facilities.derived > 0) {
    rows.push({
      element: "Derived facility records",
      source: "Inferred from OSM tags and district data",
      trust: "Derived",
      count: p.facilities.derived,
      usage: "Coverage gaps in Insights",
      limits: "Inferred, not surveyed",
    });
  }
  if (p.facilities.synthetic > 0) {
    rows.push({
      element: p.mode === "live" ? "Other facility records" : "Demo hospitals (offline)",
      source: "data/hospitals.json seed",
      trust: "Demo",
      count: p.facilities.synthetic,
      usage: "Offline fallback for Find care, Compare and Cost",
      limits: "Fictional details on real-sounding names; not real services or capacity",
    });
  }
  rows.push({
    element: "Procedure reference rates",
    source: p.hbp.hasOfficial ? "NHA PM-JAY Health Benefit Package (HBP) rate list" : "Illustrative values (official HBP import pending)",
    trust: p.hbp.hasOfficial ? "Official" : "Modeled",
    count: p.hbp.hasOfficial ? p.hbp.official : p.hbp.total,
    usage: "Base price for the cost estimate",
    limits: p.hbp.hasOfficial
      ? `${n(p.hbp.total - p.hbp.official)} of ${n(p.hbp.total)} procedures still use modeled references`
      : "No official government rate is loaded yet",
  });
  if (p.hbp.hasOfficial && p.hbp.total - p.hbp.official > 0) {
    rows.push({
      element: "Procedures with modeled reference prices",
      source: "Modeled from catalog assumptions",
      trust: "Modeled",
      count: p.hbp.total - p.hbp.official,
      usage: "Base price where no official rate exists",
      limits: "Illustrative",
    });
  }
  rows.push({
    element: "Hospital-specific prices",
    source: "Reference rate × modeled hospital/city/room multipliers",
    trust: "Modeled",
    count: p.hospitalPrices || null,
    usage: "Cost, Compare, Asli Kharcha, Appointments",
    limits: "Not a quote; real bills vary",
  });
  if (p.hospitalVerified > 0) {
    rows.push({
      element: "Hospital-reported prices / availability",
      source: "Hospital portal submissions",
      trust: "Hospital-verified",
      count: p.hospitalVerified,
      usage: "Shown with a 'Hospital-verified' badge",
      limits: "Self-reported by the hospital",
    });
  }
  rows.push({
    element: "Doctors",
    source: "Generated demo roster",
    trust: "Demo",
    count: p.doctors || null,
    usage: "Doctor lists in Find care and Compare",
    limits: "Not real people",
  });
  rows.push({
    element: "Ratings",
    source: p.showDemoRatings
      ? "Quality Index from verified signals + badged demo ratings"
      : "Quality Index from verified signals",
    trust: p.showDemoRatings ? "Demo" : "Derived",
    count: null,
    usage: "Ranking in Compare",
    limits: "Demo ratings are badged and not real patient reviews",
  });
  rows.push({
    element: "Scheme flags (PM-JAY / CGHS)",
    source: p.scheme.verified > 0 ? "Verified registry rows + illustrative flags" : "Illustrative flags",
    trust: p.scheme.verified > 0 ? "Official" : "Modeled",
    count: p.scheme.verified > 0 ? p.scheme.verified : null,
    usage: "Asli Kharcha coverage estimate",
    limits: `Illustrative unless verified${p.scheme.unknown ? `; ${n(p.scheme.unknown)} unknown` : ""}; check the Ayushman app`,
  });
  if (p.costRecords > 0) {
    rows.push({
      element: "Cost records (database)",
      source: "Simulated billing episodes (db/seed-stage-c.ts)",
      trust: "Synthetic",
      count: p.costRecords,
      usage: "City Insights price index and trends",
      limits: "Synthetic; not real hospital bills",
    });
  }
  rows.push({
    element: "Cost model training data",
    source: "Simulated billing episodes (ml/generate_data.py)",
    trust: "Synthetic",
    count: p.mlTrainingRows,
    usage: "Trains and tests the cost model",
    limits: "Synthetic; not real hospital bills",
  });
  return rows;
}

/** One-paragraph pitch talk track, generated from the same numbers. */
export function talkTrack(p: ProvenanceSummary): string {
  return (
    `${facilitySentence(p, "en")}. ${hbpSentence(p, "en")}. ` +
    `On top of that reference, hospital-specific prices are modeled with city, hospital-type and room multipliers — they are estimates, not quotes. ` +
    `Doctors and ratings are demo data and are badged as such; scheme flags are illustrative unless verified. ` +
    `The cost model is trained on ${n(p.mlTrainingRows)} synthetic billing episodes, and the Trust page shows plainly how its error compares with a simple pricing formula.`
  );
}
