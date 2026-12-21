/**
 * City Insights shared types, offline snapshot loader, normalization helpers,
 * and deterministic code-generated takeaways.
 *
 * All metrics carry explicit provenance metadata; NULL PM-JAY / NABH status
 * is never treated as FALSE.
 */

export type ProvenanceKind =
  | "official"
  | "osm"
  | "derived"
  | "modeled"
  | "demo"
  | "hospital_verified"
  | "hospital_reported";

export interface CityStatsRow {
  city_id: string;
  slug: string;
  city_name: string;
  district_id: string;
  district_name: string;
  tier_label: "X" | "Y" | "Z" | string;
  tier_basis: string | null;
  is_state_capital: boolean;
  is_district_hq: boolean;
  lat: number;
  lng: number;
  total_facilities: number;
  medical_college_count: number;
  district_hospital_count: number;
  chc_count: number;
  phc_count: number;
  private_multispecialty_count: number;
  trust_hospital_count: number;
  nursing_home_count: number;
  clinic_count: number;
  diagnostic_center_count: number;
  emergency_count: number;
  icu_count: number;
  dialysis_count: number;
  ct_count: number;
  mri_count: number;
  blood_bank_count: number;
  maternity_count: number;
  pmjay_yes_count: number;
  pmjay_no_count: number;
  pmjay_unknown_count: number;
  avg_quality_index: number | null;
  avg_quality_confidence: number | null;
  total_doctors: number;
  provenance: ProvenanceKind;
}

export interface CitySpecialtyRow {
  city_id: string;
  slug: string;
  city_name: string;
  specialty: string;
  facility_count: number;
  doctor_count: number;
  provenance: ProvenanceKind;
}

export interface CityServiceDistanceRow {
  city_id: string;
  slug: string;
  city_name: string;
  nearest_medical_college_km: number | null;
  nearest_district_hospital_km: number | null;
  nearest_emergency_km: number | null;
  nearest_icu_km: number | null;
  nearest_dialysis_km: number | null;
  nearest_ct_km: number | null;
  nearest_mri_km: number | null;
  nearest_blood_bank_km: number | null;
  nearest_maternity_km: number | null;
  nearest_cath_lab_km: number | null;
  provenance: ProvenanceKind;
}

export interface CityPriceIndexRow {
  city_id: string;
  slug: string;
  city_name: string;
  tier_label: string;
  procedure_id: string;
  procedure_name: string;
  specialty: string;
  hbp_reference: number;
  modeled_low: number;
  modeled_mid: number;
  modeled_high: number;
  facility_sample_count: number;
  provenance: ProvenanceKind;
}

export interface CityCompletenessRow {
  city_id: string;
  slug: string;
  city_name: string;
  tier_label: string;
  tier_basis: string | null;
  total_facilities: number;
  osm_count: number;
  derived_count: number;
  approximate_location_count: number;
  approximate_share_pct: number;
  completeness_level: "high" | "moderate" | "limited" | string;
  limited_map_data: boolean;
  provenance: ProvenanceKind;
}

export interface InsightsSnapshot {
  exportedAt: string;
  sourceNote: string;
  counts: Record<string, number>;
  city_stats: CityStatsRow[];
  city_specialty_coverage: CitySpecialtyRow[];
  city_service_distances: CityServiceDistanceRow[];
  city_price_index: CityPriceIndexRow[];
  city_data_completeness: CityCompletenessRow[];
  districts: Record<string, unknown>[];
}

export interface TakeawayItem {
  id: string;
  kind: "gap" | "comparison" | "data_quality" | "cost";
  citySlug?: string;
  textEn: string;
  textHi: string;
  provenance: ProvenanceKind;
}

export interface CapabilityProfile {
  axis: string;
  axisHi: string;
  [citySlug: string]: string | number;
}

/**
 * Compute normalized percentages (0-100) for a city's facility mix and services.
 */
