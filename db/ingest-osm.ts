import fs from "node:fs";
import path from "node:path";
import type { PoolClient } from "pg";
import { MP_DISTRICTS, buildMpCities } from "./data/mp-geography";

const CACHE_DIR = path.resolve(process.cwd(), "db/cache");
const OVERPASS_ENDPOINTS = [
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];
const USER_AGENT =
  "SehatSaarthi-DataPipeline/1.0 (+https://github.com/tanmaysanodiya4-boop/sehatsaarthi)";

export type FacilityType =
  | "medical_college"
  | "district_hospital"
  | "chc"
  | "phc"
  | "private_multispecialty"
  | "trust_hospital"
  | "nursing_home"
  | "clinic"
  | "diagnostic_center";

interface OverpassElement {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface ParsedOsmFacility {
  id: string;
  osmId: string;
  name: string;
  nameDisplay: string;
  facilityType: FacilityType;
  careLevel: number;
  lat: number;
  lng: number;
  address: string | null;
  phone: string | null;
  website: string | null;
  operator: string | null;
  beds: number | null;
  hasEmergencyOsm: boolean;
  rawTags: Record<string, string>;
  districtId: string;
  cityId: string | null;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(
      /\b(dr|shri|smt|hospital|hosp|clinic|centre|center|nursing|home|multispecialty|super|speciality|specialty|the|and)\b/g,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();
}

function tokenJaccard(a: string, b: string): number {
  const setA = new Set(normalizeName(a).split(" ").filter(Boolean));
  const setB = new Set(normalizeName(b).split(" ").filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const t of setA) {
    if (setB.has(t)) inter++;
  }
  return inter / (setA.size + setB.size - inter);
}

/**
 * Rule-based classifier converting OpenStreetMap tags & hospital names
 * into SehatSaarthi's standardized facility_type enum and care_level (1-4).
 */
export function inferFacilityTypeAndLevel(
  name: string,
  tags: Record<string, string>
): { facilityType: FacilityType; careLevel: number } {
  const lower = `${name} ${tags.operator || ""} ${tags.healthcare || ""} ${
    tags["operator:type"] || ""
  }`.toLowerCase();
  const amenity = (tags.amenity || "").toLowerCase();
  const healthcare = (tags.healthcare || "").toLowerCase();
  const isGovt =
    /\b(government|govt|state|public|mp govt|nhm|esic|railway|defence|military)\b/.test(
      lower
    ) ||
    tags["operator:type"] === "government" ||
    tags["operator:type"] === "public";

  if (
    /\b(aiims|medical college|gandhi medical|mgm medical|nscb medical|gajara raja|bundelkhand medical|ss medical|ln medical|peoples hospital|chirayu|index medical|aurobindo)\b/.test(
      lower
    ) ||
    healthcare === "university_hospital"
  ) {
    return { facilityType: "medical_college", careLevel: 4 };
  }

  if (
    /\b(district hospital|zila chikitsalaya|zila hospital|civil hospital|sadar hospital|jila chikitsalaya|jp hospital|hamidia)\b/.test(
      lower
    )
  ) {
    return { facilityType: "district_hospital", careLevel: 3 };
  }

  if (/\b(chc|community health|samudayik swasthya)\b/.test(lower)) {
    return { facilityType: "chc", careLevel: 2 };
  }

  if (
    /\b(phc|primary health|prathmik swasthya|sub health|up swasthya|health & wellness|health and wellness|ayushman arogya)\b/.test(
      lower
    )
  ) {
    return { facilityType: "phc", careLevel: 1 };
  }

  if (
    /\b(trust|charitable|seva|janseva|mission|red cross|ramakrishna|seva sadan|bhandari charitable|sathya sai|ashram)\b/.test(
      lower
    )
  ) {
    return { facilityType: "trust_hospital", careLevel: 3 };
  }

  if (
    /\b(diagnostic|pathology|imaging|mri|ct scan|x-ray|xray|ultrasound|sonography|lab|laboratory)\b/.test(
      lower
    ) ||
    healthcare === "laboratory" ||
    healthcare === "sample_collection"
  ) {
    return { facilityType: "diagnostic_center", careLevel: 1 };
  }

  if (/\b(nursing home|maternity|matritva|prasuti)\b/.test(lower)) {
    return { facilityType: "nursing_home", careLevel: 2 };
  }

  if (
    amenity === "clinic" ||
    amenity === "doctors" ||
    healthcare === "clinic" ||
    healthcare === "doctor" ||
    /\b(clinic|polyclinic|dispensary|dental)\b/.test(lower)
  ) {
    return { facilityType: "clinic", careLevel: 1 };
  }

  if (isGovt) {
    return { facilityType: "district_hospital", careLevel: 3 };
  }

  const beds = Number.parseInt(tags.beds || "", 10);
  if (!Number.isNaN(beds) && beds >= 100) {
    return { facilityType: "private_multispecialty", careLevel: 4 };
  }
  return { facilityType: "private_multispecialty", careLevel: 3 };
}

function buildAddress(tags: Record<string, string>): string | null {
  const parts = [
    tags["addr:full"],
    tags["addr:housenumber"],
    tags["addr:street"],
    tags["addr:suburb"] || tags["addr:neighbourhood"] || tags["addr:locality"],
    tags["addr:city"] || tags["addr:town"] || tags["addr:village"],
    tags["addr:postcode"],
  ].filter(Boolean);
  if (parts.length === 0) return null;
  return Array.from(new Set(parts)).join(", ");
}

async function fetchTileWithCache(
  tileName: string,
  south: number,
  west: number,
  north: number,
  east: number,
  depth = 0
): Promise<OverpassElement[]> {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const cacheFile = path.join(CACHE_DIR, `${tileName}.json`);

  if (fs.existsSync(cacheFile)) {
    const cached = JSON.parse(fs.readFileSync(cacheFile, "utf8")) as {
      elements?: OverpassElement[];
    };
    const els = cached.elements ?? [];
    console.log(`  [cache] ${tileName} -> ${els.length} elements`);
    return els;
  }

  const bbox = `${south},${west},${north},${east}`;
  const query = `[out:json][timeout:20];(nwr["amenity"~"^(hospital|clinic|doctors)$"](${bbox});nwr["healthcare"~"^(hospital|clinic|centre|doctor|laboratory)$"](${bbox}););out center tags;`;

  let lastReason = "unknown";
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          "User-Agent": USER_AGENT,
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(22_000),
      });

