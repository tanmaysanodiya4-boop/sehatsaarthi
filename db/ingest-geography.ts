import type { PoolClient } from "pg";
import { MP_DISTRICTS, buildMpCities } from "./data/mp-geography";

export async function seedSourcesAndGeography(client: PoolClient) {
  // B1: Canonical Source Registry
  const sources = [
    {
      id: "src-osm-overpass",
      name: "OpenStreetMap via Overpass API",
      url: "https://overpass-api.de/api/interpreter",
      license: "ODbL 1.0 — © OpenStreetMap contributors",
      version: "2026-12-20",
      provenance: "osm",
      confidence: 0.8,
      notes: "Polite regional queries for amenity=hospital|clinic|doctors and healthcare=* across Madhya Pradesh.",
    },
    {
      id: "src-hbp-nha",
      name: "Ayushman Bharat PM-JAY Health Benefit Package (HBP 2022)",
      url: "https://pmjay.gov.in/sites/default/files/2022-04/HBP%202022%20..pdf",
      license: "Public Government Health Tariff Documentation (NHA India)",
      version: "HBP-2022",
      provenance: "official",
      confidence: 1.0,
      notes: "Official PM-JAY National Reference Price and tier schedules when directly imported and validated.",
    },
    {
      id: "src-mp-census-derived",
      name: "Madhya Pradesh District & Town Gazetteer Compilation",
      url: "https://mp.gov.in",
      license: "Public Reference Compilation",
      version: "MP-55-Districts-2025",
      provenance: "derived",
      confidence: 0.75,
      notes: "Compiled 55 MP districts, district HQ centres, 18 existing demo towns, and documented Y/Z city-tier heuristic.",
    },
    {
      id: "src-dh-derived",
      name: "Derived District Headquarters Hospital Guarantee",
      url: null,
      license: "Internal Derived Record (SehatSaarthi)",
      version: "v1",
      provenance: "derived",
      confidence: 0.55,
      notes: "Placeholder district hospital added only when OpenStreetMap lacks a tagged district/civil hospital in a district HQ.",
    },
    {
      id: "src-modeled-ref",
      name: "SehatSaarthi Modeled Reference & Pricing Assumptions",
      url: null,
      license: "MIT / Synthetic Benchmark Data",
      version: "v1",
      provenance: "modeled",
      confidence: 0.5,
      notes: "Illustrative reference price (official HBP import pending) and editable pricing multipliers.",
    },
    {
      id: "src-demo-seed",
      name: "SehatSaarthi Demo / Simulated Layer",
      url: null,
      license: "Synthetic Demo Data (Never Real People)",
      version: "v1",
      provenance: "demo",
      confidence: 0.4,
      notes: "Demo doctor profiles ('Dr. X. Surname'), synthetic clinical cost episodes, and demo patient ratings.",
    },
    {
      id: "src-nabh-registry",
      name: "NABH Accredited Hospitals Directory / Template",
      url: "https://nabh.co",
      license: "Public Registry (Unverified Entries Remain NULL)",
      version: "2026",
      provenance: "derived",
      confidence: 0.85,
      notes: "Used only when verified CSV or permitted directory match exists; unmatched facilities stay NULL.",
    },
    {
      id: "src-pmjay-registry",
      name: "PM-JAY Public Hospital Finder / Manual Verification Template",
      url: "https://hospitals.pmjay.gov.in",
      license: "Public Registry (Unverified Entries Remain NULL)",
      version: "2026",
      provenance: "derived",
      confidence: 0.85,
      notes: "Unverified empanelment rows are stored strictly as NULL ('unknown'), never FALSE.",
    },
    {
      id: "src-health-library",
      name: "SehatSaarthi Health Library (AI-Drafted, Non-Diagnostic)",
      url: null,
      license: "CC BY 4.0 / Plain-Language Educational Content",
      version: "conditions-v1",
      provenance: "derived",
      confidence: 0.8,
      notes: "Bilingual EN/Hindi condition guides cross-referenced against MoHFW, NHP India, and WHO organisation topics.",
    },
  ];

  for (const s of sources) {
    await client.query(
      `INSERT INTO sources (id, name, url, license, retrieved_at, version, provenance, confidence, notes)
       VALUES ($1, $2, $3, $4, now(), $5, $6::provenance_type, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         url = EXCLUDED.url,
         license = EXCLUDED.license,
         retrieved_at = now(),
         version = EXCLUDED.version,
         provenance = EXCLUDED.provenance,
         confidence = EXCLUDED.confidence,
         notes = EXCLUDED.notes;`,
      [
        s.id,
        s.name,
        s.url,
        s.license,
        s.version,
        s.provenance,
        s.confidence,
        s.notes,
      ]
    );
  }

  // B2: State (Madhya Pradesh)
  await client.query(
    `INSERT INTO states (id, code, name, source_id, provenance, confidence, verified_at, notes)
     VALUES ('state-mp', 'MP', 'Madhya Pradesh', 'src-mp-census-derived', 'derived', 0.95, now(), 'Primary state scope for SehatSaarthi.')
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;`
  );

  // Districts (all 55 MP districts)
  for (const d of MP_DISTRICTS) {
    await client.query(
      `INSERT INTO districts (id, state_id, name, hq_city_name, source_id, provenance, confidence, notes)
       VALUES ($1, 'state-mp', $2, $3, 'src-mp-census-derived', 'derived', 0.85, 'Official MP district headquarters mapping.')
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         hq_city_name = EXCLUDED.hq_city_name,
         confidence = EXCLUDED.confidence;`,
      [d.id, d.name, d.hqCityName]
    );
  }

  // Cities (55 HQs + non-HQ towns from towns.json = 62 total towns/cities)
  const cities = buildMpCities();
  for (const c of cities) {
    await client.query(
      `INSERT INTO cities (
         id, district_id, state_id, name, tier_label, tier_basis,
         is_state_capital, is_district_hq, lat, lng, geom,
         source_id, provenance, confidence, notes
       )
       VALUES (
         $1, $2, 'state-mp', $3, $4::tier_label_enum, $5,
         $6, $7, $8, $9, ST_SetSRID(ST_MakePoint($9, $8), 4326)::geography,
         'src-mp-census-derived', $10::provenance_type, $11, $12
       )
       ON CONFLICT (id) DO UPDATE SET
         district_id = EXCLUDED.district_id,
         name = EXCLUDED.name,
         tier_label = EXCLUDED.tier_label,
         tier_basis = EXCLUDED.tier_basis,
         is_state_capital = EXCLUDED.is_state_capital,
         is_district_hq = EXCLUDED.is_district_hq,
         lat = EXCLUDED.lat,
         lng = EXCLUDED.lng,
         geom = EXCLUDED.geom,
         confidence = EXCLUDED.confidence,
         notes = EXCLUDED.notes;`,
      [
        c.id,
        c.districtId,
        c.name,
        c.tierLabel,
        c.tierBasis,
        c.isStateCapital,
        c.isDistrictHq,
        c.lat,
        c.lng,
        c.provenance,
        c.confidence,
        c.tierBasis,
      ]
    );
  }

  return {
    sourcesCount: sources.length,
    districtsCount: MP_DISTRICTS.length,
    citiesCount: cities.length,
  };
}
