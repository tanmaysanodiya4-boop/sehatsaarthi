/**
 * Deterministic seeded PRNG + Modeled Facility Procedure Pricing helpers.
 * Used identically across Stage C seeding, Stage D5 Admin recompute, and unit tests.
 */

export function hashStringToSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface MultiplierBand {
  low: number;
  high: number;
  rationale: string;
}

export const DEFAULT_FACILITY_MULTIPLIERS: Record<string, MultiplierBand> = {
  phc: {
    low: 0.12,
    high: 0.25,
    rationale: "Public primary health centre heavily subsidized / near-free receipt.",
  },
  chc: {
    low: 0.18,
    high: 0.35,
    rationale: "Community Health Centre public secondary care subsidized rates.",
  },
  district_hospital: {
    low: 0.22,
    high: 0.45,
    rationale: "Government District / Civil Hospital nominal state tariff & supplies.",
  },
  medical_college: {
    low: 0.32,
    high: 0.65,
    rationale: "Tertiary medical college (mix of free/subsidized govt & nominal private colleges).",
  },
  trust_hospital: {
    low: 0.68,
    high: 0.92,
    rationale: "Charitable trust hospitals price 15–30% below corporate/private rates.",
  },
  clinic: {
    low: 0.72,
    high: 1.05,
    rationale: "Outpatient clinics with low infrastructure overhead.",
  },
  diagnostic_center: {
    low: 0.75,
    high: 1.1,
    rationale: "Standalone pathology & imaging diagnostic centres.",
  },
  nursing_home: {
    low: 0.85,
    high: 1.2,
    rationale: "Smaller private inpatient nursing homes in Tier 2/3 towns.",
  },
  private_multispecialty: {
    low: 1.1,
    high: 1.55,
    rationale: "Private multispecialty hospitals reflecting specialist, room, and equipment overheads.",
  },
};

export const DEFAULT_ROOM_MULTIPLIERS: Record<string, MultiplierBand> = {
  general: {
    low: 0.9,
    high: 1.05,
    rationale: "Standard multi-bed general ward.",
  },
  "semi-private": {
    low: 1.18,
    high: 1.38,
    rationale: "Twin-sharing room surcharge over general ward.",
  },
  private: {
    low: 1.48,
    high: 1.85,
    rationale: "Single private room surcharge and higher nursing charges.",
  },
};

export interface ComputeProcedurePriceInput {
  hbpTierRate: number;
  hbpProvenance: "official" | "modeled";
  facilityType: string;
  roomType: "general" | "semi-private" | "private";
  stayDays: number;
  facilityNoiseFactor?: number; // e.g. 0.93..1.07 deterministic facility effect
  facilityMultipliers?: Record<string, MultiplierBand>;
  roomMultipliers?: Record<string, MultiplierBand>;
  consultationPct?: number;
  diagnosticsPct?: number;
}

export interface ComputedProcedurePrice {
  priceLow: number;
  priceMid: number;
  priceHigh: number;
  consultationFee: number;
  diagnosticsFee: number;
  hbpReference: number;
  basis: {
    hbpTierRate: number;
    hbpProvenance: "official" | "modeled";
    facilityMultiplierLow: number;
    facilityMultiplierHigh: number;
    roomMultiplierLow: number;
    roomMultiplierHigh: number;
    stayDays: number;
    note: string;
  };
}

export function computeProcedurePrice(
  input: ComputeProcedurePriceInput
): ComputedProcedurePrice {
  const fMap = input.facilityMultipliers ?? DEFAULT_FACILITY_MULTIPLIERS;
  const rMap = input.roomMultipliers ?? DEFAULT_ROOM_MULTIPLIERS;

  const fBand = fMap[input.facilityType] ?? fMap.private_multispecialty;
  const rBand = rMap[input.roomType] ?? rMap.general;
  const noise = input.facilityNoiseFactor ?? 1.0;

  // Room premium grows modestly with stay length vs flat OPD
  const effectiveRoomLow =
    input.stayDays <= 0 ? 1.0 : 1 + (rBand.low - 1) * Math.min(1.25, 0.7 + input.stayDays * 0.08);
  const effectiveRoomHigh =
    input.stayDays <= 0 ? 1.0 : 1 + (rBand.high - 1) * Math.min(1.25, 0.7 + input.stayDays * 0.08);

  const rawLow = Math.round((input.hbpTierRate * fBand.low * effectiveRoomLow * noise) / 50) * 50;
  const rawHigh = Math.round((input.hbpTierRate * fBand.high * effectiveRoomHigh * noise) / 50) * 50;
  const priceLow = Math.max(100, rawLow);
  const priceHigh = Math.max(priceLow + 100, rawHigh);
  const priceMid = Math.round((priceLow + priceHigh) / 2 / 50) * 50;

  const cShare = Math.min(0.65, (input.consultationPct ?? 10) / 100);
  const dShare = Math.min(0.75, (input.diagnosticsPct ?? 15) / 100);

  return {
    priceLow,
    priceMid,
    priceHigh,
    consultationFee: Math.round((priceMid * cShare) / 50) * 50,
    diagnosticsFee: Math.round((priceMid * dShare) / 50) * 50,
    hbpReference: Math.round(input.hbpTierRate),
    basis: {
      hbpTierRate: input.hbpTierRate,
      hbpProvenance: input.hbpProvenance,
      facilityMultiplierLow: fBand.low,
      facilityMultiplierHigh: fBand.high,
      roomMultiplierLow: Number(effectiveRoomLow.toFixed(3)),
      roomMultiplierHigh: Number(effectiveRoomHigh.toFixed(3)),
      stayDays: input.stayDays,
      note:
        input.hbpProvenance === "official"
          ? "Modeled from official HBP rate x facility & room assumptions (not a hospital quote)."
          : "Modeled from illustrative HBP reference x facility & room assumptions (official HBP pending).",
    },
  };
}
