import type { Hospital, Treatment } from "./types";
import type { Lang } from "./i18n";
import { PARTNER_BOOST_POINTS } from "./business";

export interface PreferenceSliders {
  lowCost: number; // 0-5
  nearby: number; // 0-5
  quality: number; // 0-5
  facilities: number; // 0-5
}

export const DEFAULT_PREFERENCES: PreferenceSliders = {
  lowCost: 4,
  nearby: 3,
  quality: 3,
  facilities: 3,
};

export interface CompareCandidate {
  hospital: Hospital;
  distanceKm: number;
  estimatedCost: number;
  costLow: number;
  costHigh: number;
  itemized: {
    consultation: number;
    diagnostics: number;
    procedure: number;
    medicines: number;
    followUp: number;
  };
  realOutOfPocket?: number;
  realOutOfPocketLow?: number;
  realOutOfPocketHigh?: number;
  schemeCoverage?: number;
  travelCost?: number;
  pmjayEmpanelled?: boolean;
}

export interface NormalizedCriteria {
  cost: number; // 0-1 (lower cost -> 1)
  distance: number; // 0-1 (shorter distance -> 1)
  rating: number; // 0-1
  facilitiesMatch: number; // 0-1
  emergency: number; // 0 or 1
  specialty: number; // 0 or 1
}

export interface CriterionContributions {
  cost: number;
  distance: number;
  rating: number;
  facilitiesMatch: number;
  emergency: number;
  specialty: number;
}

export interface FacilityCheck {
  label: string;
  available: boolean;
}

export interface RankedHospital {
  candidate: CompareCandidate;
  rank: number;
  totalScore: number; // 0-100
  normalized: NormalizedCriteria;
  contributions: CriterionContributions;
  facilityChecks: FacilityCheck[];
  matchedFacilities: string[];
  missingFacilities: string[];
  hasSpecialty: boolean;
  /** Points added because the hospital is a trusted partner. Always shown on screen. */
  partnerBonus: number;
  badges: {
    bestValue: boolean;
    lowestCost: boolean;
    nearest: boolean;
  };
  explanation: {
    en: string;
    hi: string;
  };
}

export interface RecommendationWeights {
  cost: number;
  distance: number;
  rating: number;
  facilitiesMatch: number;
  emergency: number;
  specialty: number;
}

/**
 * Canonical facility requirements by medical specialty so facility matching
 * reflects clinical needs of the chosen treatment.
 */
const SPECIALTY_REQUIRED_FACILITIES: Record<string, string[]> = {
  Cardiology: ["24x7 Emergency", "ICU", "Cath Lab", "Blood Bank"],
  Orthopedics: ["ICU", "Modular OT", "MRI / CT Scan", "Physiotherapy"],
  "Gynecology & Obstetrics": ["Labour Room", "NICU", "Blood Bank", "24x7 Emergency"],
  "General Surgery": ["ICU", "Blood Bank", "24x7 Emergency", "Pharmacy"],
  Ophthalmology: ["Phaco Laser OT", "Pharmacy", "PM-JAY Desk"],
  Neurology: ["24x7 Emergency", "ICU", "MRI / CT Scan", "Blood Bank"],
  Nephrology: ["Dialysis Unit", "ICU", "Pathology Lab", "Pharmacy"],
  Urology: ["Lithotripsy Suite", "ICU", "Pathology Lab", "Pharmacy"],
  Pediatrics: ["NICU", "24x7 Emergency", "Blood Bank", "Pharmacy"],
  "Radiology & Diagnostics": ["MRI / CT Scan", "Pathology Lab", "Pharmacy"],
  ENT: ["Pathology Lab", "Pharmacy", "PM-JAY Desk"],
  Dental: ["Pharmacy", "PM-JAY Desk"],
  "General Medicine": ["24x7 Emergency", "Pathology Lab", "Pharmacy", "Blood Bank"],
};

const FACILITY_ALIASES: Record<string, string[]> = {
  Pharmacy: ["Pharmacy", "24x7 Pharmacy", "Jan Aushadhi Store", "Optical Pharmacy"],
  ICU: ["ICU", "Cardiac ICU"],
  "MRI / CT Scan": ["MRI / CT Scan", "X-Ray & Ultrasound", "Digital X-Ray"],
  "Pathology Lab": ["Pathology Lab", "Ultrasound", "Echo & TMT"],
  "Modular OT": ["Modular OT", "Phaco Laser OT"],
  "Labour Room": ["Labour Room", "NICU"],
};

export function getRequiredFacilitiesForTreatment(treatment: Treatment): string[] {
  return (
    SPECIALTY_REQUIRED_FACILITIES[treatment.specialty] ?? [
      "24x7 Emergency",
      "Pathology Lab",
      "Pharmacy",
    ]
  );
}

