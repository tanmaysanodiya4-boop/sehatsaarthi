export interface MpDistrictSeed {
  id: string;
  name: string;
  hqCityName: string;
  lat: number;
  lng: number;
  population?: number;
  tierLabel: "X" | "Y" | "Z";
}

export interface MpCitySeed {
  id: string;
  districtId: string;
  name: string;
  tierLabel: "X" | "Y" | "Z";
  tierBasis: string;
  isStateCapital: boolean;
  isDistrictHq: boolean;
  lat: number;
  lng: number;
  provenance: "official" | "derived";
  confidence: number;
}

const DERIVED_TIER_Y_BASIS =
  "Documented assumption pending official NHA HBP city-tier annex: major >1M MP urban center assigned Tier Y (7th CPC/HRA heuristic; no Tier X city in MP).";
const DERIVED_TIER_Z_BASIS =
  "Documented assumption pending official NHA HBP city-tier annex: district headquarters / regional Tier 2-3 town assigned Tier Z.";

/**
 * Complete 55-district geography for Madhya Pradesh (52 districts + Mauganj, Maihar, Pandhurna)
 * with district HQ coordinates (nominal administrative centres).
 */
export const MP_DISTRICTS: MpDistrictSeed[] = [
  { id: "mp-agar-malwa", name: "Agar Malwa", hqCityName: "Agar", lat: 23.713, lng: 76.015, tierLabel: "Z" },
  { id: "mp-alirajpur", name: "Alirajpur", hqCityName: "Alirajpur", lat: 22.303, lng: 74.353, tierLabel: "Z" },
  { id: "mp-anuppur", name: "Anuppur", hqCityName: "Anuppur", lat: 23.102, lng: 81.69, tierLabel: "Z" },
  { id: "mp-ashoknagar", name: "Ashoknagar", hqCityName: "Ashoknagar", lat: 24.577, lng: 77.728, tierLabel: "Z" },
  { id: "mp-balaghat", name: "Balaghat", hqCityName: "Balaghat", lat: 21.812, lng: 80.186, tierLabel: "Z" },
  { id: "mp-barwani", name: "Barwani", hqCityName: "Barwani", lat: 22.036, lng: 74.901, tierLabel: "Z" },
  { id: "mp-betul", name: "Betul", hqCityName: "Betul", lat: 21.901, lng: 77.901, tierLabel: "Z" },
  { id: "mp-bhind", name: "Bhind", hqCityName: "Bhind", lat: 26.564, lng: 78.787, tierLabel: "Z" },
  { id: "mp-bhopal", name: "Bhopal", hqCityName: "Bhopal", lat: 23.2599, lng: 77.4126, tierLabel: "Y" },
  { id: "mp-burhanpur", name: "Burhanpur", hqCityName: "Burhanpur", lat: 21.31, lng: 76.228, tierLabel: "Z" },
  { id: "mp-chhatarpur", name: "Chhatarpur", hqCityName: "Chhatarpur", lat: 24.916, lng: 79.589, tierLabel: "Z" },
  { id: "mp-chhindwara", name: "Chhindwara", hqCityName: "Chhindwara", lat: 22.057, lng: 78.938, tierLabel: "Z" },
  { id: "mp-damoh", name: "Damoh", hqCityName: "Damoh", lat: 23.832, lng: 79.442, tierLabel: "Z" },
  { id: "mp-datia", name: "Datia", hqCityName: "Datia", lat: 25.665, lng: 78.46, tierLabel: "Z" },
  { id: "mp-dewas", name: "Dewas", hqCityName: "Dewas", lat: 22.9676, lng: 76.0534, tierLabel: "Z" },
  { id: "mp-dhar", name: "Dhar", hqCityName: "Dhar", lat: 22.598, lng: 75.302, tierLabel: "Z" },
  { id: "mp-dindori", name: "Dindori", hqCityName: "Dindori", lat: 22.943, lng: 81.076, tierLabel: "Z" },
  { id: "mp-guna", name: "Guna", hqCityName: "Guna", lat: 24.647, lng: 77.311, tierLabel: "Z" },
  { id: "mp-gwalior", name: "Gwalior", hqCityName: "Gwalior", lat: 26.2183, lng: 78.1828, tierLabel: "Y" },
  { id: "mp-harda", name: "Harda", hqCityName: "Harda", lat: 22.345, lng: 77.09, tierLabel: "Z" },
  { id: "mp-indore", name: "Indore", hqCityName: "Indore", lat: 22.7196, lng: 75.8577, tierLabel: "Y" },
  { id: "mp-jabalpur", name: "Jabalpur", hqCityName: "Jabalpur", lat: 23.1686, lng: 79.9339, tierLabel: "Y" },
  { id: "mp-jhabua", name: "Jhabua", hqCityName: "Jhabua", lat: 22.768, lng: 74.591, tierLabel: "Z" },
  { id: "mp-katni", name: "Katni", hqCityName: "Katni", lat: 23.8343, lng: 80.3894, tierLabel: "Z" },
  { id: "mp-khandwa", name: "Khandwa", hqCityName: "Khandwa", lat: 21.825, lng: 76.352, tierLabel: "Z" },
  { id: "mp-khargone", name: "Khargone", hqCityName: "Khargone", lat: 21.823, lng: 75.61, tierLabel: "Z" },
  { id: "mp-maihar", name: "Maihar", hqCityName: "Maihar", lat: 24.265, lng: 80.758, tierLabel: "Z" },
  { id: "mp-mandla", name: "Mandla", hqCityName: "Mandla", lat: 22.5986, lng: 80.3714, tierLabel: "Z" },
  { id: "mp-mandsaur", name: "Mandsaur", hqCityName: "Mandsaur", lat: 24.072, lng: 75.07, tierLabel: "Z" },
  { id: "mp-mauganj", name: "Mauganj", hqCityName: "Mauganj", lat: 24.666, lng: 81.874, tierLabel: "Z" },
  { id: "mp-morena", name: "Morena", hqCityName: "Morena", lat: 26.495, lng: 77.994, tierLabel: "Z" },
  { id: "mp-narmadapuram", name: "Narmadapuram", hqCityName: "Narmadapuram", lat: 22.752, lng: 77.727, tierLabel: "Z" },
  { id: "mp-narsinghpur", name: "Narsinghpur", hqCityName: "Narsinghpur", lat: 22.9489, lng: 79.193, tierLabel: "Z" },
  { id: "mp-neemuch", name: "Neemuch", hqCityName: "Neemuch", lat: 24.476, lng: 74.862, tierLabel: "Z" },
  { id: "mp-niwari", name: "Niwari", hqCityName: "Niwari", lat: 25.367, lng: 78.798, tierLabel: "Z" },
  { id: "mp-pandhurna", name: "Pandhurna", hqCityName: "Pandhurna", lat: 21.594, lng: 78.528, tierLabel: "Z" },
  { id: "mp-panna", name: "Panna", hqCityName: "Panna", lat: 24.721, lng: 80.188, tierLabel: "Z" },
  { id: "mp-raisen", name: "Raisen", hqCityName: "Raisen", lat: 23.3315, lng: 77.7826, tierLabel: "Z" },
  { id: "mp-rajgarh", name: "Rajgarh", hqCityName: "Rajgarh", lat: 24.006, lng: 76.727, tierLabel: "Z" },
  { id: "mp-ratlam", name: "Ratlam", hqCityName: "Ratlam", lat: 23.3315, lng: 75.0367, tierLabel: "Z" },
  { id: "mp-rewa", name: "Rewa", hqCityName: "Rewa", lat: 24.5362, lng: 81.3037, tierLabel: "Z" },
  { id: "mp-sagar", name: "Sagar", hqCityName: "Sagar", lat: 23.8388, lng: 78.7378, tierLabel: "Z" },
  { id: "mp-satna", name: "Satna", hqCityName: "Satna", lat: 24.6005, lng: 80.8322, tierLabel: "Z" },
  { id: "mp-sehore", name: "Sehore", hqCityName: "Sehore", lat: 23.203, lng: 77.0844, tierLabel: "Z" },
  { id: "mp-seoni", name: "Seoni", hqCityName: "Seoni", lat: 22.087, lng: 79.543, tierLabel: "Z" },
  { id: "mp-shahdol", name: "Shahdol", hqCityName: "Shahdol", lat: 23.298, lng: 81.36, tierLabel: "Z" },
  { id: "mp-shajapur", name: "Shajapur", hqCityName: "Shajapur", lat: 23.427, lng: 76.273, tierLabel: "Z" },
  { id: "mp-sheopur", name: "Sheopur", hqCityName: "Sheopur", lat: 25.667, lng: 76.696, tierLabel: "Z" },
  { id: "mp-shivpuri", name: "Shivpuri", hqCityName: "Shivpuri", lat: 25.423, lng: 77.661, tierLabel: "Z" },
  { id: "mp-sidhi", name: "Sidhi", hqCityName: "Sidhi", lat: 24.407, lng: 81.88, tierLabel: "Z" },
  { id: "mp-singrauli", name: "Singrauli", hqCityName: "Waidhan (Singrauli)", lat: 24.199, lng: 82.665, tierLabel: "Z" },
  { id: "mp-tikamgarh", name: "Tikamgarh", hqCityName: "Tikamgarh", lat: 24.745, lng: 78.832, tierLabel: "Z" },
  { id: "mp-ujjain", name: "Ujjain", hqCityName: "Ujjain", lat: 23.1765, lng: 75.7885, tierLabel: "Z" },
  { id: "mp-umaria", name: "Umaria", hqCityName: "Umaria", lat: 23.524, lng: 80.838, tierLabel: "Z" },
  { id: "mp-vidisha", name: "Vidisha", hqCityName: "Vidisha", lat: 23.5251, lng: 77.8081, tierLabel: "Z" },
];

