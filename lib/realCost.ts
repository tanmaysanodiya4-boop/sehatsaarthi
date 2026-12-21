import {
  getAllHospitals,
  getCostFactors,
  getHomeTownById,
  getHomeTowns,
  getHospitalById,
  getTreatmentById,
  getTreatmentPmjayInfo,
  isHospitalPmjayEmpanelled,
} from "./data";
import { estimate } from "./costEstimator";
import { getCostModelArtifact } from "./costModel";
import { haversineDistanceKm } from "./geo";
import type { HomeTown, Hospital, RoomType, Treatment } from "./types";

export type AyushmanCardStatus = "yes" | "no" | "not_sure";
export type IncomeBand = "low" | "lower_middle" | "middle";
export type AffordabilityStatus = "Comfortable" | "Tight" | "Shortfall";

export interface EligibilitySelfCheck {
  hasAyushmanCard: AyushmanCardStatus;
  age70Plus: boolean;
  incomeBand: IncomeBand;
}

export interface RealCostInput {
  treatmentId: string;
  hospitalId: string;
  roomType: RoomType;
  homeTownId: string;
  attendants: number; // 0-3
  dailyWageLost: number; // INR/day
  savings?: number;
  eligibility: EligibilitySelfCheck;
  privateInsuranceCover?: number;
  earnersCount?: number; // default 1
  /** Optional live Supabase entities when estimating beyond /data/*.json. */
  treatmentOverride?: Treatment;
  hospitalOverride?: Hospital;
  homeTownOverride?: HomeTown;
  allHospitalsOverride?: Hospital[];
}

export interface CostBand {
  low: number;
  expected: number; // P50
  high: number;
  p90: number; // Worst-case P90
}

export interface CostReductionLever {
  id: string;
  kind: "empanelled_hospital" | "general_room" | "closer_hospital" | "generics_90";
  titleEn: string;
  titleHi: string;
  savingsInr: number;
  targetHospitalId?: string;
  targetRoomType?: RoomType;
}

export interface RealCostResult {
  treatmentId: string;
  treatmentName: string;
  hospitalId: string;
  hospitalName: string;
  hospitalCity: string;
  pmjayEmpanelled: boolean;
  pmjayCovered: boolean;
  roomType: RoomType;
  homeTownName: string;
  distanceKm: number;
  stayDays: number;
  stickerPrice: CostBand;
  schemeCoverage: {
    mayBeEligible: boolean;
    active: boolean;
    effectiveCap: number;
    familyLimit: number;
    senior70TopUp: number;
    expected: number;
    p90: number;
    statusNoteEn: string;
    statusNoteHi: string;
  };
  insuranceCoverage: {
    expected: number;
    p90: number;
  };
  medicinesSaving: {
    expected: number; // conservative 50%
    p90: number;
    maxGeneric90: number;
    noteEn: string;
    noteHi: string;
  };
  indirectCosts: {
    trips: number;
    travel: number;
    lodgingAndFood: number;
    lostWages: number;
    total: number;
  };
  realOutOfPocket: CostBand;
  affordability: {
    status: AffordabilityStatus;
    savings: number;
    shortfallP90: number;
    shortfallExpected: number;
  };
  levers: CostReductionLever[];
  sourceNote: string;
}

const PMJAY_FAMILY_CAP = 500_000;
const PMJAY_SENIOR_70_TOPUP = 500_000;
const TRAVEL_INR_PER_KM = 8; // Blended Tier 2/3 auto/bus/shared-cab round-trip rate per km-leg
const FOOD_LODGING_PER_ATTENDANT_DAY = 450;
const OUTPATIENT_FOOD_PER_ATTENDANT = 150;
const P90_Z = 1.2816;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function formatInrSimple(val: number): string {
  return `₹${Math.round(val).toLocaleString("en-IN")}`;
}

