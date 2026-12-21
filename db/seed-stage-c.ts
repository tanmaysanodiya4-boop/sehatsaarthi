import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { Pool, type PoolClient } from "pg";
import conditionsRaw from "../data/conditions.json";
import { build100Treatments } from "./data/treatments-100";
import {
  DEFAULT_QUALITY_WEIGHTS,
  computeQualityScore,
} from "../lib/qualityIndex";
import {
  DEFAULT_FACILITY_MULTIPLIERS,
  DEFAULT_ROOM_MULTIPLIERS,
  computeProcedurePrice,
  createSeededRng,
  hashStringToSeed,
} from "../lib/procedurePrice";
import type { FacilityType } from "./ingest-osm";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

type ServiceEnum =
  | "emergency_24x7"
  | "icu"
  | "nicu"
  | "ot"
  | "cath_lab"
  | "dialysis"
  | "mri"
  | "ct"
  | "xray"
  | "lab"
  | "blood_bank"
  | "ambulance"
  | "pharmacy"
  | "trauma"
  | "maternity"
  | "dental"
  | "eye_ot";

const ALL_SERVICES: ServiceEnum[] = [
  "emergency_24x7",
  "icu",
  "nicu",
  "ot",
  "cath_lab",
  "dialysis",
  "mri",
  "ct",
  "xray",
  "lab",
  "blood_bank",
  "ambulance",
  "pharmacy",
  "trauma",
  "maternity",
  "dental",
  "eye_ot",
];

// Deterministic fictional surnames + initials — NEVER real person names
const SURNAMES = [
  "Sharma", "Verma", "Tiwari", "Patel", "Dubey", "Shrivastava", "Mishra", "Jain",
  "Chouhan", "Solanki", "Patidar", "Agrawal", "Pandey", "Kulkarni", "Joshi", "Rathore",
  "Thakur", "Yadav", "Saxena", "Bhatnagar", "Sahu", "Malviya", "Gour", "Tripathi",
  "Chaturvedi", "Deshmukh", "Rajput", "Kaur", "Qureshi", "Khan", "Singhal", "Nema",
];
const INITIALS = ["A", "R", "S", "P", "V", "N", "M", "K", "D", "G", "H", "T"];
const GENDERS = ["Female", "Male"] as const;

const SPECIALTY_QUALIFICATIONS: Record<string, string[]> = {
  "General Medicine": ["MBBS, MD (General Medicine)", "MBBS, DNB (Medicine)", "MBBS"],
  "General Surgery": ["MBBS, MS (General Surgery)", "MBBS, DNB (Surgery)"],
  Orthopedics: ["MBBS, MS (Orthopedics)", "MBBS, D.Ortho"],
  Physiotherapy: ["BPT, MPT (Orthopedics & Rehab)", "BPT (Physiotherapy)"],
  "Gynecology & Obstetrics": ["MBBS, MS (OBG)", "MBBS, DGO"],
  Pediatrics: ["MBBS, MD (Pediatrics)", "MBBS, DCH"],
  "Neonatology (NICU)": ["MBBS, MD (Pediatrics), DM (Neonatology)", "MBBS, MD, Fellowship (NICU)"],
  Cardiology: ["MBBS, MD, DM (Cardiology)", "MBBS, DNB (Cardiology)"],
  Ophthalmology: ["MBBS, MS (Ophthalmology)", "MBBS, DOMS"],
  ENT: ["MBBS, MS (ENT)", "MBBS, DLO"],
  Urology: ["MBBS, MS, MCh (Urology)"],
  Nephrology: ["MBBS, MD, DM (Nephrology)"],
  Neurology: ["MBBS, MD, DM (Neurology)", "MBBS, MS, MCh (Neurosurgery)"],
  Pulmonology: ["MBBS, MD (Pulmonary Medicine)"],
  Gastroenterology: ["MBBS, MD, DM (Gastroenterology)", "MBBS, DNB (Gastroenterology)"],
  Endocrinology: ["MBBS, MD, DM (Endocrinology)"],
  Oncology: ["MBBS, MD, DM (Medical Oncology)", "MBBS, MD (Radiation Oncology)"],
  Dermatology: ["MBBS, MD (Dermatology, Venereology & Leprosy)", "MBBS, DDVL"],
  Psychiatry: ["MBBS, MD (Psychiatry)", "MBBS, DPM (Psychiatry)"],
  "Clinical Psychology/Counselling": ["M.Phil (Clinical Psychology), RCI Reg.", "MA (Counselling Psychology)"],
  "Plastic & Burns": ["MBBS, MS, MCh (Plastic & Reconstructive Surgery)"],
  "Emergency/Trauma": ["MBBS, MD (Emergency Medicine)", "MBBS, MEM (Trauma Care)"],
  Dental: ["BDS, MDS", "BDS"],
  "Radiology & Diagnostics": ["MBBS, MD (Radiodiagnosis)", "MBBS, DMRD"],
  Pathology: ["MBBS, MD (Pathology)", "MBBS, DCP (Clinical Pathology)"],
};

interface FacilityRow {
  id: string;
  name_display: string;
  district_id: string;
  city_id: string | null;
  city_name: string | null;
  tier_label: "X" | "Y" | "Z" | null;
  facility_type: FacilityType;
  care_level: number;
  lat: number;
  lng: number;
}

function getRegionalLanguage(districtId: string): string {
  if (/indore|ujjain|dewas|dhar|ratlam|mandsaur|neemuch|shajapur|agar/.test(districtId)) {
    return "Malwi";
  }
  if (/khandwa|khargone|burhanpur|barwani|harda/.test(districtId)) {
    return "Nimadi";
  }
  if (/sagar|damoh|chhatarpur|tikamgarh|niwari|panna|ashoknagar|guna/.test(districtId)) {
    return "Bundeli";
  }
  if (/rewa|satna|sidhi|singrauli|shahdol|umaria|anuppur|maihar|mauganj/.test(districtId)) {
    return "Bagheli";
  }
  return "Hindi (Regional)";
}

/**
 * Capability probability model per (facility_type, care_level, service).
 */
