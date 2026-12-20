/**
 * Transparent, recomputable Quality Index (0–100) for healthcare facilities.
 *
 * Ground rule compliance:
 * - Unknown signals (NULL empanelment, NULL accreditation, NULL services) receive 0 earned points
 *   AND explicitly reduce `confidence` so low-data facilities are never falsely presented as high-confidence.
 */

export interface QualityWeights {
  nabh_verified: number;
  pmjay_quality_verified: number;
  pmjay_empanelled: number;
  emergency_24x7: number;
  icu_nicu: number;
  blood_bank: number;
  ambulance: number;
  diagnostics_ct_mri_lab: number;
  department_breadth: number;
  doctors_per_department: number;
}

export const DEFAULT_QUALITY_WEIGHTS: QualityWeights = {
  nabh_verified: 15,
  pmjay_quality_verified: 10,
  pmjay_empanelled: 10,
  emergency_24x7: 12,
  icu_nicu: 12,
  blood_bank: 8,
  ambulance: 5,
  diagnostics_ct_mri_lab: 10,
  department_breadth: 10,
  doctors_per_department: 8,
};

export interface QualitySignalInput {
  nabhVerified: boolean | null; // null = unknown
  pmjayQualityVerified: boolean | null; // null = unknown
  pmjayEmpanelled: boolean | null; // null = unknown
  emergency24x7: boolean | null;
  emergencySource?: "osm" | "modeled" | "official" | "derived" | null;
  icuAvailable: boolean | null;
  nicuAvailable: boolean | null;
  bloodBankAvailable: boolean | null;
  ambulanceAvailable: boolean | null;
  ctAvailable: boolean | null;
  mriAvailable: boolean | null;
  labAvailable: boolean | null;
  departmentCount: number;
  doctorCount: number;
  servicesSource?: "osm" | "modeled" | "official" | "derived";
}

export interface QualityComponentBreakdown {
  key: keyof QualityWeights;
  earned: number;
  max: number;
  status: "verified" | "official" | "osm" | "derived" | "modeled" | "unknown";
}

export interface QualityComputationResult {
  qualityIndex: number; // 0..100
  confidence: number; // 0..1
  components: QualityComponentBreakdown[];
}

export function computeQualityScore(
  input: QualitySignalInput,
  weights: QualityWeights = DEFAULT_QUALITY_WEIGHTS
): QualityComputationResult {
  const svcStatus = input.servicesSource ?? "modeled";
  const components: QualityComponentBreakdown[] = [];

  // 1. NABH accreditation (strictly verified only)
  components.push({
    key: "nabh_verified",
    earned: input.nabhVerified === true ? weights.nabh_verified : 0,
    max: weights.nabh_verified,
    status: input.nabhVerified === null ? "unknown" : "verified",
  });

  // 2. PM-JAY Quality certification (strictly verified only)
  components.push({
    key: "pmjay_quality_verified",
    earned:
      input.pmjayQualityVerified === true ? weights.pmjay_quality_verified : 0,
    max: weights.pmjay_quality_verified,
    status: input.pmjayQualityVerified === null ? "unknown" : "verified",
  });

  // 3. PM-JAY Empanelment (null = unknown -> 0 points + lower confidence)
  components.push({
    key: "pmjay_empanelled",
    earned: input.pmjayEmpanelled === true ? weights.pmjay_empanelled : 0,
    max: weights.pmjay_empanelled,
    status: input.pmjayEmpanelled === null ? "unknown" : "verified",
  });

  // 4. 24x7 Emergency
  components.push({
    key: "emergency_24x7",
    earned: input.emergency24x7 === true ? weights.emergency_24x7 : 0,
    max: weights.emergency_24x7,
    status:
      input.emergency24x7 === null
        ? "unknown"
        : input.emergencySource ?? svcStatus,
  });

  // 5. ICU / NICU
  const hasCriticalCare =
    input.icuAvailable === true || input.nicuAvailable === true;
  const criticalPartial =
    input.icuAvailable === true && input.nicuAvailable === true
      ? 1
      : hasCriticalCare
      ? 0.75
      : 0;
  components.push({
    key: "icu_nicu",
    earned: Math.round(weights.icu_nicu * criticalPartial * 100) / 100,
    max: weights.icu_nicu,
    status:
      input.icuAvailable === null && input.nicuAvailable === null
        ? "unknown"
        : svcStatus,
  });

  // 6. Blood Bank
  components.push({
    key: "blood_bank",
    earned: input.bloodBankAvailable === true ? weights.blood_bank : 0,
    max: weights.blood_bank,
    status: input.bloodBankAvailable === null ? "unknown" : svcStatus,
  });

  // 7. Ambulance
  components.push({
    key: "ambulance",
    earned: input.ambulanceAvailable === true ? weights.ambulance : 0,
    max: weights.ambulance,
    status: input.ambulanceAvailable === null ? "unknown" : svcStatus,
  });

  // 8. Diagnostics (CT, MRI, Lab)
  const diagScoreShare =
    (input.labAvailable === true ? 0.35 : 0) +
    (input.ctAvailable === true ? 0.35 : 0) +
    (input.mriAvailable === true ? 0.3 : 0);
  components.push({
    key: "diagnostics_ct_mri_lab",
    earned:
      Math.round(weights.diagnostics_ct_mri_lab * diagScoreShare * 100) / 100,
    max: weights.diagnostics_ct_mri_lab,
    status:
      input.labAvailable === null &&
      input.ctAvailable === null &&
      input.mriAvailable === null
        ? "unknown"
        : svcStatus,
  });

  // 9. Department breadth (saturated at 10 departments)
  const deptRatio = Math.min(1, Math.max(0, input.departmentCount) / 10);
  components.push({
    key: "department_breadth",
    earned: Math.round(weights.department_breadth * deptRatio * 100) / 100,
    max: weights.department_breadth,
    status: input.departmentCount > 0 ? "modeled" : "unknown",
  });

  // 10. Doctors per department (saturated at 2.5 docs/dept)
  const docsPerDept =
    input.departmentCount > 0 ? input.doctorCount / input.departmentCount : 0;
  const staffingRatio = Math.min(1, docsPerDept / 2.5);
  components.push({
    key: "doctors_per_department",
    earned:
      Math.round(weights.doctors_per_department * staffingRatio * 100) / 100,
    max: weights.doctors_per_department,
    status: input.doctorCount > 0 ? "modeled" : "unknown",
  });

  const totalMax = components.reduce((acc, c) => acc + c.max, 0) || 100;
  const totalEarned = components.reduce((acc, c) => acc + c.earned, 0);
  const qualityIndex = Math.round((totalEarned / totalMax) * 1000) / 10;

  // Confidence reflects proportion of weighted evidence known & strength of provenance
  let confWeighted = 0;
  for (const c of components) {
    const mult =
      c.status === "verified" || c.status === "official"
        ? 1.0
        : c.status === "osm"
        ? 0.85
        : c.status === "derived"
        ? 0.75
        : c.status === "modeled"
        ? 0.62
        : 0.1;
    confWeighted += (c.max / totalMax) * mult;
  }
  const confidence = Math.round(confWeighted * 100) / 100;

  return { qualityIndex, confidence, components };
}
