/**
 * Core domain TypeScript types for SehatSaarthi.
 */

export type City = "Bhopal" | "Indore" | "Jabalpur";
export type CityTier = "Tier 2" | "Tier 3";
export type HospitalType = "government" | "private" | "trust";
export type RoomType = "general" | "semi-private" | "private";

export interface Hospital {
  id: string;
  name: string;
  city: City;
  tier: CityTier;
  type: HospitalType;
  lat: number;
  lng: number;
  specialties: string[];
  facilities: string[];
  rating: number;
  beds: number;
  hasEmergency: boolean;
  phone: string;
  costFactor: number;
  /** SYNTHETIC: representative PM-JAY empanelment flag for demo simulation. */
  pmjayEmpanelled?: boolean;
  // Data Trust Layer (Stage A-D) additive metadata:
  cityName?: string;
  districtId?: string;
  districtName?: string;
  facilityTypeRaw?: string;
  careLevel?: number;
  qualityIndex?: number;
  qualityConfidence?: number;
  demoRating?: number | null;
  demoRatingCount?: number | null;
  provenance?:
    | "official"
    | "osm"
    | "derived"
    | "modeled"
    | "demo"
    | "hospital_verified"
    | "hospital_reported";
  confidence?: number;
  locationApproximate?: boolean;
  pmjayStatus?: boolean | null;
  nabhStatus?: string | null;
  servicesAvailable?: string[];
  servicesUnknown?: string[];
  website?: string | null;
  address?: string | null;
  operator?: string | null;
  erStatus?: "open" | "busy" | "diverted" | null;
  icuBedsFree?: number | null;
  generalBedsFree?: number | null;
  availabilityUpdatedAt?: string | null;
  hospitalReportedOverrides?: Array<{
    procedureId: string;
    roomType: string;
    priceLow: number;
    priceHigh: number;
    deviationFlag: boolean;
  }>;
}

export interface HomeTown {
  id: string;
  name: string;
  district: City;
  kind: "city" | "town" | "village";
  lat: number;
  lng: number;
}

export interface TreatmentBreakdown {
  consultation: number;
  diagnostics: number;
  procedure: number;
  medicines: number;
  followUp: number;
}

export type TreatmentCategory =
  | "consultation"
  | "diagnostic"
  | "procedure"
  | "inpatient"
  | "course";

export interface Treatment {
  id: string;
  name: string;
  specialty: string;
  category?: TreatmentCategory;
  sensitive?: boolean;
  basePrice: number;
  breakdown: TreatmentBreakdown;
  typicalStayDays: number;
  /** SYNTHETIC: whether procedure is covered under inpatient scheme packages. */
  pmjayCovered?: boolean;
  /** SYNTHETIC: share (0-1) of total bill eligible for inpatient package coverage. */
  coveredShare?: number;
  provenance?: "official" | "osm" | "derived" | "modeled" | "demo";
  hbpProcedureCodes?: string[];
  isCore20?: boolean;
}

export interface DoctorListing {
  doctorId: string;
  displayName: string;
  gender: "Female" | "Male" | string;
  specialty: string;
  qualification: string;
  experienceYears: number;
  languages: string[];
  consultationFee: number;
  feeMin: number;
  feeMax: number;
  role: string;
  opdSchedule: string;
  availableDays: string[];
  isDemo: boolean;
  provenance: string;
  facilityId: string;
  facilityName: string;
  facilityType: HospitalType;
  facilityTypeRaw?: string;
  cityName: string;
  districtName?: string;
  lat: number;
  lng: number;
  distanceKm: number;
  approxRoadKm: number;
  estimatedMinutes: number;
  hasPortal?: boolean;
}

/** Lightweight paginated row contract for GET /api/doctors */
export interface DoctorListItem {
  doctorId: string;
  displayName: string;
  gender: string;
  specialty: string;
  qualification: string;
  languages: string[];
  consultationFee: number;
  feeMin: number;
  feeMax: number;
  role: string;
  opdSchedule: string;
  isDemo: boolean;
  provenance: string;
  facilityId: string;
  facilityName: string;
  facilityType: HospitalType;
  cityName: string;
  distanceKm: number;
}

export interface CostFactors {
  cityFactors: Record<City, number>;
  tierFactors: Record<CityTier, number>;
  hospitalTypeFactors: Record<HospitalType, number>;
  roomFactors: Record<RoomType, number>;
  variancePercent: number;
  sourceNote: string;
}

export type HealthCategory =
  | "Heart"
  | "Diabetes & Hormones"
  | "Infections"
  | "Lungs"
  | "Bones & Joints"
  | "Women's Health"
  | "Mental Health"
  | "Skin & Eyes"
  | "Digestion"
  | "Kidney & Urinary"
  | "Brain & Sleep";

export interface BilingualText {
  en: string;
  hi: string;
}

export interface BilingualList {
  en: string[];
  hi: string[];
}

export interface HealthCondition {
  slug: string;
  name: BilingualText;
  category: HealthCategory;
  specialty: string;
  commonInIndia?: boolean;
  summary: BilingualText;
  overview: BilingualText;
  symptoms: BilingualList;
  causes: BilingualList;
  treatmentApproaches: BilingualList;
  whenToSeeDoctor: BilingualList;
  redFlags: BilingualList;
  prevention: BilingualList;
  supportNote?: BilingualText;
  relatedSlugs: string[];
  treatmentIds: string[];
  contentStatus: "ai_drafted";
  lastUpdated: string;
}

export interface HospitalQuery {
  city?: City | "All";
  type?: HospitalType | "All";
  specialty?: string;
  emergencyOnly?: boolean;
  search?: string;
}

export interface CostEstimate {
  treatment: Treatment;
  city: City;
  hospitalType: HospitalType;
  roomType: RoomType;
  estimatedTotal: number;
  minTotal: number;
  maxTotal: number;
  itemized: {
    consultation: number;
    diagnostics: number;
    procedure: number;
    medicines: number;
    followUp: number;
  };
  confidencePercent: number;
  sourceNote: string;
}