function capabilitySpec(
  ft: FacilityType,
  careLevel: number,
  svc: ServiceEnum
): { prob: number; defaultAvail: boolean | null; rationale: string } {
  if (ft === "diagnostic_center") {
    if (svc === "lab") return { prob: 0.95, defaultAvail: true, rationale: "Diagnostic centres almost always run pathology labs." };
    if (svc === "xray") return { prob: 0.75, defaultAvail: true, rationale: "Common outpatient digital X-ray capability." };
    if (svc === "ct") return { prob: 0.25, defaultAvail: null, rationale: "Larger imaging hubs offer CT; smaller labs remain unverified." };
    if (svc === "mri") return { prob: 0.14, defaultAvail: null, rationale: "Select regional MRI centres only." };
    return { prob: 0, defaultAvail: null, rationale: "Standalone diagnostic centres do not offer inpatient/ER services." };
  }

  if (ft === "clinic" || ft === "phc") {
    if (svc === "pharmacy") return { prob: 0.65, defaultAvail: true, rationale: "On-site dispensary / essential pharmacy stock." };
    if (svc === "lab") return { prob: ft === "phc" ? 0.65 : 0.35, defaultAvail: null, rationale: "Basic point-of-care / sample collection lab." };
    if (svc === "maternity" && ft === "phc") return { prob: 0.55, defaultAvail: null, rationale: "Basic delivery room at upgraded PHCs." };
    if (svc === "dental" && ft === "clinic") return { prob: 0.18, defaultAvail: null, rationale: "Dental outpatient clinics (~18% of clinics)." };
    return { prob: 0, defaultAvail: null, rationale: "Primary level-1 clinic/PHC without inpatient critical care." };
  }

  if (ft === "chc" || ft === "nursing_home") {
    const map: Partial<Record<ServiceEnum, number>> = {
      emergency_24x7: 0.65,
      ot: 0.55,
      maternity: 0.8,
      lab: 0.82,
      xray: 0.6,
      pharmacy: 0.85,
      ambulance: ft === "chc" ? 0.72 : 0.35,
      icu: ft === "nursing_home" ? 0.22 : 0.08,
      blood_bank: 0.08,
      eye_ot: 0.12,
      dental: 0.2,
    };
    const p = map[svc] ?? 0;
    return {
      prob: p,
      defaultAvail: p >= 0.7 ? true : null,
      rationale: "Level-2 secondary CHC/nursing home capability assumption.",
    };
  }

  if (ft === "district_hospital") {
    const map: Partial<Record<ServiceEnum, number>> = {
      emergency_24x7: 0.96,
      icu: 0.72,
      nicu: 0.65,
      ot: 0.92,
      blood_bank: 0.82,
      ambulance: 0.94,
      pharmacy: 0.96,
      lab: 0.95,
      xray: 0.92,
      ct: 0.55,
      dialysis: 0.52,
      maternity: 0.94,
      trauma: 0.62,
      dental: 0.7,
      eye_ot: 0.55,
      mri: 0.12,
      cath_lab: 0.06,
    };
    const p = map[svc] ?? 0;
    return {
      prob: p,
      defaultAvail: p >= 0.8 ? true : null,
      rationale: "District Hospital standard MP IPHS/SNCU/Blood Bank profile.",
    };
  }

  if (ft === "medical_college") {
    const map: Partial<Record<ServiceEnum, number>> = {
      emergency_24x7: 0.98,
      icu: 0.95,
      nicu: 0.9,
      ot: 0.98,
      cath_lab: 0.68,
      dialysis: 0.88,
      mri: 0.78,
      ct: 0.92,
      xray: 0.98,
      lab: 0.98,
      blood_bank: 0.95,
      ambulance: 0.95,
      pharmacy: 0.98,
      trauma: 0.88,
      maternity: 0.92,
      dental: 0.78,
      eye_ot: 0.85,
    };
    const p = map[svc] ?? 0.5;
    return {
      prob: p,
      defaultAvail: p >= 0.8 ? true : null,
      rationale: "Tertiary Care Level-4 Medical College / AIIMS capabilities.",
    };
  }

  // private_multispecialty / trust_hospital (level 3-4)
  const isTrust = ft === "trust_hospital";
  const highCap = careLevel >= 4;
  const map: Partial<Record<ServiceEnum, number>> = {
    emergency_24x7: highCap ? 0.92 : 0.74,
    icu: highCap ? 0.9 : 0.58,
    nicu: highCap ? 0.72 : 0.35,
    ot: 0.88,
    cath_lab: highCap ? 0.55 : 0.15,
    dialysis: highCap ? 0.68 : 0.32,
    mri: highCap ? 0.55 : 0.14,
    ct: highCap ? 0.82 : 0.4,
    xray: 0.9,
    lab: 0.94,
    blood_bank: highCap ? 0.72 : isTrust ? 0.45 : 0.25,
    ambulance: 0.8,
    pharmacy: 0.94,
    trauma: highCap ? 0.75 : 0.4,
    maternity: 0.78,
    dental: 0.42,
    eye_ot: isTrust ? 0.52 : 0.35,
  };
  const p = map[svc] ?? 0.1;
  return {
    prob: p,
    defaultAvail: p >= 0.8 ? true : null,
    rationale: `${ft} care_level=${careLevel} capability model.`,
  };
}

function chooseSpecialtiesForFacility(
  f: FacilityRow,
  rng: () => number,
  servicesSet: Set<ServiceEnum>
): string[] {
  const lower = f.name_display.toLowerCase();
  if (f.facility_type === "diagnostic_center") {
    return ["Radiology & Diagnostics", "Pathology"];
  }
  if (f.facility_type === "phc") {
    const specs = ["General Medicine"];
    if (servicesSet.has("maternity")) specs.push("Gynecology & Obstetrics");
    if (servicesSet.has("lab") && rng() < 0.35) specs.push("Pathology");
    return specs;
  }
  if (f.facility_type === "clinic") {
    if (lower.includes("dental") || servicesSet.has("dental")) return ["Dental"];
    if (lower.includes("eye") || lower.includes("netra")) return ["Ophthalmology"];
    if (lower.includes("child") || lower.includes("pediat")) return ["Pediatrics"];
    if (lower.includes("ortho")) return rng() < 0.5 ? ["Orthopedics", "Physiotherapy"] : ["Orthopedics"];
    if (lower.includes("skin") || lower.includes("derma")) return ["Dermatology"];
    if (lower.includes("physio") || lower.includes("rehab")) return ["Physiotherapy"];
    if (lower.includes("mind") || lower.includes("psych") || lower.includes("counsel")) {
      return f.tier_label === "Y" ? ["Psychiatry", "Clinical Psychology/Counselling"] : ["Clinical Psychology/Counselling"];
    }
    if (lower.includes("women") || lower.includes("maternity")) return ["Gynecology & Obstetrics"];
    const base = rng() < 0.72 ? ["General Medicine"] : ["General Medicine", "Pediatrics"];
    if (f.tier_label === "Y" && rng() < 0.14) base.push("Dermatology");
    if (f.tier_label === "Y" && rng() < 0.08) base.push("Physiotherapy");
    return base;
  }
  if (f.facility_type === "chc" || f.facility_type === "nursing_home") {
    const specs = new Set<string>(["General Medicine", "Gynecology & Obstetrics"]);
    if (rng() < 0.65) specs.add("Pediatrics");
    if (servicesSet.has("ot") && rng() < 0.55) specs.add("General Surgery");
    if (servicesSet.has("eye_ot")) specs.add("Ophthalmology");
    if (servicesSet.has("emergency_24x7")) specs.add("Emergency/Trauma");
    if (servicesSet.has("lab") && rng() < 0.45) specs.add("Pathology");
    if (f.facility_type === "nursing_home" && rng() < 0.25) specs.add("Physiotherapy");
    if (f.facility_type === "nursing_home" && rng() < 0.18) specs.add("Dermatology");
    // Reflect real Tier 3 mental health gap: rare in CHCs (~6%)
    if (f.facility_type === "chc" && rng() < 0.06) specs.add("Clinical Psychology/Counselling");
    return [...specs];
  }
  if (f.facility_type === "district_hospital") {
    // Reflect real Tier 2/3 staffing gaps: strong core specialties, DMHP mental health & limited super-specialists
    const specs = new Set<string>([
      "General Medicine",
      "General Surgery",
      "Gynecology & Obstetrics",
      "Pediatrics",
      "Orthopedics",
    ]);
    if (servicesSet.has("emergency_24x7") || servicesSet.has("trauma")) specs.add("Emergency/Trauma");
    if (servicesSet.has("nicu") || rng() < 0.55) specs.add("Neonatology (NICU)");
    if (servicesSet.has("eye_ot") || rng() < 0.65) specs.add("Ophthalmology");
    if (servicesSet.has("dental") || rng() < 0.5) specs.add("Dental");
    if (rng() < 0.55) specs.add("ENT");
    if (rng() < 0.58) specs.add("Dermatology");
    if (rng() < 0.65) specs.add("Physiotherapy");
    // District Mental Health Programme (DMHP): psychiatry/counselling at ~62% of district hospitals (fewer in smaller Tier 3)
    const dmhpProb = f.tier_label === "Y" ? 0.8 : 0.52;
    if (rng() < dmhpProb) specs.add("Psychiatry");
    if (rng() < dmhpProb) specs.add("Clinical Psychology/Counselling");
    if (servicesSet.has("dialysis")) specs.add("Nephrology");
    if (rng() < 0.28) specs.add("Pulmonology");
    if (rng() < 0.22) specs.add("Gastroenterology");
    if (rng() < 0.16) specs.add("Endocrinology");
    if (rng() < 0.18) specs.add("Oncology");
    if (rng() < 0.22) specs.add("Plastic & Burns");
    if (servicesSet.has("lab")) {
      specs.add("Radiology & Diagnostics");
      specs.add("Pathology");
    }
    return [...specs];
  }
  if (f.facility_type === "medical_college") {
    const specs = new Set<string>([
      "General Medicine",
      "General Surgery",
      "Gynecology & Obstetrics",
      "Pediatrics",
      "Neonatology (NICU)",
      "Orthopedics",
      "Physiotherapy",
      "Ophthalmology",
      "ENT",
      "Dermatology",
      "Pulmonology",
      "Psychiatry",
      "Clinical Psychology/Counselling",
      "Radiology & Diagnostics",
      "Pathology",
      "Dental",
      "Emergency/Trauma",
    ]);
    if (servicesSet.has("cath_lab") || rng() < 0.82) specs.add("Cardiology");
    if (servicesSet.has("dialysis") || rng() < 0.78) specs.add("Nephrology");
    if (rng() < 0.78) specs.add("Urology");
    if (rng() < 0.76) specs.add("Neurology");
    if (rng() < 0.82) specs.add("Gastroenterology");
    if (rng() < 0.76) specs.add("Endocrinology");
    if (rng() < 0.78) specs.add("Oncology");
    if (rng() < 0.75) specs.add("Plastic & Burns");
    return [...specs];
  }

  // private_multispecialty / trust_hospital
  const specs = new Set<string>(["General Medicine", "General Surgery"]);
  const isTier2 = f.tier_label === "Y" || f.tier_label === "X";
  if (servicesSet.has("emergency_24x7") || f.care_level >= 3) specs.add("Emergency/Trauma");
  if (servicesSet.has("maternity") || rng() < 0.75) specs.add("Gynecology & Obstetrics");
  if (rng() < 0.72) specs.add("Orthopedics");
  if (rng() < 0.45) specs.add("Physiotherapy");
  if (rng() < 0.62) specs.add("Pediatrics");
  if (servicesSet.has("nicu") || (f.care_level >= 4 && rng() < 0.55)) specs.add("Neonatology (NICU)");
  if (servicesSet.has("eye_ot") || lower.includes("eye") || lower.includes("netra")) specs.add("Ophthalmology");
  if (servicesSet.has("cath_lab") || lower.includes("heart") || lower.includes("card")) specs.add("Cardiology");
  if (servicesSet.has("dialysis")) specs.add("Nephrology");
  if (rng() < 0.45) specs.add("ENT");
  if (rng() < 0.42) specs.add("Dermatology");
  if (rng() < 0.38) specs.add("Urology");
  if (f.care_level >= 4 && rng() < 0.52) specs.add("Neurology");
  if (rng() < 0.35) specs.add("Pulmonology");
  if (rng() < (isTier2 ? 0.48 : 0.18)) specs.add("Gastroenterology");
  if (rng() < (isTier2 ? 0.4 : 0.12)) specs.add("Endocrinology");
  if (f.care_level >= 4 && rng() < (isTier2 ? 0.42 : 0.1)) specs.add("Oncology");
  if (f.care_level >= 4 && rng() < 0.3) specs.add("Plastic & Burns");
  // Psychiatry much rarer in Tier 3 private facilities than Tier 2
  if (rng() < (isTier2 ? 0.34 : 0.09)) specs.add("Psychiatry");
  if (rng() < (isTier2 ? 0.38 : 0.12)) specs.add("Clinical Psychology/Counselling");
  if (servicesSet.has("ct") || servicesSet.has("mri")) specs.add("Radiology & Diagnostics");
  if (servicesSet.has("lab")) specs.add("Pathology");
  return [...specs];
}