/**
 * Additional non-HQ towns from the 18 existing /data/towns.json entries.
 * All district HQs from towns.json (Bhopal, Indore, Jabalpur, Sehore, Raisen, Vidisha,
 * Dewas, Ujjain, Katni, Mandla, Narsinghpur) are represented cleanly with stable city IDs.
 */
const EXTRA_DEMO_TOWNS: Array<{
  id: string;
  districtId: string;
  name: string;
  lat: number;
  lng: number;
}> = [
  { id: "twn-obaidullaganj", districtId: "mp-raisen", name: "Obaidullaganj", lat: 22.9906, lng: 77.5621 },
  { id: "twn-berasia", districtId: "mp-bhopal", name: "Berasia", lat: 23.6331, lng: 77.4342 },
  { id: "twn-mhow", districtId: "mp-indore", name: "Mhow (Dr. Ambedkar Nagar)", lat: 22.5525, lng: 75.7565 },
  { id: "twn-pithampur", districtId: "mp-dhar", name: "Pithampur", lat: 22.613, lng: 75.6766 },
  { id: "twn-sanwer", districtId: "mp-indore", name: "Sanwer", lat: 22.9718, lng: 75.8266 },
  { id: "twn-sihora", districtId: "mp-jabalpur", name: "Sihora", lat: 23.4872, lng: 80.1112 },
  { id: "twn-patan", districtId: "mp-jabalpur", name: "Patan", lat: 23.2877, lng: 79.6873 },
];

