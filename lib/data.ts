import hospitalsRaw from "../data/hospitals.json";
import treatmentsRaw from "../data/treatments.json";
import factorsRaw from "../data/factors.json";
import townsRaw from "../data/towns.json";
import conditionsRaw from "../data/conditions.json";
import type {
  City,
  CostEstimate,
  CostFactors,
  HealthCategory,
  HealthCondition,
  HomeTown,
  Hospital,
  HospitalQuery,
  HospitalType,
  RoomType,
  Treatment,
} from "./types";

const hospitals = hospitalsRaw as Hospital[];
const treatments = treatmentsRaw as Treatment[];
const factors = factorsRaw as CostFactors;
const towns = townsRaw as HomeTown[];
const conditions = conditionsRaw as HealthCondition[];

/**
 * Returns all seeded hospitals across Bhopal, Indore, and Jabalpur.
 */
export function getAllHospitals(): Hospital[] {
  return hospitals;
}

/**
 * Finds a single hospital by its unique ID.
 */
export function getHospitalById(id: string): Hospital | undefined {
  return hospitals.find((h) => h.id === id);
}

const SPECIALTY_ALIASES: Record<string, string[]> = {
  "obstetrics and gynecology": ["gynecology & obstetrics"],
  "gynecology & obstetrics": ["gynecology & obstetrics", "obstetrics and gynecology"],
  "orthopedics and physiotherapy": ["orthopedics", "physiotherapy"],
  "plastic and burns": ["plastic & burns"],
  "plastic & burns": ["plastic & burns", "plastic and burns"],
  radiology: ["radiology & diagnostics", "radiology"],
  "pathology (lab packages)": ["pathology"],
  "clinical psychology": ["clinical psychology/counselling"],
  psychology: ["clinical psychology/counselling", "psychiatry"],
};

export function matchesSpecialty(candidate: string, query: string): boolean {
  const c = candidate.trim().toLowerCase();
  const q = query.trim().toLowerCase();
  if (!q || q === "all") return true;
  if (c === q) return true;
  const targets = SPECIALTY_ALIASES[q] ?? [q];
  return targets.includes(c);
}

/** Who to see first when no hospital in the data lists the exact department. */
const FIRST_VISIT: Record<string, string> = {
  Endocrinology: "General Medicine",
  Gastroenterology: "General Medicine",
  Dermatology: "General Medicine",
  Psychiatry: "General Medicine",
  "Clinical Psychology/Counselling": "General Medicine",
  Pathology: "General Medicine",
  Neurology: "General Medicine",
  Oncology: "General Surgery",
  "Plastic & Burns": "General Surgery",
  Physiotherapy: "Orthopedics",
};

/** The specialty to search for: the one asked for, or the usual first visit when nobody lists it. */
export function searchableSpecialty(specialty: string, hospitals: Array<{ specialties: string[] }>): string {
  if (hospitals.some((h) => h.specialties.some((s) => matchesSpecialty(s, specialty)))) return specialty;
  return FIRST_VISIT[specialty] ?? specialty;
}

/**
 * Filters hospitals by city, category, specialty, emergency status, and text query.
 */
export function queryHospitals(query: HospitalQuery = {}): Hospital[] {
  const { city, type, specialty, emergencyOnly, search } = query;
  const term = search?.trim().toLowerCase() ?? "";

  return hospitals.filter((hospital) => {
    if (city && city !== "All" && hospital.city !== city) return false;
    if (type && type !== "All" && hospital.type !== type) return false;
    if (emergencyOnly && !hospital.hasEmergency) return false;
    if (
      specialty &&
      specialty !== "All" &&
      !hospital.specialties.some((s) => matchesSpecialty(s, specialty))
    ) {
      return false;
    }
    if (term) {
      const haystack = [
        hospital.name,
        hospital.city,
        ...hospital.specialties,
        ...hospital.facilities,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(term)) return false;
    }
    return true;
  });
}

/**
 * Returns all seeded treatments.
 */
export function getAllTreatments(): Treatment[] {
  return treatments;
}

/**
 * Finds a single treatment by ID.
 */
export function getTreatmentById(id: string): Treatment | undefined {
  return treatments.find((t) => t.id === id);
}

/**
 * Returns treatments matching a given medical specialty.
 */
export function getTreatmentsBySpecialty(specialty: string): Treatment[] {
  return treatments.filter((t) => matchesSpecialty(t.specialty, specialty));
}

/**
 * Returns pricing multipliers and range metadata.
 */
export function getCostFactors(): CostFactors {
  return factors;
}

/**
 * Returns sorted list of unique specialties available across seeded hospitals and treatments.
 */
export function getAllSpecialties(): string[] {
  const set = new Set<string>();
  for (const h of hospitals) {
    for (const s of h.specialties) set.add(s);
  }
  for (const t of treatments) {
    if (t.specialty) set.add(t.specialty);
  }
  return Array.from(set).sort();
}

/**
 * Returns supported cities in the seeded dataset.
 */
export function getCities(): City[] {
  return ["Bhopal", "Indore", "Jabalpur"];
}