function checkMayBeEligible(elig: EligibilitySelfCheck): boolean {
  if (elig.hasAyushmanCard === "yes") return true;
  if (elig.age70Plus) return true; // Vaya Vandana 70+ senior universal cover
  if (elig.hasAyushmanCard === "not_sure" && elig.incomeBand === "low") {
    return true;
  }
  return false;
}

type CoreResult = Omit<RealCostResult, "levers">;

/**
 * Pure core computation of sticker price, PM-JAY scheme cover, private insurance,
 * Jan Aushadhi generic discount, indirect travel/lodging/wage costs, and affordability.
 */
export function computeRealCostCore(input: RealCostInput): CoreResult | null {
  const treatment = input.treatmentOverride ?? getTreatmentById(input.treatmentId);
  const hospital = input.hospitalOverride ?? getHospitalById(input.hospitalId);
  const homeTown =
    input.homeTownOverride ?? getHomeTownById(input.homeTownId) ?? getHomeTowns()[0];

  if (!treatment || !hospital || !homeTown) return null;

  const factors = getCostFactors();
  const artifact = getCostModelArtifact();
  const baseEst = estimate({
    treatmentId: treatment.id,
    city: hospital.city,
    cityTier: hospital.tier,
    hospitalType: hospital.type,
    roomType: input.roomType,
    treatmentOverride: treatment,
  });

  if (!baseEst) return null;

  // Adjust ML estimate for hospital-specific costFactor relative to its type factor
  const catFactor = factors.hospitalTypeFactors[hospital.type] || 1;
  const ratio = hospital.costFactor / catFactor;

  const expected = Math.round(baseEst.mlEstimate * ratio);
  const low = Math.round(baseEst.range.low * ratio);
  const high = Math.round(baseEst.range.high * ratio);

  // P90 high estimate using calibrated q90 residual quantile (fallback to Gaussian z*std)
  const q90Offset =
    artifact.intervalCalibration?.q90 ??
    P90_Z * artifact.holdoutResidualStd;
  const p90 = Math.max(
    high,
    Math.round(expected * Math.exp(q90Offset))
  );

  const medicinesExpected = Math.round(baseEst.itemized.medicines * ratio);
  const medicinesP90 = Math.round(
    (p90 * treatment.breakdown.medicines) / 100
  );

  // PM-JAY scheme calculation (SYNTHETIC)
  const hospitalEmpanelled = isHospitalPmjayEmpanelled(hospital);
  const { pmjayCovered, coveredShare } = getTreatmentPmjayInfo(treatment);
  const mayBeEligible = checkMayBeEligible(input.eligibility);
  const schemeActive = hospitalEmpanelled && pmjayCovered && mayBeEligible;

  const familyLimit = mayBeEligible ? PMJAY_FAMILY_CAP : 0;
  const senior70TopUp =
    mayBeEligible && input.eligibility.age70Plus ? PMJAY_SENIOR_70_TOPUP : 0;
  const effectiveCap = familyLimit + senior70TopUp;

  const calcScheme = (sticker: number) =>
    schemeActive
      ? Math.min(Math.round(sticker * coveredShare), effectiveCap)
      : 0;

  const schemeLow = calcScheme(low);
  const schemeExpected = calcScheme(expected);
  const schemeHigh = calcScheme(high);
  const schemeP90 = calcScheme(p90);

  let statusNoteEn: string;
  let statusNoteHi: string;
  if (!pmjayCovered) {
    statusNoteEn =
      "Outpatient consultations/diagnostics are typically not covered under inpatient PM-JAY packages.";
    statusNoteHi =
      "ओपीडी परामर्श और बाहरी जांच सामान्यतः इनपेशेंट आयुष्मान पैकेज में कवर नहीं होते।";
  } else if (!hospitalEmpanelled) {
    statusNoteEn =
      "This hospital is not marked as PM-JAY empanelled in our data (scheme flags are illustrative unless verified).";
    statusNoteHi =
      "हमारे डेटा में यह अस्पताल आयुष्मान सूचीबद्ध नहीं है (योजना फ्लैग सत्यापन तक सांकेतिक हैं)।";
  } else if (!mayBeEligible) {
    statusNoteEn =
      "Based on your self-check, you may not be eligible for PM-JAY cover.";
    statusNoteHi =
      "आपकी स्व-जांच के अनुसार आप आयुष्मान योजना के लिए पात्र नहीं हो सकते।";
  } else {
    statusNoteEn = input.eligibility.age70Plus
      ? "You may be eligible for PM-JAY cover including the separate ₹5,00,000 senior (70+) top-up."
      : "You may be eligible for PM-JAY hospitalisation cover (subject to official verification).";
    statusNoteHi = input.eligibility.age70Plus
      ? "आप ₹5,00,000 वरिष्ठ (70+) अतिरिक्त टॉप-अप सहित आयुष्मान कवरेज के पात्र हो सकते हैं।"
      : "आप आयुष्मान अस्पताल भर्ती कवरेज के पात्र हो सकते हैं (आधिकारिक सत्यापन के अधीन)।";
  }

  // Private insurance cover (capped at remaining bill after scheme)
  const privCover = Math.max(0, Math.round(input.privateInsuranceCover ?? 0));
  const calcInsurance = (sticker: number, sch: number) =>
    Math.min(privCover, Math.max(0, sticker - sch));

  const insLow = calcInsurance(low, schemeLow);
  const insExpected = calcInsurance(expected, schemeExpected);
  const insHigh = calcInsurance(high, schemeHigh);
  const insP90 = calcInsurance(p90, schemeP90);

  // Conservative 50% Jan Aushadhi generic medicine discount on remaining medicine share
  const calcMedSaving = (medAmount: number, sticker: number, sch: number, ins: number) => {
    const remainingHospitalBill = Math.max(0, sticker - sch - ins);
    const fiftyPct = Math.round(medAmount * 0.5);
    return Math.min(fiftyPct, remainingHospitalBill);
  };

  const medLow = calcMedSaving(
    Math.round((low * treatment.breakdown.medicines) / 100),
    low,
    schemeLow,
    insLow
  );
  const medExpected = calcMedSaving(
    medicinesExpected,
    expected,
    schemeExpected,
    insExpected
  );
  const medHigh = calcMedSaving(
    Math.round((high * treatment.breakdown.medicines) / 100),
    high,
    schemeHigh,
    insHigh
  );
  const medP90 = calcMedSaving(medicinesP90, p90, schemeP90, insP90);
  const maxGeneric90 = Math.min(
    Math.round(medicinesExpected * 0.9),
    Math.max(0, expected - schemeExpected - insExpected)
  );

  // Indirect out-of-pocket costs: travel + attendant lodging/food + lost wages
  const distanceKm = haversineDistanceKm(
    homeTown.lat,
    homeTown.lng,
    hospital.lat,
    hospital.lng
  );
  const stayDays = treatment.typicalStayDays;
  const followUpVisits = stayDays > 0 ? 2 : 1;
  const trips = 2 + followUpVisits; // admission/visit round-trip + follow-ups
  const travel = Math.round(distanceKm * TRAVEL_INR_PER_KM * trips);

  const attendants = clamp(Math.round(input.attendants), 0, 3);
  const lodgingAndFood =
    stayDays > 0
      ? stayDays * FOOD_LODGING_PER_ATTENDANT_DAY * attendants
      : OUTPATIENT_FOOD_PER_ATTENDANT * attendants;

  const effectiveWageDays = Math.max(1, stayDays);
  const earnersCount = clamp(Math.round(input.earnersCount ?? 1), 1, 3);
  const dailyWage = Math.max(0, Math.round(input.dailyWageLost));
  const lostWages = effectiveWageDays * dailyWage * earnersCount;

  const indirectTotal = travel + lodgingAndFood + lostWages;

  const calcReal = (
    sticker: number,
    sch: number,
    ins: number,
    med: number
  ) => Math.max(0, sticker - sch - ins - med) + indirectTotal;

  const realLow = calcReal(low, schemeLow, insLow, medLow);
  const realExpected = calcReal(
    expected,
    schemeExpected,
    insExpected,
    medExpected
  );
  const realHigh = calcReal(high, schemeHigh, insHigh, medHigh);
  const realP90 = calcReal(p90, schemeP90, insP90, medP90);

  // Affordability vs savings
  const savings = Math.max(0, Math.round(input.savings ?? 0));
  let affordabilityStatus: AffordabilityStatus;
  if (savings >= realP90) {
    affordabilityStatus = "Comfortable";
  } else if (savings >= realExpected) {
    affordabilityStatus = "Tight";
  } else {
    affordabilityStatus = "Shortfall";
  }

  return {
    treatmentId: treatment.id,
    treatmentName: treatment.name,
    hospitalId: hospital.id,
    hospitalName: hospital.name,
    hospitalCity: hospital.city,
    pmjayEmpanelled: hospitalEmpanelled,
    pmjayCovered,
    roomType: input.roomType,
    homeTownName: homeTown.name,
    distanceKm,
    stayDays,
    stickerPrice: { low, expected, high, p90 },
    schemeCoverage: {
      mayBeEligible,
      active: schemeActive,
      effectiveCap,
      familyLimit,
      senior70TopUp,
      expected: schemeExpected,
      p90: schemeP90,
      statusNoteEn,
      statusNoteHi,
    },
    insuranceCoverage: {
      expected: insExpected,
      p90: insP90,
    },
    medicinesSaving: {
      expected: medExpected,
      p90: medP90,
      maxGeneric90,
      noteEn: "If you buy generics from a Jan Aushadhi Kendra (50–90% off)",
      noteHi: "यदि आप जन औषधि केंद्र से जेनेरिक दवाइयां लेते हैं (50–90% बचत)",
    },
    indirectCosts: {
      trips,
      travel,
      lodgingAndFood,
      lostWages,
      total: indirectTotal,
    },
    realOutOfPocket: {
      low: realLow,
      expected: realExpected,
      high: realHigh,
      p90: realP90,
    },
    affordability: {
      status: affordabilityStatus,
      savings,
      shortfallP90: Math.max(0, realP90 - savings),
      shortfallExpected: Math.max(0, realExpected - savings),
    },
    sourceNote:
      "SYNTHETIC indicative dataset. Verify Ayushman PM-JAY eligibility in the official app or hospital help desk.",
  };
}