export function hospitalHasFacility(hospital: Hospital, required: string): boolean {
  const accepted = FACILITY_ALIASES[required] ?? [required];
  return hospital.facilities.some((hf) =>
    accepted.some((a) => hf.toLowerCase() === a.toLowerCase())
  );
}

/**
 * Converts 0-5 user preference sliders into normalized criterion weights summing to 1.0.
 */
export function computeNormalizedWeights(
  prefs: PreferenceSliders
): RecommendationWeights {
  const c = Math.max(0, prefs.lowCost);
  const d = Math.max(0, prefs.nearby);
  const q = Math.max(0, prefs.quality);
  const f = Math.max(0, prefs.facilities);
  const total = c + d + q + f;

  const wCost = total === 0 ? 0.25 : c / total;
  const wDist = total === 0 ? 0.25 : d / total;
  const wQual = total === 0 ? 0.25 : q / total;
  const wFac = total === 0 ? 0.25 : f / total;

  return {
    cost: wCost,
    distance: wDist,
    rating: wQual * 0.7,
    specialty: wQual * 0.3,
    facilitiesMatch: wFac * 0.7,
    emergency: wFac * 0.3,
  };
}

function minMaxNormalize(
  value: number,
  min: number,
  max: number,
  lowerIsBetter: boolean
): number {
  if (Math.abs(max - min) < 1e-9) return 1.0;
  const raw = lowerIsBetter
    ? (max - value) / (max - min)
    : (value - min) / (max - min);
  return Math.max(0, Math.min(1, raw));
}