      if (res.status === 429 || res.status >= 500) {
        lastReason = `HTTP ${res.status} from ${new URL(endpoint).hostname}`;
        await sleep(3500);
        continue;
      }
      if (!res.ok) {
        lastReason = `HTTP ${res.status}`;
        continue;
      }
      const rawText = await res.text();
      if (!rawText.trim().startsWith("{")) {
        lastReason = `Non-JSON response from ${new URL(endpoint).hostname}`;
        await sleep(3000);
        continue;
      }
      const json = JSON.parse(rawText) as { elements?: OverpassElement[] };
      fs.writeFileSync(cacheFile, rawText);
      const els = json.elements ?? [];
      console.log(`  [live]  ${tileName} -> ${els.length} elements`);
      await sleep(2200);
      return els;
    } catch (err) {
      lastReason = err instanceof Error ? err.message : "timeout";
      await sleep(2000);
    }
  }

  // Fallback for dense/throttled tiles: query key hospitals around each district HQ inside this tile
  if (depth < 1) {
    const insideHqs = MP_DISTRICTS.filter(
      (d) => d.lat >= south - 0.1 && d.lat <= north + 0.1 && d.lng >= west - 0.1 && d.lng <= east + 0.1
    );
    if (insideHqs.length > 0) {
      console.log(
        `  [hq-box] ${tileName} (${lastReason}) -> querying ${insideHqs.length} district HQ zones...`
      );
      const hqMerged: OverpassElement[] = [];
      for (const hq of insideHqs) {
        const subBox = `${(hq.lat - 0.18).toFixed(4)},${(hq.lng - 0.18).toFixed(4)},${(hq.lat + 0.18).toFixed(4)},${(hq.lng + 0.18).toFixed(4)}`;
        const hqQuery = `[out:json][timeout:15];nwr["amenity"~"^(hospital|clinic)$"](${subBox});out center tags;`;
        try {
          const r = await fetch(OVERPASS_ENDPOINTS[0], {
            method: "POST",
            headers: {
              "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
              "User-Agent": USER_AGENT,
            },
            body: `data=${encodeURIComponent(hqQuery)}`,
            signal: AbortSignal.timeout(18_000),
          });
          const txt = await r.text();
          if (r.ok && txt.trim().startsWith("{")) {
            const j = JSON.parse(txt) as { elements?: OverpassElement[] };
            if (Array.isArray(j.elements)) {
              hqMerged.push(...j.elements);
              console.log(`    [hq] ${hq.hqCityName}: ${j.elements.length} elements`);
            }
          }
          await sleep(1800);
        } catch {
          await sleep(1500);
        }
      }
      if (hqMerged.length > 0) {
        fs.writeFileSync(cacheFile, JSON.stringify({ elements: hqMerged }));
        return hqMerged;
      }
    }
  }

  console.warn(`  [warn]  OSM Overpass tile ${tileName} skipped (${lastReason})`);
  return [];
}