/**
 * Full "Asli Kharcha" (Real Cost) calculation with quantified, data-derived
 * cost reduction levers computed by re-running the engine on real alternatives.
 */
export function calculateRealCost(input: RealCostInput): RealCostResult | null {
  const core = computeRealCostCore(input);
  if (!core) return null;

  const treatment = (input.treatmentOverride ?? getTreatmentById(input.treatmentId))!;
  const currentHospital = (input.hospitalOverride ?? getHospitalById(input.hospitalId))!;
  const homeTown =
    input.homeTownOverride ?? getHomeTownById(input.homeTownId) ?? getHomeTowns()[0];
  const allHospitals =
    input.allHospitalsOverride && input.allHospitalsOverride.length > 0
      ? input.allHospitalsOverride
      : getAllHospitals();

  const levers: CostReductionLever[] = [];

  // Lever 1: Choosing a PM-JAY empanelled hospital (when currently non-empanelled or higher-cost)
  const empanelledCandidates = allHospitals.filter(
    (h) =>
      h.id !== currentHospital.id &&
      isHospitalPmjayEmpanelled(h) &&
      h.specialties.includes(treatment.specialty)
  );
  if (empanelledCandidates.length > 0 && (!core.pmjayEmpanelled || currentHospital.type === "private")) {
    let bestAlt: { hospitalId: string; name: string; expected: number } | null =
      null;
    for (const h of empanelledCandidates) {
      const alt = computeRealCostCore({
        ...input,
        hospitalId: h.id,
        hospitalOverride: h,
      });
      if (
        alt &&
        (!bestAlt || alt.realOutOfPocket.expected < bestAlt.expected)
      ) {
        bestAlt = {
          hospitalId: h.id,
          name: h.name,
          expected: alt.realOutOfPocket.expected,
        };
      }
    }
    if (bestAlt) {
      const savings = core.realOutOfPocket.expected - bestAlt.expected;
      if (savings >= 250) {
        levers.push({
          id: "lever-empanelled",
          kind: "empanelled_hospital",
          titleEn: `Choosing an empanelled hospital (${bestAlt.name}) could reduce your real cost by about ${formatInrSimple(savings)}`,
          titleHi: `आयुष्मान सूचीबद्ध अस्पताल (${bestAlt.name}) चुनने से आपका असली खर्च लगभग ${formatInrSimple(savings)} कम हो सकता है`,
          savingsInr: savings,
          targetHospitalId: bestAlt.hospitalId,
        });
      }
    }
  }

  // Lever 2: Switching to General Ward room
  if (input.roomType !== "general") {
    const genAlt = computeRealCostCore({ ...input, roomType: "general" });
    if (genAlt) {
      const savings =
        core.realOutOfPocket.expected - genAlt.realOutOfPocket.expected;
      if (savings >= 200) {
        levers.push({
          id: "lever-general-room",
          kind: "general_room",
          titleEn: `Staying in a general ward instead of ${input.roomType} saves about ${formatInrSimple(savings)}`,
          titleHi: `${input.roomType} के बजाय जनरल वार्ड चुनने से लगभग ${formatInrSimple(savings)} की बचत होती है`,
          savingsInr: savings,
          targetRoomType: "general",
        });
      }
    }
  }

  // Lever 3: Choosing a closer hospital offering the required specialty (travel savings)
  const closerCandidates = allHospitals
    .filter(
      (h) =>
        h.id !== currentHospital.id &&
        h.specialties.includes(treatment.specialty)
    )
    .map((h) => ({
      h,
      dist: haversineDistanceKm(homeTown.lat, homeTown.lng, h.lat, h.lng),
    }))
    .filter((x) => x.dist + 5 < core.distanceKm)
    .sort((a, b) => a.dist - b.dist);

  if (closerCandidates.length > 0) {
    const nearest = closerCandidates[0];
    const alt = computeRealCostCore({
      ...input,
      hospitalId: nearest.h.id,
      hospitalOverride: nearest.h,
    });
    if (alt) {
      const travelSaved =
        core.indirectCosts.travel - alt.indirectCosts.travel;
      if (travelSaved >= 150) {
        levers.push({
          id: "lever-closer-hospital",
          kind: "closer_hospital",
          titleEn: `A closer hospital (${nearest.h.name}, ${nearest.dist} km) saves ${formatInrSimple(travelSaved)} in travel`,
          titleHi: `नज़दीकी अस्पताल (${nearest.h.name}, ${nearest.dist} किमी) चुनने से यात्रा में ${formatInrSimple(travelSaved)} बचते हैं`,
          savingsInr: travelSaved,
          targetHospitalId: nearest.h.id,
        });
      }
    }
  }

  // Lever 4: Extra Jan Aushadhi generic upside (50% -> up to 90%)
  const extraGenericUpside =
    core.medicinesSaving.maxGeneric90 - core.medicinesSaving.expected;
  if (extraGenericUpside >= 150) {
    levers.push({
      id: "lever-generics-90",
      kind: "generics_90",
      titleEn: `Full Jan Aushadhi generic switch (up to 90% off medicines) can save an extra ${formatInrSimple(extraGenericUpside)}`,
      titleHi: `जन औषधि केंद्र से 90% तक जेनेरिक दवाइयों से अतिरिक्त ${formatInrSimple(extraGenericUpside)} की बचत संभव है`,
      savingsInr: extraGenericUpside,
    });
  }

  levers.sort((a, b) => b.savingsInr - a.savingsInr);

  return {
    ...core,
    levers,
  };
}