function formatInrPlain(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

function getEffectiveCost(c: CompareCandidate, useRealCost: boolean): number {
  return useRealCost && c.realOutOfPocket !== undefined
    ? c.realOutOfPocket
    : c.estimatedCost;
}

function buildTopExplanation(
  top: RankedHospital,
  all: RankedHospital[],
  useRealCost: boolean
): { en: string; hi: string } {
  const maxCost = Math.max(
    ...all.map((r) => getEffectiveCost(r.candidate, useRealCost))
  );
  const maxDist = Math.max(...all.map((r) => r.candidate.distanceKm));

  const topCost = getEffectiveCost(top.candidate, useRealCost);
  const savings = Math.round(maxCost - topCost);
  const distGain = Math.round((maxDist - top.candidate.distanceKm) * 10) / 10;

  const enParts: string[] = [];
  const hiParts: string[] = [];

  if (savings >= 200) {
    if (useRealCost && (top.candidate.schemeCoverage ?? 0) > 0) {
      enParts.push(
        `saves about ${formatInrPlain(savings)} in real out-of-pocket cost (with ~${formatInrPlain(top.candidate.schemeCoverage ?? 0)} PM-JAY cover)`
      );
      hiParts.push(
        `असली जेब खर्च में लगभग ${formatInrPlain(savings)} की बचत करता है (~${formatInrPlain(top.candidate.schemeCoverage ?? 0)} आयुष्मान कवर सहित)`
      );
    } else if (useRealCost) {
      enParts.push(
        `saves about ${formatInrPlain(savings)} in real out-of-pocket cost compared with the highest-cost option`
      );
      hiParts.push(
        `सबसे महंगे विकल्प की तुलना में असली जेब खर्च में लगभग ${formatInrPlain(savings)} की बचत करता है`
      );
    } else {
      enParts.push(
        `saves about ${formatInrPlain(savings)} compared with the highest-cost option`
      );
      hiParts.push(
        `सबसे महंगे विकल्प की तुलना में लगभग ${formatInrPlain(savings)} की बचत करता है`
      );
    }
  } else if (useRealCost && (top.candidate.schemeCoverage ?? 0) > 0) {
    enParts.push(
      `offers ~${formatInrPlain(top.candidate.schemeCoverage ?? 0)} PM-JAY scheme cover`
    );
    hiParts.push(
      `~${formatInrPlain(top.candidate.schemeCoverage ?? 0)} का आयुष्मान कवर उपलब्ध कराता है`
    );
  }

  if (distGain >= 0.3) {
    enParts.push(`is ${distGain} km nearer`);
    hiParts.push(`${distGain} किमी अधिक नज़दीक है`);
  }

  if (top.matchedFacilities.length > 0) {
    const sample = top.matchedFacilities.slice(0, 2).join(" & ");
    enParts.push(`offers ${sample}`);
    hiParts.push(`इसमें ${sample} उपलब्ध है`);
  }

  if (enParts.length === 0) {
    enParts.push(
      `holds a ${top.candidate.hospital.rating.toFixed(1)}★ rating with balanced cost and distance`
    );
    hiParts.push(
      `${top.candidate.hospital.rating.toFixed(1)}★ रेटिंग के साथ लागत और दूरी का सबसे संतुलित विकल्प है`
    );
  }

  const joinSentence = (parts: string[], cap: boolean) => {
    const joined =
      parts.length === 1
        ? parts[0]
        : `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
    const text = cap ? joined.charAt(0).toUpperCase() + joined.slice(1) : joined;
    return `${text}.`;
  };

  const joinHi = (parts: string[]) => `${parts.join(", और ")}।`;

  const hasUnknownTrust =
    top.candidate.hospital.pmjayStatus === null ||
    top.candidate.hospital.nabhStatus === null ||
    (top.candidate.hospital.servicesUnknown?.length ?? 0) > 0;

  const unknownSuffixEn = hasUnknownTrust
    ? " Note: unverified accreditation/PM-JAY/service fields remain marked unknown — confirm at the hospital desk."
    : "";
  const unknownSuffixHi = hasUnknownTrust
    ? " नोट: असत्यापित मान्यता/PM-JAY/सेवाएं 'अज्ञात' चिह्नित हैं — कृपया अस्पताल डेस्क से पुष्टि करें।"
    : "";

  return {
    en: joinSentence(enParts, true) + unknownSuffixEn,
    hi: joinHi(hiParts) + unknownSuffixHi,
  };
}

function buildTradeOffExplanation(
  item: RankedHospital,
  top: RankedHospital,
  useRealCost: boolean
): { en: string; hi: string } {
  const costDiff =
    getEffectiveCost(item.candidate, useRealCost) -
    getEffectiveCost(top.candidate, useRealCost);
  const distDiff =
    Math.round((item.candidate.distanceKm - top.candidate.distanceKm) * 10) / 10;
  const ratingDiff =
    Math.round(
      (item.candidate.hospital.rating - top.candidate.hospital.rating) * 10
    ) / 10;

  const prosEn: string[] = [];
  const consEn: string[] = [];
  const prosHi: string[] = [];
  const consHi: string[] = [];

  if (costDiff <= -200) {
    prosEn.push(`${formatInrPlain(Math.abs(costDiff))} lower cost`);
    prosHi.push(`${formatInrPlain(Math.abs(costDiff))} कम खर्च`);
  } else if (costDiff >= 200) {
    consEn.push(`costs ${formatInrPlain(costDiff)} more`);
    consHi.push(`${formatInrPlain(costDiff)} अधिक महंगा है`);
  }

  if (distDiff <= -0.3) {
    prosEn.push(`${Math.abs(distDiff)} km closer`);
    prosHi.push(`${Math.abs(distDiff)} किमी अधिक पास`);
  } else if (distDiff >= 0.3) {
    consEn.push(`${distDiff} km farther`);
    consHi.push(`${distDiff} किमी अधिक दूर`);
  }

  if (ratingDiff >= 0.2) {
    prosEn.push(`${ratingDiff.toFixed(1)}★ higher rating`);
    prosHi.push(`${ratingDiff.toFixed(1)}★ बेहतर रेटिंग`);
  } else if (ratingDiff <= -0.2) {
    consEn.push(`${Math.abs(ratingDiff).toFixed(1)}★ lower rating`);
    consHi.push(`${Math.abs(ratingDiff).toFixed(1)}★ कम रेटिंग`);
  }

  if (item.missingFacilities.length > 0) {
    const missing = item.missingFacilities[0];
    consEn.push(`missing ${missing}`);
    consHi.push(`${missing} उपलब्ध नहीं`);
  } else if (
    item.matchedFacilities.length > top.matchedFacilities.length
  ) {
    prosEn.push(`stronger facility match (${item.matchedFacilities.length})`);
    prosHi.push(`अधिक सुविधाएं (${item.matchedFacilities.length})`);
  }

  if (prosEn.length === 0 && consEn.length === 0) {
    return {
      en: "Very close overall trade-off compared with the top recommendation.",
      hi: "शीर्ष अनुशंसा की तुलना में लगभग समान विकल्प।",
    };
  }

  const en =
    prosEn.length > 0 && consEn.length > 0
      ? `${prosEn.join(", ")}, but ${consEn.join(" and ")}.`
      : prosEn.length > 0
      ? `${prosEn.join(", ")}.`
      : `Trade-off: ${consEn.join(" and ")}.`;

  const hi =
    prosHi.length > 0 && consHi.length > 0
      ? `${prosHi.join(", ")}, लेकिन ${consHi.join(" और ")}।`
      : prosHi.length > 0
      ? `${prosHi.join(", ")}।`
      : `मुख्य अंतर: ${consHi.join(" और ")}।`;

  return {
    en: en.charAt(0).toUpperCase() + en.slice(1),
    hi,
  };
}

/**
 * Pure multi-criteria ranking & explainable recommendation engine.
 */
export function rankHospitals(
  candidates: CompareCandidate[],
  treatment: Treatment,
  preferences: PreferenceSliders = DEFAULT_PREFERENCES,
  options?: { useRealCost?: boolean; trustedIds?: ReadonlySet<string> }
): RankedHospital[] {
  if (candidates.length === 0) return [];

  const useRealCost =
    options?.useRealCost ??
    candidates.some((c) => c.realOutOfPocket !== undefined);

  const weights = computeNormalizedWeights(preferences);
  const requiredFacilities = getRequiredFacilitiesForTreatment(treatment);

  const costs = candidates.map((c) => getEffectiveCost(c, useRealCost));
  const dists = candidates.map((c) => c.distanceKm);
  const ratings = candidates.map((c) => c.hospital.rating);

  const minCost = Math.min(...costs);
  const maxCost = Math.max(...costs);
  const minDist = Math.min(...dists);
  const maxDist = Math.max(...dists);
  const minRating = Math.min(...ratings);
  const maxRating = Math.max(...ratings);

  const scored: RankedHospital[] = candidates.map((candidate) => {
    const effectiveCost = getEffectiveCost(candidate, useRealCost);
    const facilityChecks: FacilityCheck[] = requiredFacilities.map((req) => ({
      label: req,
      available: hospitalHasFacility(candidate.hospital, req),
    }));
    const matchedFacilities = facilityChecks
      .filter((f) => f.available)
      .map((f) => f.label);
    const missingFacilities = facilityChecks
      .filter((f) => !f.available)
      .map((f) => f.label);

    const hasSpecialty = candidate.hospital.specialties.some(
      (s) => s.toLowerCase() === treatment.specialty.toLowerCase()
    );

    const normalized: NormalizedCriteria = {
      cost: minMaxNormalize(effectiveCost, minCost, maxCost, true),
      distance: minMaxNormalize(candidate.distanceKm, minDist, maxDist, true),
      rating: minMaxNormalize(
        candidate.hospital.rating,
        minRating,
        maxRating,
        false
      ),
      facilitiesMatch:
        requiredFacilities.length === 0
          ? 1
          : matchedFacilities.length / requiredFacilities.length,
      emergency: candidate.hospital.hasEmergency ? 1 : 0,
      specialty: hasSpecialty ? 1 : 0,
    };

    const contributions: CriterionContributions = {
      cost: Math.round(normalized.cost * weights.cost * 1000) / 10,
      distance: Math.round(normalized.distance * weights.distance * 1000) / 10,
      rating: Math.round(normalized.rating * weights.rating * 1000) / 10,
      facilitiesMatch:
        Math.round(normalized.facilitiesMatch * weights.facilitiesMatch * 1000) /
        10,
      emergency:
        Math.round(normalized.emergency * weights.emergency * 1000) / 10,
      specialty:
        Math.round(normalized.specialty * weights.specialty * 1000) / 10,
    };

    const weightedSum =
      normalized.cost * weights.cost +
      normalized.distance * weights.distance +
      normalized.rating * weights.rating +
      normalized.facilitiesMatch * weights.facilitiesMatch +
      normalized.emergency * weights.emergency +
      normalized.specialty * weights.specialty;

    // Only a partner that has the right department gets the small boost.
    const partnerBonus = hasSpecialty && options?.trustedIds?.has(candidate.hospital.id) ? PARTNER_BOOST_POINTS : 0;
    const totalScore = Math.min(100, Math.round(weightedSum * 1000 + partnerBonus * 10) / 10);

    return {
      candidate,
      rank: 0,
      totalScore,
      normalized,
      contributions,
      facilityChecks,
      matchedFacilities,
      missingFacilities,
      hasSpecialty,
      partnerBonus,
      badges: {
        bestValue: false,
        lowestCost: effectiveCost === minCost,
        nearest: candidate.distanceKm === minDist,
      },
      explanation: { en: "", hi: "" },
    };
  });

  // Sort descending by totalScore (tie-break: lower cost, then closer distance)
  scored.sort(
    (a, b) =>
      b.totalScore - a.totalScore ||
      getEffectiveCost(a.candidate, useRealCost) -
        getEffectiveCost(b.candidate, useRealCost) ||
      a.candidate.distanceKm - b.candidate.distanceKm
  );

  scored.forEach((item, idx) => {
    item.rank = idx + 1;
    if (idx === 0) {
      item.badges.bestValue = true;
    }
  });

  const top = scored[0];
  top.explanation = buildTopExplanation(top, scored, useRealCost);
  for (let i = 1; i < scored.length; i++) {
    scored[i].explanation = buildTradeOffExplanation(
      scored[i],
      top,
      useRealCost
    );
  }

  return scored;
}

/**
 * Helper to localize an explanation for the active UI language.
 */
export function pickExplanation(
  item: RankedHospital,
  lang: Lang
): string {
  return lang === "hi" ? item.explanation.hi : item.explanation.en;
}