const TOWN_ID_BY_DISTRICT_HQ: Record<string, string> = {
  "mp-bhopal": "twn-bhp-city",
  "mp-indore": "twn-ind-city",
  "mp-jabalpur": "twn-jbp-city",
  "mp-sehore": "twn-sehore",
  "mp-raisen": "twn-raisen",
  "mp-vidisha": "twn-vidisha",
  "mp-dewas": "twn-dewas",
  "mp-ujjain": "twn-ujjain",
  "mp-katni": "twn-katni",
  "mp-mandla": "twn-mandla",
  "mp-narsinghpur": "twn-narsinghpur",
};

export function buildMpCities(): MpCitySeed[] {
  const cities: MpCitySeed[] = [];

  for (const d of MP_DISTRICTS) {
    const cityId = TOWN_ID_BY_DISTRICT_HQ[d.id] ?? `city-${d.id.replace("mp-", "")}`;
    cities.push({
      id: cityId,
      districtId: d.id,
      name: d.hqCityName,
      tierLabel: d.tierLabel,
      tierBasis:
        d.tierLabel === "Y" ? DERIVED_TIER_Y_BASIS : DERIVED_TIER_Z_BASIS,
      isStateCapital: d.id === "mp-bhopal",
      isDistrictHq: true,
      lat: d.lat,
      lng: d.lng,
      provenance: "derived",
      confidence: 0.7,
    });
  }

  for (const t of EXTRA_DEMO_TOWNS) {
    cities.push({
      id: t.id,
      districtId: t.districtId,
      name: t.name,
      tierLabel: "Z",
      tierBasis: DERIVED_TIER_Z_BASIS,
      isStateCapital: false,
      isDistrictHq: false,
      lat: t.lat,
      lng: t.lng,
      provenance: "derived",
      confidence: 0.7,
    });
  }

  return cities;
}
