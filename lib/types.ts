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
}

export interface TreatmentBreakdown {
  consultation: number;
  diagnostics: number;
  procedure: number;
  medicines: number;
  followUp: number;
}

export interface Treatment {
  id: string;
  name: string;
  specialty: string;
  basePrice: number;
  breakdown: TreatmentBreakdown;
  typicalStayDays: number;
}

export interface CostFactors {
  cityFactors: Record<City, number>;
  tierFactors: Record<CityTier, number>;
  hospitalTypeFactors: Record<HospitalType, number>;
  roomFactors: Record<RoomType, number>;
  variancePercent: number;
  sourceNote: string;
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