export function toNormalizedShares(row: CityStatsRow) {
  const denom = Math.max(1, row.total_facilities);
  const pct = (n: number) => Math.round((n / denom) * 1000) / 10;
  return {
    publicHospitalsPct: pct(
      row.medical_college_count +
        row.district_hospital_count +
        row.chc_count +
        row.phc_count
    ),
    privateTrustPct: pct(
      row.private_multispecialty_count +
        row.trust_hospital_count +
        row.nursing_home_count
    ),
    clinicsDiagnosticsPct: pct(row.clinic_count + row.diagnostic_center_count),
    emergencyPct: pct(row.emergency_count),
    icuPct: pct(row.icu_count),
    dialysisPct: pct(row.dialysis_count),
    diagnosticsPct: pct(Math.min(denom, row.ct_count + row.mri_count)),
    bloodBankPct: pct(row.blood_bank_count),
    maternityPct: pct(row.maternity_count),
    pmjayVerifiedYesPct: pct(row.pmjay_yes_count),
    pmjayVerifiedNoPct: pct(row.pmjay_no_count),
    pmjayUnknownPct: pct(row.pmjay_unknown_count),
  };
}

/**
 * Build 6-axis Recharts radar data for compared cities.
 * Axes: Emergency, ICU, Dialysis, Diagnostics (CT/MRI), Maternity, Specialist breadth.
 */
export function buildCapabilityRadarData(
  cities: CityStatsRow[],
  specialtyCountsByCity: Map<string, number>
): CapabilityProfile[] {
  const axes = [
    { key: "emergency", en: "24x7 Emergency", hi: "24x7 इमरजेंसी" },
    { key: "icu", en: "ICU", hi: "आईसीयू (ICU)" },
    { key: "dialysis", en: "Dialysis", hi: "डायलिसिस" },
    { key: "diagnostics", en: "CT / MRI", hi: "सीटी / एमआरआई" },
    { key: "maternity", en: "Maternity", hi: "मातृत्व देखभाल" },
    { key: "specialties", en: "Specialist Breadth", hi: "विशेषज्ञ विविधता" },
  ] as const;

  // Use max across the compared group (with sensible floors) so radar shapes remain informative
  const maxSpec = Math.max(12, ...cities.map((c) => specialtyCountsByCity.get(c.city_id) ?? 0));

  return axes.map((ax) => {
    const entry: CapabilityProfile = { axis: ax.en, axisHi: ax.hi };
    for (const c of cities) {
      const denom = Math.max(1, c.total_facilities);
      let score = 0;
      if (ax.key === "emergency") {
        score = Math.min(100, Math.round((c.emergency_count / denom) * 100));
      } else if (ax.key === "icu") {
        score = Math.min(100, Math.round((c.icu_count / denom) * 100));
      } else if (ax.key === "dialysis") {
        score = Math.min(100, Math.round((c.dialysis_count / denom) * 100));
      } else if (ax.key === "diagnostics") {
        score = Math.min(
          100,
          Math.round(((c.ct_count + c.mri_count) / denom) * 100)
        );
      } else if (ax.key === "maternity") {
        score = Math.min(100, Math.round((c.maternity_count / denom) * 100));
      } else {
        const sc = specialtyCountsByCity.get(c.city_id) ?? 0;
        score = Math.min(100, Math.round((sc / maxSpec) * 100));
      }
      entry[c.slug] = score;
    }
    return entry;
  });
}

/**
 * Deterministic, cautiously-worded Key Takeaways derived strictly from view numbers.
 */