function modelConsultationFee(
  ft: FacilityType,
  tier: "X" | "Y" | "Z" | null,
  specialty: string,
  rng: () => number
): number {
  if (ft === "phc" || ft === "chc" || ft === "district_hospital") {
    return ft === "phc" ? 0 : Math.round((10 + rng() * 15) / 5) * 5;
  }
  if (ft === "medical_college") {
    return rng() < 0.65 ? 20 : Math.round((250 + rng() * 250) / 50) * 50;
  }
  const isSuper = [
    "Cardiology",
    "Neurology",
    "Nephrology",
    "Urology",
    "Gastroenterology",
    "Endocrinology",
    "Oncology",
    "Plastic & Burns",
    "Neonatology (NICU)",
    "Psychiatry",
  ].includes(specialty);
  const tierFactor = tier === "Y" ? 1.25 : 0.92;
  const base =
    ft === "trust_hospital"
      ? isSuper ? 300 : 180
      : ft === "clinic" || ft === "diagnostic_center"
      ? 350
      : isSuper ? 700 : 480;
  return Math.max(100, Math.round((base * tierFactor * (0.85 + rng() * 0.35)) / 50) * 50);
}

async function seedAssumptionsAndCapabilities(client: PoolClient) {
  // 1. Seed pricing_assumptions (facility multipliers, room multipliers, quality weights)
  const assumptions: Array<{
    id: string;
    kind: string;
    key: string;
    low: number;
    high: number;
    rationale: string;
  }> = [];

  for (const [key, b] of Object.entries(DEFAULT_FACILITY_MULTIPLIERS)) {
    assumptions.push({
      id: `pa-fac-${key}`,
      kind: "facility_multiplier",
      key,
      low: b.low,
      high: b.high,
      rationale: b.rationale,
    });
  }
  for (const [key, b] of Object.entries(DEFAULT_ROOM_MULTIPLIERS)) {
    assumptions.push({
      id: `pa-room-${key}`,
      kind: "room_multiplier",
      key,
      low: b.low,
      high: b.high,
      rationale: b.rationale,
    });
  }
  for (const [key, weight] of Object.entries(DEFAULT_QUALITY_WEIGHTS)) {
    assumptions.push({
      id: `pa-qw-${key}`,
      kind: "quality_weight",
      key,
      low: weight,
      high: weight,
      rationale: `Quality Index component weight (${weight} / 100 pts). Editable in Admin.`,
    });
  }

  for (const a of assumptions) {
    await client.query(
      `INSERT INTO pricing_assumptions (
         id, kind, key, low, high, rationale, editable,
         source_id, provenance, confidence, notes
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, TRUE,
         'src-modeled-ref', 'modeled', 0.65, 'Editable platform assumption (synthetic/indicative).'
       )
       ON CONFLICT (kind, key) DO UPDATE SET
         low = EXCLUDED.low,
         high = EXCLUDED.high,
         rationale = EXCLUDED.rationale;`,
      [a.id, a.kind, a.key, a.low, a.high, a.rationale]
    );
  }

  // 2. Seed care_level_capabilities matrix
  const capTypes: Array<[FacilityType, number]> = [
    ["phc", 1],
    ["clinic", 1],
    ["diagnostic_center", 1],
    ["chc", 2],
    ["nursing_home", 2],
    ["district_hospital", 3],
    ["trust_hospital", 3],
    ["private_multispecialty", 3],
    ["medical_college", 4],
  ];

  const clsLevels: number[] = [];
  const clsTypes: string[] = [];
  const clsServices: string[] = [];
  const clsDefaults: Array<boolean | null> = [];
  const clsProbs: number[] = [];
  const clsRationales: string[] = [];

  for (const [ft, level] of capTypes) {
    for (const svc of ALL_SERVICES) {
      const spec = capabilitySpec(ft, level, svc);
      clsLevels.push(level);
      clsTypes.push(ft);
      clsServices.push(svc);
      clsDefaults.push(spec.defaultAvail);
      clsProbs.push(spec.prob);
      clsRationales.push(spec.rationale);
    }
  }

  await client.query(
    `INSERT INTO care_level_capabilities (
       care_level, facility_type, service, default_available, probability, rationale,
       source_id, provenance, confidence, notes
     )
     SELECT
       u.lvl, u.ft::facility_type_enum, u.svc::service_type_enum, u.def, u.prob, u.rat,
       'src-modeled-ref', 'modeled', 0.70, 'Documented care_level capability rule.'
     FROM UNNEST(
       $1::int[], $2::text[], $3::text[], $4::bool[], $5::numeric[], $6::text[]
     ) AS u(lvl, ft, svc, def, prob, rat)
     ON CONFLICT (care_level, facility_type, service) DO UPDATE SET
       default_available = EXCLUDED.default_available,
       probability = EXCLUDED.probability,
       rationale = EXCLUDED.rationale;`,
    [clsLevels, clsTypes, clsServices, clsDefaults, clsProbs, clsRationales]
  );

  return { assumptionsCount: assumptions.length, capabilitiesCount: clsServices.length };
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error("Missing DATABASE_URL in .env.local");
    process.exit(1);
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    ssl:
      databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1")
        ? false
        : { rejectUnauthorized: false },
  });

  const client = await pool.connect();

  try {
    console.log("=== STAGE C: MODELED LAYERS (Deterministic Seeded RNG) ===");

    // Seed assumptions + capabilities
    const { assumptionsCount, capabilitiesCount } =
      await seedAssumptionsAndCapabilities(client);
    console.log(
      `[C1/C4] Seeded ${assumptionsCount} assumptions & ${capabilitiesCount} care_level capabilities.`
    );

    // Load facilities + cities + HBP rates
    const facRes = await client.query<FacilityRow>(`
      SELECT
        f.id, f.name_display, f.district_id, f.city_id,
        c.name AS city_name, c.tier_label, f.facility_type::text, f.care_level, f.lat, f.lng
      FROM facilities f
      LEFT JOIN cities c ON c.id = f.city_id
      ORDER BY f.id ASC;
    `);
    const facilities = facRes.rows;

    const osmSvcRes = await client.query<{ facility_id: string; service: ServiceEnum }>(`
      SELECT facility_id, service::text AS service
      FROM facility_services
      WHERE provenance = 'osm' AND available IS TRUE;
    `);
    const osmEmergencySet = new Set(
      osmSvcRes.rows
        .filter((r) => r.service === "emergency_24x7")
        .map((r) => r.facility_id)
    );

    const hbpRes = await client.query<{
      procedure_code: string;
      nrp: string;
      tier1_x: string | null;
      tier2_y: string | null;
      tier3_z: string | null;
      provenance: "official" | "modeled";
    }>(`SELECT procedure_code, nrp::text, tier1_x::text, tier2_y::text, tier3_z::text, provenance::text FROM hbp_rates;`);
    const hbpByCode = new Map(
      hbpRes.rows.map((r) => [
        r.procedure_code,
        {
          nrp: Number(r.nrp),
          tier1_x: r.tier1_x ? Number(r.tier1_x) : Number(r.nrp),
          tier2_y: r.tier2_y ? Number(r.tier2_y) : Number(r.nrp),
          tier3_z: r.tier3_z ? Number(r.tier3_z) : Number(r.nrp),
          provenance: r.provenance,
        },
      ])
    );

    const treatments = build100Treatments();
    const core20Ids = new Set(treatments.filter((t) => t.isCore20).map((t) => t.id));
    const treatmentsBySpec = new Map<string, typeof treatments>();
    for (const t of treatments) {
      const list = treatmentsBySpec.get(t.specialty) ?? [];
      list.push(t);
      treatmentsBySpec.set(t.specialty, list);
    }

    // Build deterministic C1 services, C2 departments & doctors, C3 quality & ratings, C4 prices
    const svcFacIds: string[] = [];
    const svcNames: string[] = [];
    const svcAvails: Array<boolean | null> = [];

    const deptFacIds: string[] = [];
    const deptSpecs: string[] = [];
    const deptFeeMin: number[] = [];
    const deptFeeMax: number[] = [];

    const docIds: string[] = [];
    const docNames: string[] = [];
    const docGenders: string[] = [];
    const docSpecs: string[] = [];
    const docQuals: string[] = [];
    const docExp: number[] = [];
    const docLangs: string[][] = [];
    const docFees: number[] = [];

    const affDocIds: string[] = [];
    const affFacIds: string[] = [];
    const affRoles: string[] = [];
    const affSched: string[] = [];

    const qFacIds: string[] = [];
    const qIndices: number[] = [];
    const qComponents: string[] = [];
    const qConfs: number[] = [];

    const ratFacIds: string[] = [];
    const ratVals: number[] = [];
    const ratCounts: number[] = [];

    const priceFacIds: string[] = [];
    const priceProcIds: string[] = [];
    const priceRooms: string[] = [];
    const priceLows: number[] = [];
    const priceMids: number[] = [];
    const priceHighs: number[] = [];
    const priceConsult: number[] = [];
    const priceDiag: number[] = [];
    const priceHbpRef: number[] = [];
    const priceBasis: string[] = [];

    const priceCache = new Map<string, number>(); // quick lookup for C5 sample

    for (let fIdx = 0; fIdx < facilities.length; fIdx++) {
      const f = facilities[fIdx];
      const rng = createSeededRng(hashStringToSeed(`stage-c-${f.id}`));

      // C1 Services
      const availSet = new Set<ServiceEnum>();
      for (const svc of ALL_SERVICES) {
        if (svc === "emergency_24x7" && osmEmergencySet.has(f.id)) {
          availSet.add(svc);
          continue; // Keep authentic OSM provenance untouched
        }
        const spec = capabilitySpec(f.facility_type, f.care_level, svc);
        if (spec.prob <= 0) continue;
        const present = rng() < spec.prob;
        if (present) {
          availSet.add(svc);
          svcFacIds.push(f.id);
          svcNames.push(svc);
          svcAvails.push(true);
        } else if (["icu", "nicu", "blood_bank", "mri", "ct", "cath_lab"].includes(svc) && f.care_level >= 3) {
          // Unverified key capability explicitly recorded as NULL ('unknown')
          svcFacIds.push(f.id);
          svcNames.push(svc);
          svcAvails.push(null);
        }
      }

      // C2 Departments & Demo Doctors
      const specs = chooseSpecialtiesForFacility(f, rng, availSet);
      const regionalLang = getRegionalLanguage(f.district_id);

      // Target doctor count reflecting real care-level gaps:
      // medical_college: 24-30, district_hospital: 6-11, private/trust level 3-4: 6-13, chc/nursing: 3-5, clinic/phc: 1-3
      const targetDocsTotal =
        f.facility_type === "medical_college"
          ? 24 + Math.floor(rng() * 7)
          : f.facility_type === "district_hospital"
          ? 6 + Math.floor(rng() * 6)
          : f.facility_type === "private_multispecialty" || f.facility_type === "trust_hospital"
          ? 5 + Math.floor(rng() * 8)
          : f.care_level === 2
          ? 3 + Math.floor(rng() * 3)
          : 1 + Math.floor(rng() * 2);

      let facDocCount = 0;
      const docsPerSpecBase = Math.max(1, Math.floor(targetDocsTotal / Math.max(1, specs.length)));

      for (let sIdx = 0; sIdx < specs.length; sIdx++) {
        const sp = specs[sIdx];
        const fee = modelConsultationFee(f.facility_type, f.tier_label, sp, rng);
        const fMin = fee;
        const fMax = fee === 0 ? 0 : Math.round((fee * 1.35) / 50) * 50;

        deptFacIds.push(f.id);
        deptSpecs.push(sp);
        deptFeeMin.push(fMin);
        deptFeeMax.push(fMax);

        const countThisSpec =
          facDocCount + docsPerSpecBase <= targetDocsTotal
            ? sIdx === 0 && f.facility_type === "medical_college"
              ? docsPerSpecBase + 2
              : docsPerSpecBase
            : 1;

        for (let k = 0; k < countThisSpec; k++) {
          const docId = `doc-${f.id}-${sIdx}-${k}`;
          const initial = INITIALS[Math.floor(rng() * INITIALS.length)];
          const surname = SURNAMES[Math.floor(rng() * SURNAMES.length)];
          const gender = GENDERS[Math.floor(rng() * GENDERS.length)];
          const quals = SPECIALTY_QUALIFICATIONS[sp] ?? ["MBBS"];
          const qual = quals[Math.floor(rng() * quals.length)];
          const expYears =
            f.facility_type === "medical_college"
              ? 6 + Math.floor(rng() * 22)
              : 3 + Math.floor(rng() * 19);
          const docFee =
            fee === 0
              ? 0
              : Math.max(100, Math.round((fee * (0.9 + rng() * 0.25)) / 50) * 50);

          docIds.push(docId);
          docNames.push(`Dr. ${initial}. ${surname}`);
          docGenders.push(gender);
          docSpecs.push(sp);
          docQuals.push(qual);
          docExp.push(expYears);
          docLangs.push(
            regionalLang === "Hindi (Regional)"
              ? ["Hindi", "English"]
              : ["Hindi", "English", regionalLang]
          );
          docFees.push(docFee);

          affDocIds.push(docId);
          affFacIds.push(f.id);
          affRoles.push(
            expYears >= 14
              ? "Senior Consultant"
              : f.facility_type === "medical_college"
              ? "Associate / Assistant Professor"
              : "Consultant"
          );
          affSched.push(
            rng() < 0.7 ? "Mon–Sat · 10:00 AM–2:00 PM" : "Mon/Wed/Fri · 5:00 PM–8:00 PM"
          );
          facDocCount++;
        }
      }

      // C3 Quality Score & Demo Patient Rating
      const hasOsmEmergency = osmEmergencySet.has(f.id);
      const qResult = computeQualityScore({
        nabhVerified: null, // Unverified remains strictly unknown
        pmjayQualityVerified: null,
        pmjayEmpanelled: null,
        emergency24x7: availSet.has("emergency_24x7") ? true : null,
        emergencySource: hasOsmEmergency ? "osm" : "modeled",
        icuAvailable: availSet.has("icu") ? true : null,
        nicuAvailable: availSet.has("nicu") ? true : null,
        bloodBankAvailable: availSet.has("blood_bank") ? true : null,
        ambulanceAvailable: availSet.has("ambulance") ? true : null,
        ctAvailable: availSet.has("ct") ? true : null,
        mriAvailable: availSet.has("mri") ? true : null,
        labAvailable: availSet.has("lab") ? true : null,
        departmentCount: specs.length,
        doctorCount: facDocCount,
        servicesSource: "modeled",
      });

      qFacIds.push(f.id);
      qIndices.push(qResult.qualityIndex);
      qComponents.push(JSON.stringify(qResult.components));
      qConfs.push(qResult.confidence);

      // Seeded weak correlation with quality index (2.4..4.8 range), ZERO review text
      const rawRating = 2.65 + (qResult.qualityIndex / 100) * 1.45 + (rng() - 0.5) * 0.9;
      const clampedRating = Math.round(Math.min(4.9, Math.max(2.1, rawRating)) * 10) / 10;
      const ratingCount =
        f.care_level >= 4
          ? 85 + Math.floor(rng() * 340)
          : f.care_level === 3
          ? 30 + Math.floor(rng() * 140)
          : 8 + Math.floor(rng() * 45);
      ratFacIds.push(f.id);
      ratVals.push(clampedRating);
      ratCounts.push(ratingCount);

      // C4 Facility Procedure Prices:
      // - For flagship/city-indexed facilities (medical_college, district_hospital, trust_hospital, or Bhopal/Indore/Jabalpur/Gwalior):
      //   materialize Core 20 (all 3 rooms where inpatient) + specialty-matched expanded procedures (general room)
      // - For all remaining rural/clinic facilities: materialize Core 20 specialty-matched on 'general' room
      //   (other rare combinations compute identically at query time from pricing_assumptions + computeProcedurePrice).
      const isFlagshipOrCity =
        f.facility_type === "medical_college" ||
        f.facility_type === "district_hospital" ||
        f.facility_type === "trust_hospital" ||
        ["Bhopal", "Indore", "Jabalpur", "Gwalior"].includes(f.city_name ?? "");

      const facilityNoise = 0.93 + rng() * 0.14;
      const eligibleProcs = new Map<string, (typeof treatments)[0]>();
      for (const sp of specs) {
        for (const t of treatmentsBySpec.get(sp) ?? []) {
          if (core20Ids.has(t.id) || (isFlagshipOrCity && t.priorityHbp)) {
            eligibleProcs.set(t.id, t);
          }
        }
      }
      if (f.facility_type !== "diagnostic_center" && treatments[0]) {
        eligibleProcs.set(treatments[0].id, treatments[0]);
      }

      const roomsForFac: Array<"general" | "semi-private" | "private"> =
        isFlagshipOrCity &&
        (f.facility_type === "private_multispecialty" ||
          f.facility_type === "trust_hospital")
          ? ["general", "semi-private", "private"]
          : ["general"];

      for (const proc of eligibleProcs.values()) {
        const hbp = hbpByCode.get(proc.hbpProcedureCode);
        const hbpRate =
          f.tier_label === "X"
            ? hbp?.tier1_x ?? proc.basePrice
            : f.tier_label === "Y"
            ? hbp?.tier2_y ?? proc.basePrice
            : hbp?.tier3_z ?? Math.round(proc.basePrice * 0.9);
        const hbpProv = hbp?.provenance ?? "modeled";

        for (const roomType of roomsForFac) {
          if (proc.typicalStayDays === 0 && roomType !== "general") continue;
          if (!core20Ids.has(proc.id) && roomType !== "general") continue;
          const pRes = computeProcedurePrice({
            hbpTierRate: hbpRate,
            hbpProvenance: hbpProv,
            facilityType: f.facility_type,
            roomType,
            stayDays: proc.typicalStayDays,
            facilityNoiseFactor: facilityNoise,
            consultationPct: proc.breakdown.consultation,
            diagnosticsPct: proc.breakdown.diagnostics,
          });
          priceFacIds.push(f.id);
          priceProcIds.push(proc.id);
          priceRooms.push(roomType);
          priceLows.push(pRes.priceLow);
          priceMids.push(pRes.priceMid);
          priceHighs.push(pRes.priceHigh);
          priceConsult.push(pRes.consultationFee);
          priceDiag.push(pRes.diagnosticsFee);
          priceHbpRef.push(pRes.hbpReference);
          priceBasis.push(JSON.stringify(pRes.basis));

          if (roomType === "general") {
            priceCache.set(`${f.id}|${proc.id}`, pRes.priceMid);
          }
        }
      }
    }

    // Batch inserts helper (chunks of 4000)
    const fromC5 = process.argv.includes("--from-c5");
    const BATCH = 4000;

    if (!fromC5) {
    console.log(`[C1] Upserting ${svcFacIds.length} modeled facility_services rows...`);
    for (let i = 0; i < svcFacIds.length; i += BATCH) {
      await client.query(
        `INSERT INTO facility_services (
           facility_id, service, available, source_id, provenance, confidence, notes
         )
         SELECT
           u.fid, u.svc::service_type_enum, u.avail,
           'src-modeled-ref', 'modeled', CASE WHEN u.avail IS NULL THEN 0.0 ELSE 0.65 END,
           CASE WHEN u.avail IS NULL THEN 'Unverified key capability (NULL unknown)' ELSE 'Modeled from care_level_capabilities' END
         FROM UNNEST($1::text[], $2::text[], $3::bool[]) AS u(fid, svc, avail)
         ON CONFLICT (facility_id, service) DO NOTHING;`,
        [
          svcFacIds.slice(i, i + BATCH),
          svcNames.slice(i, i + BATCH),
          svcAvails.slice(i, i + BATCH),
        ]
      );
    }

    console.log(`[C2] Upserting ${deptFacIds.length} departments & ${docIds.length} demo doctors...`);
    for (let i = 0; i < deptFacIds.length; i += BATCH) {
      await client.query(
        `INSERT INTO departments (
           facility_id, specialty, fee_min, fee_max, source_id, provenance, confidence, notes
         )
         SELECT
           u.fid, u.sp, u.fmin, u.fmax, 'src-demo-seed', 'modeled', 0.65, 'Modeled specialty department by facility care level'
         FROM UNNEST($1::text[], $2::text[], $3::int[], $4::int[]) AS u(fid, sp, fmin, fmax)
         ON CONFLICT (facility_id, specialty) DO UPDATE SET
           fee_min = EXCLUDED.fee_min,
           fee_max = EXCLUDED.fee_max;`,
        [
          deptFacIds.slice(i, i + BATCH),
          deptSpecs.slice(i, i + BATCH),
          deptFeeMin.slice(i, i + BATCH),
          deptFeeMax.slice(i, i + BATCH),
        ]
      );
    }

    for (let i = 0; i < docIds.length; i += BATCH) {
      await client.query(
        `INSERT INTO doctors (
           id, display_name, gender, specialty, qualification, experience_years,
           languages, consultation_fee, is_demo, source_id, provenance, confidence, notes
         )
         SELECT
           u.id, u.dname, u.gen, u.sp, u.qual, u.exp,
           string_to_array(u.langs, '|'), u.fee, TRUE,
           'src-demo-seed', 'demo', 0.40, 'Demo profile — fictional Dr. X. Surname; never a real person'
         FROM UNNEST(
           $1::text[], $2::text[], $3::text[], $4::text[], $5::text[],
           $6::int[], $7::text[], $8::int[]
         ) AS u(id, dname, gen, sp, qual, exp, langs, fee)
         ON CONFLICT (id) DO UPDATE SET
           consultation_fee = EXCLUDED.consultation_fee,
           is_demo = TRUE;`,
        [
          docIds.slice(i, i + BATCH),
          docNames.slice(i, i + BATCH),
          docGenders.slice(i, i + BATCH),
          docSpecs.slice(i, i + BATCH),
          docQuals.slice(i, i + BATCH),
          docExp.slice(i, i + BATCH),
          docLangs.slice(i, i + BATCH).map((arr) => arr.join("|")),
          docFees.slice(i, i + BATCH),
        ]
      );
    }

    for (let i = 0; i < affDocIds.length; i += BATCH) {
      await client.query(
        `INSERT INTO doctor_affiliations (
           doctor_id, facility_id, role, opd_schedule, source_id, provenance, confidence, notes
         )
         SELECT
           u.did, u.fid, u.role, u.sched, 'src-demo-seed', 'demo', 0.40, 'Demo affiliation'
         FROM UNNEST($1::text[], $2::text[], $3::text[], $4::text[]) AS u(did, fid, role, sched)
         ON CONFLICT (doctor_id, facility_id) DO NOTHING;`,
        [
          affDocIds.slice(i, i + BATCH),
          affFacIds.slice(i, i + BATCH),
          affRoles.slice(i, i + BATCH),
          affSched.slice(i, i + BATCH),
        ]
      );
    }

    console.log(`[C3] Upserting ${qFacIds.length} quality_scores & patient_ratings_demo rows...`);
    for (let i = 0; i < qFacIds.length; i += BATCH) {
      await client.query(
        `INSERT INTO quality_scores (
           facility_id, quality_index, components, source_id, provenance, confidence, computed_at, notes
         )
         SELECT
           u.fid, u.qi, u.comp::jsonb, 'src-modeled-ref', 'modeled', u.conf, now(),
           'Transparent weighted Quality Index; unverified NABH/PM-JAY lowers confidence.'
         FROM UNNEST($1::text[], $2::numeric[], $3::text[], $4::float8[]) AS u(fid, qi, comp, conf)
         ON CONFLICT (facility_id) DO UPDATE SET
           quality_index = EXCLUDED.quality_index,
           components = EXCLUDED.components,
           confidence = EXCLUDED.confidence,
           computed_at = now();`,
        [
          qFacIds.slice(i, i + BATCH),
          qIndices.slice(i, i + BATCH),
          qComponents.slice(i, i + BATCH),
          qConfs.slice(i, i + BATCH),
        ]
      );

      await client.query(
        `INSERT INTO patient_ratings_demo (
           facility_id, rating, count, source_id, provenance, confidence, notes
         )
         SELECT
           u.fid, u.rat, u.cnt, 'src-demo-seed', 'demo', 0.35,
           'Demo rating — simulated score (no fake review text)'
         FROM UNNEST($1::text[], $2::numeric[], $3::int[]) AS u(fid, rat, cnt)
         ON CONFLICT (facility_id) DO UPDATE SET
           rating = EXCLUDED.rating,
           count = EXCLUDED.count;`,
        [
          ratFacIds.slice(i, i + BATCH),
          ratVals.slice(i, i + BATCH),
          ratCounts.slice(i, i + BATCH),
        ]
      );
    }

    console.log(`[C4] Refreshing ${priceFacIds.length} modeled facility_procedure_prices...`);
    await client.query("DELETE FROM facility_procedure_prices WHERE provenance = 'modeled';");
    for (let i = 0; i < priceFacIds.length; i += BATCH) {
      await client.query(
        `INSERT INTO facility_procedure_prices (
           facility_id, procedure_id, room_type, price_low, price_mid, price_high,
           consultation_fee, diagnostics_fee, hbp_reference, basis,
           source_id, provenance, confidence, notes
         )
         SELECT
           u.fid, u.pid, u.rm, u.plow, u.pmid, u.phigh,
           u.cfee, u.dfee, u.href, u.bas::jsonb,
           'src-modeled-ref', 'modeled', 0.55,
           'Modeled range (HBP ref x facility/room assumptions; not a hospital quote).'
         FROM UNNEST(
           $1::text[], $2::text[], $3::text[], $4::numeric[], $5::numeric[],
           $6::numeric[], $7::numeric[], $8::numeric[], $9::numeric[], $10::text[]
         ) AS u(fid, pid, rm, plow, pmid, phigh, cfee, dfee, href, bas)
         ON CONFLICT (facility_id, procedure_id, room_type) DO UPDATE SET
           price_low = EXCLUDED.price_low,
           price_mid = EXCLUDED.price_mid,
           price_high = EXCLUDED.price_high,
           basis = EXCLUDED.basis;`,
        [
          priceFacIds.slice(i, i + BATCH),
          priceProcIds.slice(i, i + BATCH),
          priceRooms.slice(i, i + BATCH),
          priceLows.slice(i, i + BATCH),
          priceMids.slice(i, i + BATCH),
          priceHighs.slice(i, i + BATCH),
          priceConsult.slice(i, i + BATCH),
          priceDiag.slice(i, i + BATCH),
          priceHbpRef.slice(i, i + BATCH),
          priceBasis.slice(i, i + BATCH),
        ]
      );
    }

    // Seed initial snapshot in price_history if empty (idempotent check)
    const phExist = await client.query<{ cnt: string }>("SELECT COUNT(*)::text AS cnt FROM price_history;");
    if (Number(phExist.rows[0].cnt) === 0 && priceFacIds.length > 0) {
      await client.query(
        `INSERT INTO price_history (
           facility_id, procedure_id, room_type, price_mid, source_id, provenance, confidence, notes
         )
         SELECT
           u.fid, u.pid, u.rm, u.pmid, 'src-modeled-ref', 'modeled', 0.55, 'Initial modeled baseline snapshot'
         FROM UNNEST($1::text[], $2::text[], $3::text[], $4::numeric[]) AS u(fid, pid, rm, pmid);`,
        [
          priceFacIds.slice(0, 500),
          priceProcIds.slice(0, 500),
          priceRooms.slice(0, 500),
          priceMids.slice(0, 500),
        ]
      );
    }
    } // end if (!fromC5)

    // =========================================================================
    // C5: Generate & insert 50,000 realistic cost_records + export /ml/data.csv
    // =========================================================================
    console.log("[C5] Generating 50,000 cost_records + exporting /ml/data.csv...");
    const mlRng = createSeededRng(20261220);

    // Clear old modeled cost_records for idempotent exact-50,000 count
    await client.query("DELETE FROM cost_records WHERE provenance = 'demo' OR provenance = 'modeled';");

    const coreCityChoices: Array<{ name: string; factor: number; tier: "Tier 2" | "Tier 3" }> = [
      { name: "Indore", factor: 1.15, tier: "Tier 2" },
      { name: "Bhopal", factor: 1.0, tier: "Tier 2" },
      { name: "Jabalpur", factor: 0.85, tier: "Tier 2" },
      { name: "Gwalior", factor: 0.92, tier: "Tier 2" },
      { name: "Ujjain", factor: 0.86, tier: "Tier 3" },
      { name: "Sagar", factor: 0.82, tier: "Tier 3" },
      { name: "Rewa", factor: 0.80, tier: "Tier 3" },
    ];
    const hospTypeMap = [
      { key: "government", facMult: 0.35 },
      { key: "trust", facMult: 0.78 },
      { key: "private", facMult: 1.32 },
    ] as const;
    const roomTypeMap = [
      { key: "general", mult: 0.95 },
      { key: "semi-private", mult: 1.25 },
      { key: "private", mult: 1.62 },
    ] as const;
    const ageBands: Array<{ key: "0-17" | "18-35" | "36-55" | "56+"; uplift: number; compProb: number }> = [
      { key: "0-17", uplift: 0.95, compProb: 0.05 },
      { key: "18-35", uplift: 1.0, compProb: 0.06 },
      { key: "36-55", uplift: 1.07, compProb: 0.11 },
      { key: "56+", uplift: 1.16, compProb: 0.19 },
    ];

    // Weight treatments so Core 20 appear with strong support alongside expanded 80
    const weightedTreatments: typeof treatments = [];
    for (const t of treatments) {
      const reps = t.isCore20 ? 5 : 1;
      for (let r = 0; r < reps; r++) weightedTreatments.push(t);
    }

    const csvLines: string[] = [
      "treatment_id,city,city_tier,hospital_type,room_type,stay_days,patient_age_band,total_cost",
    ];
    const cTrtIds: string[] = [];
    const cCities: string[] = [];
    const cTiers: string[] = [];
    const cHospTypes: string[] = [];
    const cRooms: string[] = [];
    const cStayDays: number[] = [];
    const cAges: string[] = [];
    const cComps: boolean[] = [];
    const cTotals: number[] = [];
    const cFacIds: Array<string | null> = [];

    const cityFacByCity = new Map<string, FacilityRow[]>();
    for (const f of facilities) {
      if (!f.city_name) continue;
      const arr = cityFacByCity.get(f.city_name) ?? [];
      arr.push(f);
      cityFacByCity.set(f.city_name, arr);
    }

    const TOTAL_COST_RECORDS = 50_000;
    for (let i = 0; i < TOTAL_COST_RECORDS; i++) {
      const t = weightedTreatments[Math.floor(mlRng() * weightedTreatments.length)];
      const cityObj =
        mlRng() < 0.72
          ? coreCityChoices[Math.floor(mlRng() * 3)] // Bhopal/Indore/Jabalpur strong support
          : coreCityChoices[Math.floor(mlRng() * coreCityChoices.length)];
      const hType = hospTypeMap[Math.floor(mlRng() * hospTypeMap.length)];
      const rType =
        t.typicalStayDays === 0
          ? roomTypeMap[0]
          : roomTypeMap[Math.floor(mlRng() * roomTypeMap.length)];
      const age = ageBands[Math.floor(mlRng() * ageBands.length)];

      // Age- and acuity-dependent stay days + complications (heavy tail)
      const isComplication =
        t.typicalStayDays > 0 && mlRng() < age.compProb * (t.basePrice > 50000 ? 1.25 : 0.9);
      const extraCompDays = isComplication ? 1 + Math.floor(mlRng() * 4) : 0;
      const baseStayJitter =
        t.typicalStayDays === 0
          ? 0
          : Math.max(
              1,
              t.typicalStayDays +
                (age.key === "56+" ? 1 : 0) +
                (mlRng() < 0.25 ? 1 : mlRng() < 0.2 ? -1 : 0)
            );
      const stayDays = baseStayJitter + extraCompDays;

      // Acuity private premium + Tier 3 discount + stay-dependent room effect
      const acuityPrivatePremium =
        hType.key === "private" && t.basePrice >= 40000 ? 1.12 : 1.0;
      const tierHospInteraction =
        cityObj.tier === "Tier 3" && hType.key === "private" ? 0.91 : 1.0;
      const roomStayMultiplier =
        stayDays === 0
          ? rType.mult
          : 1 + (rType.mult - 1) * Math.min(1.4, 0.72 + stayDays * 0.09);

      // Lognormal noise (~9%) + heavy complication tail
      const u1 = Math.max(1e-6, mlRng());
      const u2 = Math.max(1e-6, mlRng());
      const zNorm = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      const clinicalNoise = Math.exp(0.09 * zNorm);
      const compTail = isComplication ? 1.22 + mlRng() * 0.35 : 1.0;

      const totalCost = Math.max(
        150,
        Math.round(
          (t.basePrice *
            cityObj.factor *
            hType.facMult *
            acuityPrivatePremium *
            tierHospInteraction *
            roomStayMultiplier *
            age.uplift *
            clinicalNoise *
            compTail) /
            50
        ) * 50
      );

      const cityFacPool = cityFacByCity.get(cityObj.name);
      const facPick =
        cityFacPool && cityFacPool.length > 0
          ? cityFacPool[Math.floor(mlRng() * cityFacPool.length)].id
          : null;

      cTrtIds.push(t.id);
      cCities.push(cityObj.name);
      cTiers.push(cityObj.tier);
      cHospTypes.push(hType.key);
      cRooms.push(rType.key);
      cStayDays.push(stayDays);
      cAges.push(age.key);
      cComps.push(isComplication);
      cTotals.push(totalCost);
      cFacIds.push(facPick);

      csvLines.push(
        `${t.id},${cityObj.name},${cityObj.tier},${hType.key},${rType.key},${stayDays},${age.key},${totalCost}`
      );
    }

    const ML_DIR = path.resolve(process.cwd(), "ml");
    fs.writeFileSync(path.join(ML_DIR, "data.csv"), csvLines.join("\n"), "utf8");
    fs.writeFileSync(
      path.join(ML_DIR, "treatments_catalog.json"),
      JSON.stringify(
        treatments.map((t) => ({ id: t.id, name: t.name, basePrice: t.basePrice })),
        null,
        2
      ),
      "utf8"
    );

    // Insert 50,000 cost_records into Supabase in chunks of 5,000
    const COST_BATCH = 5000;
    for (let i = 0; i < TOTAL_COST_RECORDS; i += COST_BATCH) {
      await client.query(
        `INSERT INTO cost_records (
           treatment_id, facility_id, city, city_tier, hospital_type, room_type,
           stay_days, patient_age_band, complication, total_cost,
           source_id, provenance, confidence, notes
         )
         SELECT
           u.tid, u.fid, u.city, u.tier, u.htype, u.room,
           u.stay, u.age, u.comp, u.cost,
           'src-demo-seed', 'modeled', 0.60,
           'Synthetic Stage C episode for ML cost prediction training'
         FROM UNNEST(
           $1::text[], $2::text[], $3::text[], $4::text[], $5::text[],
           $6::text[], $7::int[], $8::text[], $9::bool[], $10::numeric[]
         ) AS u(tid, fid, city, tier, htype, room, stay, age, comp, cost);`,
        [
          cTrtIds.slice(i, i + COST_BATCH),
          cFacIds.slice(i, i + COST_BATCH),
          cCities.slice(i, i + COST_BATCH),
          cTiers.slice(i, i + COST_BATCH),
          cHospTypes.slice(i, i + COST_BATCH),
          cRooms.slice(i, i + COST_BATCH),
          cStayDays.slice(i, i + COST_BATCH),
          cAges.slice(i, i + COST_BATCH),
          cComps.slice(i, i + COST_BATCH),
          cTotals.slice(i, i + COST_BATCH),
        ]
      );
    }

    // =========================================================================
    // C6: Import /data/conditions.json into conditions table
    // =========================================================================
    const conditions = conditionsRaw as Array<{
      slug: string;
      name: unknown;
      category: string;
      specialty: string;
      commonInIndia?: boolean;
      summary: unknown;
      overview: unknown;
      symptoms: unknown;
      causes: unknown;
      treatmentApproaches: unknown;
      whenToSeeDoctor: unknown;
      redFlags: unknown;
      prevention: unknown;
      supportNote?: unknown;
      relatedSlugs: string[];
      treatmentIds: string[];
      contentStatus: string;
      lastUpdated: string;
    }>;

    for (const cond of conditions) {
      await client.query(
        `INSERT INTO conditions (
           slug, name, category, specialty, common_in_india,
           summary, overview, symptoms, causes, treatment_approaches,
           when_to_see_doctor, red_flags, prevention, support_note,
           related_slugs, treatment_ids, content_status, last_updated,
           source_id, provenance, confidence, notes
         )
         VALUES (
           $1, $2::jsonb, $3, $4, $5,
           $6::jsonb, $7::jsonb, $8::jsonb, $9::jsonb, $10::jsonb,
           $11::jsonb, $12::jsonb, $13::jsonb, $14::jsonb,
           $15, $16, $17, $18::date,
           'src-health-library', 'derived', 0.80, 'Bilingual EN/HI educational guide from /data/conditions.json'
         )
         ON CONFLICT (slug) DO UPDATE SET
           name = EXCLUDED.name,
           category = EXCLUDED.category,
           specialty = EXCLUDED.specialty,
           summary = EXCLUDED.summary,
           overview = EXCLUDED.overview,
           symptoms = EXCLUDED.symptoms,
           causes = EXCLUDED.causes,
           treatment_approaches = EXCLUDED.treatment_approaches,
           when_to_see_doctor = EXCLUDED.when_to_see_doctor,
           red_flags = EXCLUDED.red_flags,
           prevention = EXCLUDED.prevention,
           support_note = EXCLUDED.support_note,
           related_slugs = EXCLUDED.related_slugs,
           treatment_ids = EXCLUDED.treatment_ids;`,
        [
          cond.slug,
          JSON.stringify(cond.name),
          cond.category,
          cond.specialty,
          Boolean(cond.commonInIndia),
          JSON.stringify(cond.summary),
          JSON.stringify(cond.overview),
          JSON.stringify(cond.symptoms),
          JSON.stringify(cond.causes),
          JSON.stringify(cond.treatmentApproaches),
          JSON.stringify(cond.whenToSeeDoctor),
          JSON.stringify(cond.redFlags),
          JSON.stringify(cond.prevention),
          cond.supportNote ? JSON.stringify(cond.supportNote) : null,
          cond.relatedSlugs,
          cond.treatmentIds,
          cond.contentStatus || "ai_drafted",
          cond.lastUpdated || "2026-12-20",
        ]
      );
    }

    // =========================================================================
    // STAGE C VERIFICATION QUERIES
    // =========================================================================
    console.log("\n==========================================================");
    console.log("STAGE C VERIFICATION REPORT");
    console.log("==========================================================");

    const cTables = [
      "care_level_capabilities",
      "facility_services",
      "departments",
      "doctors",
      "doctor_affiliations",
      "pricing_assumptions",
      "facility_procedure_prices",
      "price_history",
      "quality_scores",
      "patient_ratings_demo",
      "cost_records",
      "conditions",
    ];
    console.log("\n1. Stage C Table Counts:");
    for (const tbl of cTables) {
      const r = await client.query<{ c: string }>(`SELECT COUNT(*)::text AS c FROM ${tbl};`);
      console.log(`  - ${tbl.padEnd(28)} ${r.rows[0].c}`);
    }

    console.log("\n2. Facility Services by Provenance (OSM preserved vs Modeled vs NULL unknown):");
    const svcProv = await client.query<{
      provenance: string;
      avail_state: string;
      cnt: string;
    }>(`
      SELECT
        provenance::text,
        CASE WHEN available IS TRUE THEN 'TRUE' WHEN available IS FALSE THEN 'FALSE' ELSE 'NULL (unknown)' END AS avail_state,
        COUNT(*)::text AS cnt
      FROM facility_services
      GROUP BY 1, 2
      ORDER BY 1, 2;
    `);
    for (const r of svcProv.rows) {
      console.log(`  - [${r.provenance}] ${r.avail_state.padEnd(16)} ${r.cnt}`);
    }

    console.log("\n3. Quality Index Distribution by Facility Type:");
    const qDist = await client.query<{
      facility_type: string;
      cnt: string;
      avg_qi: string;
      avg_conf: string;
    }>(`
      SELECT
        f.facility_type::text,
        COUNT(*)::text AS cnt,
        ROUND(AVG(q.quality_index), 1)::text AS avg_qi,
        ROUND(AVG(q.confidence)::numeric, 2)::text AS avg_conf
      FROM quality_scores q
      JOIN facilities f ON f.id = q.facility_id
      GROUP BY f.facility_type
      ORDER BY AVG(q.quality_index) DESC;
    `);
    for (const r of qDist.rows) {
      console.log(
        `  - ${r.facility_type.padEnd(24)} n=${r.cnt.padStart(5)} avg_QI=${r.avg_qi.padStart(5)} avg_conf=${r.avg_conf}`
      );
    }

    console.log("\n4. Quality Index Concrete Examples (Medical College vs District Hospital vs Clinic):");
    for (const ft of ["medical_college", "district_hospital", "clinic"]) {
      const ex = await client.query<{
        id: string;
        name_display: string;
        quality_index: string;
        confidence: string;
        components: unknown;
        demo_rating: string;
      }>(
        `SELECT
           f.id, f.name_display, q.quality_index::text, q.confidence::text, q.components,
           r.rating::text AS demo_rating
         FROM facilities f
         JOIN quality_scores q ON q.facility_id = f.id
         LEFT JOIN patient_ratings_demo r ON r.facility_id = f.id
         WHERE f.facility_type = $1::facility_type_enum
         ORDER BY q.quality_index DESC
         LIMIT 1;`,
        [ft]
      );
      if (ex.rows[0]) {
        const row = ex.rows[0];
        console.log(
          `  [${ft}] ${row.name_display} (${row.id}) -> QI=${row.quality_index}/100, conf=${row.confidence}, demoRating=${row.demo_rating}`
        );
      }
    }

    console.log("\n5. Sample Doctor Rows (Demo badge / Dr. X. Surname):");
    const sampleDocs = await client.query<{
      display_name: string;
      specialty: string;
      qualification: string;
      consultation_fee: number;
      is_demo: boolean;
      provenance: string;
    }>("SELECT display_name, specialty, qualification, consultation_fee, is_demo, provenance::text FROM doctors LIMIT 6;");
    for (const d of sampleDocs.rows) {
      console.log(
        `  - [${d.provenance} | Demo=${d.is_demo}] ${d.display_name.padEnd(18)} | ${d.specialty.padEnd(23)} | ${d.qualification.padEnd(26)} | Fee INR ${d.consultation_fee}`
      );
    }

    console.log("\n6. Sample Modeled Procedure Prices (Core Treatment trt-07 / trt-04):");
    const samplePrices = await client.query<{
      name_display: string;
      facility_type: string;
      procedure_id: string;
      room_type: string;
      price_low: string;
      price_mid: string;
      price_high: string;
      hbp_reference: string;
      provenance: string;
    }>(`
      SELECT f.name_display, f.facility_type::text, p.procedure_id, p.room_type,
             p.price_low::text, p.price_mid::text, p.price_high::text, p.hbp_reference::text, p.provenance::text
      FROM facility_procedure_prices p
      JOIN facilities f ON f.id = p.facility_id
      WHERE p.procedure_id = 'trt-04' AND p.room_type = 'general'
      LIMIT 5;
    `);
    for (const p of samplePrices.rows) {
      console.log(
        `  - [${p.provenance}] ${p.name_display.slice(0, 32).padEnd(34)} (${p.facility_type}) -> INR ${p.price_low}-${p.price_high} (mid ${p.price_mid}, HBP ref ${p.hbp_reference})`
      );
    }
  } finally {
    client.release();
    await pool.end();
  }
}

function BATCH_END(start: number, step: number, total: number): number {
  return Math.min(start + step, total);
}

main().catch((err) => {
  console.error("Stage C failed:", err);
  process.exit(1);
});