function richnessScore(item: ParsedOsmFacility): number {
  let score = 0;
  if (item.phone) score += 3;
  if (item.website) score += 2;
  if (item.address) score += 2;
  if (item.operator) score += 1;
  if (item.hasEmergencyOsm) score += 2;
  if (item.facilityType !== "clinic") score += 2;
  return score;
}

export async function ingestOsmAndDistrictHospitals(client: PoolClient) {
  const cities = buildMpCities();

  // Cover all of Madhya Pradesh cleanly in a 4x4 grid (21.05..26.90 N, 74.00..82.85 E)
  const lats = [21.05, 22.55, 24.0, 25.45, 26.92];
  const lngs = [74.0, 76.25, 78.5, 80.7, 82.9];

  const byOsmId = new Map<string, OverpassElement>();

  for (let r = 0; r < lats.length - 1; r++) {
    for (let c = 0; c < lngs.length - 1; c++) {
      const tileName = `osm_mp_r${r}_c${c}`;
      const els = await fetchTileWithCache(
        tileName,
        lats[r],
        lngs[c],
        lats[r + 1] + 0.03,
        lngs[c + 1] + 0.03
      );
      for (const el of els) {
        byOsmId.set(`${el.type}/${el.id}`, el);
      }
    }
  }

  const parsed: ParsedOsmFacility[] = [];
  for (const [osmId, el] of byOsmId.entries()) {
    const tags = el.tags ?? {};
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (typeof lat !== "number" || typeof lng !== "number") continue;
    if (lat < 21.0 || lat > 27.0 || lng < 73.9 || lng > 83.0) continue;

    const rawName = (
      tags["name:en"] ||
      tags.name ||
      tags["name:hi"] ||
      tags.operator ||
      ""
    )
      .replace(/\s+/g, " ")
      .trim();

    if (!rawName) {
      if (tags.amenity !== "hospital" && tags.healthcare !== "hospital") {
        continue;
      }
    }
    const nameDisplay = rawName || "Community Hospital (OSM Unnamed)";

    const { facilityType, careLevel } = inferFacilityTypeAndLevel(
      nameDisplay,
      tags
    );

    let bestDistrict = MP_DISTRICTS[0];
    let minDistrictDist = Infinity;
    for (const d of MP_DISTRICTS) {
      const dist = haversineMeters(lat, lng, d.lat, d.lng);
      if (dist < minDistrictDist) {
        minDistrictDist = dist;
        bestDistrict = d;
      }
    }

    let bestCityId: string | null = null;
    let minCityDist = Infinity;
    for (const c of cities) {
      const dist = haversineMeters(lat, lng, c.lat, c.lng);
      if (dist < minCityDist && dist <= 35_000) {
        minCityDist = dist;
        bestCityId = c.id;
      }
    }

    const phone =
      tags.phone || tags["contact:phone"] || tags["contact:mobile"] || null;
    const website = tags.website || tags["contact:website"] || tags.url || null;
    const operator = tags.operator || null;
    const bedsNum = Number.parseInt(tags.beds || "", 10);
    const hasEmergencyOsm =
      (tags.emergency || "").toLowerCase() === "yes" ||
      (tags.emergency || "").toLowerCase() === "designated";

    parsed.push({
      id: `osm-${el.type}-${el.id}`,
      osmId,
      name: nameDisplay,
      nameDisplay,
      facilityType,
      careLevel,
      lat,
      lng,
      address: buildAddress(tags),
      phone,
      website,
      operator,
      beds: Number.isNaN(bedsNum) ? null : bedsNum,
      hasEmergencyOsm,
      rawTags: tags,
      districtId: bestDistrict.id,
      cityId: bestCityId,
    });
  }

  // Deduplicate within 100 m using fuzzy name matching
  parsed.sort((a, b) => richnessScore(b) - richnessScore(a));
  const kept: ParsedOsmFacility[] = [];
  const grid = new Map<string, ParsedOsmFacility[]>();

  for (const cand of parsed) {
    const gx = Math.floor(cand.lat * 100);
    const gy = Math.floor(cand.lng * 100);
    let duplicate = false;

    for (let dx = -1; dx <= 1 && !duplicate; dx++) {
      for (let dy = -1; dy <= 1 && !duplicate; dy++) {
        const bucket = grid.get(`${gx + dx}:${gy + dy}`);
        if (!bucket) continue;
        for (const existing of bucket) {
          const distM = haversineMeters(
            cand.lat,
            cand.lng,
            existing.lat,
            existing.lng
          );
          if (distM <= 100) {
            const sim = tokenJaccard(cand.name, existing.name);
            if (
              sim >= 0.6 ||
              (distM <= 45 && cand.facilityType === existing.facilityType)
            ) {
              duplicate = true;
              break;
            }
          }
        }
      }
    }

    if (!duplicate) {
      kept.push(cand);
      const key = `${gx}:${gy}`;
      const list = grid.get(key) ?? [];
      list.push(cand);
      grid.set(key, list);
    }
  }

  console.log(
    `  Deduped ${parsed.length} named OSM elements -> ${kept.length} unique facilities. Upserting in batches...`
  );

  // Batch upsert deduplicated OSM facilities (chunks of 200)
  const CHUNK = 200;
  for (let i = 0; i < kept.length; i += CHUNK) {
    const slice = kept.slice(i, i + CHUNK);
    await client.query(
      `INSERT INTO facilities (
         id, name, name_display, district_id, city_id, facility_type, care_level,
         geom, lat, lng, address, phone, website, operator,
         location_approximate, osm_id, beds, raw_tags,
         source_id, provenance, confidence, verified_at, notes
       )
       SELECT
         u.id, u.name, u.name_display, u.district_id, u.city_id, u.facility_type::facility_type_enum, u.care_level,
         ST_SetSRID(ST_MakePoint(u.lng, u.lat), 4326)::geography, u.lat, u.lng,
         u.address, u.phone, u.website, u.operator,
         FALSE, u.osm_id, u.beds, u.raw_tags::jsonb,
         'src-osm-overpass', 'osm', 0.80, now(), 'Ingested from OpenStreetMap Overpass API'
       FROM UNNEST(
         $1::text[], $2::text[], $3::text[], $4::text[], $5::text[],
         $6::text[], $7::int[], $8::float8[], $9::float8[], $10::text[],
         $11::text[], $12::text[], $13::text[], $14::text[], $15::int[], $16::text[]
       ) AS u(
         id, name, name_display, district_id, city_id, facility_type, care_level,
         lat, lng, address, phone, website, operator, osm_id, beds, raw_tags
       )
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         name_display = EXCLUDED.name_display,
         district_id = EXCLUDED.district_id,
         city_id = EXCLUDED.city_id,
         facility_type = EXCLUDED.facility_type,
         care_level = EXCLUDED.care_level,
         geom = EXCLUDED.geom,
         lat = EXCLUDED.lat,
         lng = EXCLUDED.lng,
         address = EXCLUDED.address,
         phone = EXCLUDED.phone,
         website = EXCLUDED.website,
         operator = EXCLUDED.operator,
         beds = EXCLUDED.beds,
         raw_tags = EXCLUDED.raw_tags,
         updated_at = now();`,
      [
        slice.map((x) => x.id),
        slice.map((x) => x.name),
        slice.map((x) => x.nameDisplay),
        slice.map((x) => x.districtId),
        slice.map((x) => x.cityId),
        slice.map((x) => x.facilityType),
        slice.map((x) => x.careLevel),
        slice.map((x) => x.lat),
        slice.map((x) => x.lng),
        slice.map((x) => x.address),
        slice.map((x) => x.phone),
        slice.map((x) => x.website),
        slice.map((x) => x.operator),
        slice.map((x) => x.osmId),
        slice.map((x) => x.beds),
        slice.map((x) => JSON.stringify(x.rawTags)),
      ]
    );
  }

  // Batch upsert OSM emergency=yes tags into facility_services
  const emergencyIds = kept.filter((f) => f.hasEmergencyOsm).map((f) => f.id);
  if (emergencyIds.length > 0) {
    await client.query(
      `INSERT INTO facility_services (
         facility_id, service, available, source_id, provenance, confidence, verified_at, notes
       )
       SELECT
         id, 'emergency_24x7'::service_type_enum, TRUE, 'src-osm-overpass', 'osm', 0.80, now(), 'Explicit OSM emergency=yes tag'
       FROM UNNEST($1::text[]) AS id
       ON CONFLICT (facility_id, service) DO UPDATE SET
         available = TRUE,
         source_id = 'src-osm-overpass',
         provenance = 'osm';`,
      [emergencyIds]
    );
  }

  // B4: Guarantee at least one district_hospital per district HQ
  const hqCityByDistrict = new Map(
    cities.filter((c) => c.isDistrictHq).map((c) => [c.districtId, c])
  );
  let derivedDhCount = 0;

  for (const d of MP_DISTRICTS) {
    const hasDhOrCollege = kept.some(
      (f) =>
        f.districtId === d.id &&
        (f.facilityType === "district_hospital" ||
          (f.facilityType === "medical_college" &&
            haversineMeters(f.lat, f.lng, d.lat, d.lng) <= 20_000))
    );

    if (!hasDhOrCollege) {
      const hqCity = hqCityByDistrict.get(d.id);
      const dhId = `dh-${d.id}`;
      const dhName = `District Hospital, ${d.hqCityName}`;
      await client.query(
        `INSERT INTO facilities (
           id, name, name_display, district_id, city_id, facility_type, care_level,
           geom, lat, lng, address, operator,
           location_approximate, osm_id,
           source_id, provenance, confidence, notes
         )
         VALUES (
           $1, $2, $2, $3, $4, 'district_hospital', 3,
           ST_SetSRID(ST_MakePoint($6, $5), 4326)::geography, $5, $6, $7, 'Department of Public Health & Family Welfare, Govt. of MP',
           TRUE, NULL,
           'src-dh-derived', 'derived', 0.55, 'Derived district HQ guarantee; OSM lacked explicit district/civil hospital record.'
         )
         ON CONFLICT (id) DO UPDATE SET
           name_display = EXCLUDED.name_display,
           city_id = EXCLUDED.city_id,
           geom = EXCLUDED.geom,
           lat = EXCLUDED.lat,
           lng = EXCLUDED.lng,
           location_approximate = TRUE;`,
        [
          dhId,
          dhName,
          d.id,
          hqCity?.id ?? null,
          d.lat,
          d.lng,
          `${d.hqCityName} District Headquarters, ${d.name}, Madhya Pradesh`,
        ]
      );
      derivedDhCount++;
    }
  }

  return {
    rawOsmElements: byOsmId.size,
    osmFacilitiesKept: kept.length,
    osmEmergencyTagged: emergencyIds.length,
    derivedDistrictHospitals: derivedDhCount,
  };
}