export function generateKeyTakeaways(params: {
  selectedCities: CityStatsRow[];
  distancesByCityId: Map<string, CityServiceDistanceRow>;
  completenessByCityId: Map<string, CityCompletenessRow>;
  priceRows?: CityPriceIndexRow[];
}): TakeawayItem[] {
  const { selectedCities, distancesByCityId, completenessByCityId, priceRows = [] } = params;
  const items: TakeawayItem[] = [];
  if (selectedCities.length === 0) return items;

  // 1. Cath lab / MRI / Medical College distance gaps (> 60 km)
  for (const c of selectedCities) {
    const dist = distancesByCityId.get(c.city_id);
    if (!dist) continue;

    if (dist.nearest_cath_lab_km === null || dist.nearest_cath_lab_km > 60) {
      const kmTxt =
        dist.nearest_cath_lab_km === null
          ? "any recorded facility"
          : `${dist.nearest_cath_lab_km} km`;
      items.push({
        id: `cath-gap-${c.city_id}`,
        kind: "gap",
        citySlug: c.slug,
        provenance: "derived",
        textEn: `No cath lab recorded within 60 km of ${c.city_name} (nearest recorded: ${kmTxt}). Cardiac emergencies may need advance transfer planning.`,
        textHi: `${c.city_name} के 60 किमी के भीतर कोई कैथ लैब रिकॉर्ड नहीं है (निकटतम रिकॉर्ड: ${kmTxt})। हृदय आपातकाल में पहले से रेफरल योजना मददगार हो सकती है।`,
      });
    }

    if (dist.nearest_medical_college_km !== null && dist.nearest_medical_college_km > 50) {
      items.push({
        id: `medcollege-dist-${c.city_id}`,
        kind: "gap",
        citySlug: c.slug,
        provenance: "derived",
        textEn: `Nearest mapped medical college from ${c.city_name} is ~${dist.nearest_medical_college_km} km away (straight-line).`,
        textHi: `${c.city_name} से निकटतम मैप किया गया मेडिकल कॉलेज लगभग ${dist.nearest_medical_college_km} किमी दूर है।`,
      });
    }
  }

  // 2. Facility count & ICU comparison across selected cities
  if (selectedCities.length >= 2) {
    const sortedByFac = [...selectedCities].sort(
      (a, b) => b.total_facilities - a.total_facilities
    );
    const top = sortedByFac[0];
    const bottom = sortedByFac[sortedByFac.length - 1];
    if (top.city_id !== bottom.city_id) {
      items.push({
        id: `facility-spread`,
        kind: "comparison",
        provenance: "osm",
        textEn: `Mapped facilities range from ${top.total_facilities} in ${top.city_name} (${top.icu_count} with ICU recorded) to ${bottom.total_facilities} in ${bottom.city_name} (${bottom.icu_count} with ICU recorded). Counts reflect mapped records, not bed capacity.`,
        textHi: `मैप की गई सुविधाएं ${top.city_name} में ${top.total_facilities} (ICU रिकॉर्ड: ${top.icu_count}) से लेकर ${bottom.city_name} में ${bottom.total_facilities} (ICU रिकॉर्ड: ${bottom.icu_count}) तक हैं। गिनती केवल मैप किए गए रिकॉर्ड दर्शाती है, बेड क्षमता नहीं।`,
      });
    }
  }

  // 3. PM-JAY Unknown share honesty note
  const totalFacilitiesSum = selectedCities.reduce((s, c) => s + c.total_facilities, 0);
  const totalUnknownPmjay = selectedCities.reduce((s, c) => s + c.pmjay_unknown_count, 0);
  if (totalFacilitiesSum > 0 && totalUnknownPmjay > 0) {
    const unknownPct = Math.round((totalUnknownPmjay / totalFacilitiesSum) * 100);
    items.push({
      id: `pmjay-unknown-note`,
      kind: "data_quality",
      provenance: "derived",
      textEn: `PM-JAY empanelment status is unverified ("Unknown", kept distinct from "No") for ${totalUnknownPmjay} of ${totalFacilitiesSum} mapped facilities (${unknownPct}%) across the selected cities.`,
      textHi: `चयनित शहरों की ${totalFacilitiesSum} में से ${totalUnknownPmjay} (${unknownPct}%) सुविधाओं की PM-JAY स्थिति अभी असत्यापित ("अज्ञात") है — इसे "नहीं" नहीं माना गया है।`,
    });
  }

  // 4. Limited map data notice
  const limitedCities = selectedCities.filter(
    (c) => completenessByCityId.get(c.city_id)?.limited_map_data
  );
  if (limitedCities.length > 0) {
    const names = limitedCities.map((c) => c.city_name).join(", ");
    items.push({
      id: `limited-map-data`,
      kind: "data_quality",
      provenance: "derived",
      textEn: `Limited map data noted for: ${names}. Smaller towns may have facilities not yet mapped in OpenStreetMap.`,
      textHi: `इन शहरों के लिए मैप डेटा सीमित है: ${names}। छोटे कस्बों में कुछ अस्पताल OpenStreetMap पर अभी दर्ज न हों, यह संभव है।`,
    });
  }

  // 5. Modeled price vs HBP note if present
  if (priceRows.length > 0) {
    const sample = priceRows[0];
    if (sample.hbp_reference > 0) {
      const diffPct = Math.round(
        ((sample.modeled_mid - sample.hbp_reference) / sample.hbp_reference) * 100
      );
      items.push({
        id: `price-vs-hbp-${sample.procedure_id}`,
        kind: "cost",
        provenance: "modeled",
        textEn: `For ${sample.procedure_name} in ${sample.city_name}, modeled mid cost (₹${sample.modeled_mid.toLocaleString("en-IN")}) sits ${diffPct >= 0 ? `${diffPct}% above` : `${Math.abs(diffPct)}% below`} the HBP reference rate (₹${sample.hbp_reference.toLocaleString("en-IN")}).`,
        textHi: `${sample.city_name} में ${sample.procedure_name} की अनुमानित (मॉडल) मध्य लागत (₹${sample.modeled_mid.toLocaleString("en-IN")}) HBP संदर्भ दर (₹${sample.hbp_reference.toLocaleString("en-IN")}) से लगभग ${Math.abs(diffPct)}% ${diffPct >= 0 ? "अधिक" : "कम"} है।`,
      });
    }
  }

  return items;
}