/**
 * Computes an indicative itemized cost estimate using:
 * basePrice × cityFactor × hospitalTypeFactor × roomFactor (±variancePercent).
 */
export function estimateTreatmentCost(
  treatmentId: string,
  city: City,
  hospitalType: HospitalType,
  roomType: RoomType
): CostEstimate | null {
  const treatment = getTreatmentById(treatmentId);
  if (!treatment) return null;

  const cityFactor = factors.cityFactors[city] ?? 1.0;
  const typeFactor = factors.hospitalTypeFactors[hospitalType] ?? 1.0;
  const roomFactor = factors.roomFactors[roomType] ?? 1.0;

  const estimatedTotal = Math.round(
    treatment.basePrice * cityFactor * typeFactor * roomFactor
  );
  const delta = factors.variancePercent / 100;
  const minTotal = Math.round(estimatedTotal * (1 - delta));
  const maxTotal = Math.round(estimatedTotal * (1 + delta));

  // Derive itemized amounts from treatment percentage breakdown
  const itemized = {
    consultation: Math.round(
      (estimatedTotal * treatment.breakdown.consultation) / 100
    ),
    diagnostics: Math.round(
      (estimatedTotal * treatment.breakdown.diagnostics) / 100
    ),
    procedure: Math.round(
      (estimatedTotal * treatment.breakdown.procedure) / 100
    ),
    medicines: Math.round(
      (estimatedTotal * treatment.breakdown.medicines) / 100
    ),
    followUp: Math.round(
      (estimatedTotal * treatment.breakdown.followUp) / 100
    ),
  };

  // Higher confidence for standardized packages & outpatient procedures
  const confidencePercent =
    treatment.typicalStayDays === 0 ? 88 : hospitalType === "government" ? 84 : 78;

  return {
    treatment,
    city,
    hospitalType,
    roomType,
    estimatedTotal,
    minTotal,
    maxTotal,
    itemized,
    confidencePercent,
    sourceNote: factors.sourceNote,
  };
}

/**
 * SYNTHETIC: returns seeded Tier 2/3 home towns and villages around Bhopal, Indore, and Jabalpur.
 */
export function getHomeTowns(): HomeTown[] {
  return towns;
}

/**
 * Finds a single home town/village by ID.
 */
export function getHomeTownById(id: string): HomeTown | undefined {
  return towns.find((t) => t.id === id);
}

/**
 * SYNTHETIC: returns hospitals flagged as PM-JAY empanelled in the seeded dataset.
 */
export function getPmjayEmpanelledHospitals(): Hospital[] {
  return hospitals.filter((h) => Boolean(h.pmjayEmpanelled));
}

/**
 * SYNTHETIC: checks whether a hospital is PM-JAY empanelled.
 */
export function isHospitalPmjayEmpanelled(hospital: Hospital): boolean {
  return Boolean(hospital.pmjayEmpanelled);
}

/**
 * SYNTHETIC: returns PM-JAY coverage metadata for a treatment.
 */
export function getTreatmentPmjayInfo(treatment: Treatment): {
  pmjayCovered: boolean;
  coveredShare: number;
} {
  return {
    pmjayCovered: Boolean(treatment.pmjayCovered),
    coveredShare:
      typeof treatment.coveredShare === "number" ? treatment.coveredShare : 0,
  };
}

const HEALTH_CATEGORY_ORDER: HealthCategory[] = [
  "Heart",
  "Diabetes & Hormones",
  "Infections",
  "Lungs",
  "Bones & Joints",
  "Women's Health",
  "Mental Health",
  "Skin & Eyes",
  "Digestion",
  "Kidney & Urinary",
  "Brain & Sleep",
];

/**
 * Returns all A-Z Health Library conditions sorted alphabetically by English name.
 */
export function getAllConditions(): HealthCondition[] {
  return [...conditions].sort((a, b) => a.name.en.localeCompare(b.name.en));
}

/**
 * Finds a single Health Library condition by slug.
 */
export function getConditionBySlug(slug: string): HealthCondition | undefined {
  return conditions.find((c) => c.slug === slug);
}

/**
 * Returns Health Library conditions matching a specific category.
 */
export function getConditionsByCategory(
  category: HealthCategory
): HealthCondition[] {
  return getAllConditions().filter((c) => c.category === category);
}

/**
 * Returns Health Library conditions matching a hospital specialty.
 */
export function getConditionsBySpecialty(
  specialty: string
): HealthCondition[] {
  const lower = specialty.trim().toLowerCase();
  return getAllConditions().filter(
    (c) => c.specialty.toLowerCase() === lower
  );
}

/**
 * Returns conditions marked common in Tier 2/3 India for quick discovery.
 */
export function getCommonConditions(): HealthCondition[] {
  return getAllConditions().filter((c) => Boolean(c.commonInIndia));
}

/**
 * Returns the ordered list of Health Library categories.
 */
export function getHealthCategories(): HealthCategory[] {
  return HEALTH_CATEGORY_ORDER;
}