/**
 * Find similar cities to a target city (excluding itself) for quick 1-click comparison.
 */
export function findSimilarCities(
  target: CityStatsRow,
  allCities: CityStatsRow[],
  limit = 4
): CityStatsRow[] {
  return [...allCities]
    .filter((c) => c.city_id !== target.city_id && c.total_facilities > 0)
    .sort((a, b) => {
      const tierPenaltyA = a.tier_label === target.tier_label ? 0 : 50;
      const tierPenaltyB = b.tier_label === target.tier_label ? 0 : 50;
      const countDiffA = Math.abs(a.total_facilities - target.total_facilities);
      const countDiffB = Math.abs(b.total_facilities - target.total_facilities);
      const qualDiffA = Math.abs((a.avg_quality_index ?? 50) - (target.avg_quality_index ?? 50));
      const qualDiffB = Math.abs((b.avg_quality_index ?? 50) - (target.avg_quality_index ?? 50));
      return tierPenaltyA + countDiffA + qualDiffA * 0.4 - (tierPenaltyB + countDiffB + qualDiffB * 0.4);
    })
    .slice(0, limit);
}

/**
 * Build CSV string for compared cities export.
 */
export function buildCityComparisonCsv(
  cities: CityStatsRow[],
  completenessMap: Map<string, CityCompletenessRow>,
  distancesMap: Map<string, CityServiceDistanceRow>
): string {
  const headers = [
    "City",
    "District",
    "HBP Tier",
    "Total Mapped Facilities",
    "Medical Colleges",
    "District Hospitals",
    "CHCs",
    "PHCs",
    "Private Multispecialty",
    "Trust Hospitals",
    "Nursing Homes",
    "24x7 Emergency",
    "ICU",
    "Dialysis",
    "CT",
    "MRI",
    "Blood Bank",
    "Maternity",
    "PM-JAY Verified Yes",
    "PM-JAY Verified No",
    "PM-JAY Unknown",
    "Avg Modeled Quality Index",
    "Demo Doctors",
    "Nearest Medical College (km)",
    "Nearest Cath Lab (km)",
    "Map Completeness",
    "Approx Location Share (%)",
  ];

  const rows = cities.map((c) => {
    const comp = completenessMap.get(c.city_id);
    const dist = distancesMap.get(c.city_id);
    return [
      c.city_name,
      c.district_name,
      c.tier_label,
      c.total_facilities,
      c.medical_college_count,
      c.district_hospital_count,
      c.chc_count,
      c.phc_count,
      c.private_multispecialty_count,
      c.trust_hospital_count,
      c.nursing_home_count,
      c.emergency_count,
      c.icu_count,
      c.dialysis_count,
      c.ct_count,
      c.mri_count,
      c.blood_bank_count,
      c.maternity_count,
      c.pmjay_yes_count,
      c.pmjay_no_count,
      c.pmjay_unknown_count,
      c.avg_quality_index ?? "",
      c.total_doctors,
      dist?.nearest_medical_college_km ?? "",
      dist?.nearest_cath_lab_km ?? "",
      comp?.completeness_level ?? "",
      comp?.approximate_share_pct ?? "",
    ]
      .map((val) => `"${String(val).replace(/"/g, '""')}"`)
      .join(",");
  });

  return [headers.join(","), ...rows].join("\n");
}
