import fs from "node:fs";
import path from "node:path";
import type { PoolClient } from "pg";

const SOURCES_DIR = path.resolve(process.cwd(), "db/sources");
const TEMPLATES_DIR = path.resolve(process.cwd(), "db/templates");
const REVIEW_DIR = path.resolve(process.cwd(), "db/review");

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 SehatSaarthiBot/1.0";

function csvEscape(v: string | number | boolean | null | undefined): string {
  const s = v === null || v === undefined ? "" : String(v);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\b(hospital|hosp|medical|college|centre|center|multispecialty|trust|the|and|pvt|ltd)\b/g, " ")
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

async function checkPublicPortalStatus(url: string): Promise<string> {
  try {
    const u = new URL(url);
    const robotsRes = await fetch(`${u.origin}/robots.txt`, {
      headers: { "User-Agent": BROWSER_UA },
      signal: AbortSignal.timeout(8000),
    });
    const robotsTxt = robotsRes.ok ? await robotsRes.text() : "";
    if (robotsTxt.toLowerCase().includes("disallow: /search")) {
      return `robots.txt restricts automated search (${robotsRes.status}); switching cleanly to manual CSV template`;
    }
    const res = await fetch(url, {
      method: "GET",
      headers: { "User-Agent": BROWSER_UA },
      signal: AbortSignal.timeout(10_000),
    });
    const body = (await res.text()).slice(0, 6000).toLowerCase();
    if (
      res.status === 403 ||
      res.status === 429 ||
      body.includes("captcha") ||
      body.includes("__viewstate")
    ) {
      return `HTTP ${res.status} interactive/CAPTCHA/form portal — cannot bulk-download without bypass; generating manual template`;
    }
    return `HTTP ${res.status} non-tabular HTML portal — generating manual template`;
  } catch (err) {
    return `Network check note: ${err instanceof Error ? err.message : "unavailable"}; generating manual template`;
  }
}

export async function runAccreditationsAndPmjay(client: PoolClient) {
  fs.mkdirSync(SOURCES_DIR, { recursive: true });
  fs.mkdirSync(TEMPLATES_DIR, { recursive: true });
  fs.mkdirSync(REVIEW_DIR, { recursive: true });

  const nabhPortalNote = await checkPublicPortalStatus(
    "https://nabh.co/find-a-healthcare-organization/"
  );
  const pmjayPortalNote = await checkPublicPortalStatus(
    "https://hospitals.pmjay.gov.in/Search/empnlWorkFlow.htm"
  );

  // Fetch all facilities in DB to seed NULL unknown statuses and generate reviewable templates
  const facRes = await client.query<{
    id: string;
    name_display: string;
    district_id: string;
    district_name: string;
    city_name: string | null;
    facility_type: string;
    care_level: number;
  }>(`
    SELECT
      f.id, f.name_display, f.district_id, d.name AS district_name,
      c.name AS city_name, f.facility_type::text, f.care_level
    FROM facilities f
    JOIN districts d ON d.id = f.district_id
    LEFT JOIN cities c ON c.id = f.city_id
    ORDER BY f.care_level DESC, d.name ASC, f.name_display ASC;
  `);

  const allFacilities = facRes.rows;

  // Generate clean manual verification templates for highest-priority facilities (care_level >= 2, max 200)
  const templateSample = allFacilities
    .filter((f) => f.care_level >= 2)
    .slice(0, 200);

  const nabhTemplateHeader =
    "facility_id,facility_name,district,city,facility_type,nabh_status_verified,nabh_level,certificate_no,verified_date,source_url";
  const nabhRows = templateSample.map((f) =>
    [f.id, f.name_display, f.district_name, f.city_name ?? "", f.facility_type, "", "", "", "", ""]
      .map(csvEscape)
      .join(",")
  );
  fs.writeFileSync(
    path.join(TEMPLATES_DIR, "nabh_accreditation_template.csv"),
    [nabhTemplateHeader, ...nabhRows].join("\n"),
    "utf8"
  );

  const pmjayTemplateHeader =
    "facility_id,facility_name,district,city,facility_type,pmjay_empanelled_yes_no,hospital_code,specialties_pipe_separated,verified_date,source_url";
  const pmjayRows = templateSample.map((f) =>
    [f.id, f.name_display, f.district_name, f.city_name ?? "", f.facility_type, "", "", "", "", ""]
      .map(csvEscape)
      .join(",")
  );
  fs.writeFileSync(
    path.join(TEMPLATES_DIR, "pmjay_empanelment_template.csv"),
    [pmjayTemplateHeader, ...pmjayRows].join("\n"),
    "utf8"
  );

  // Check if user manually supplied /db/sources/pmjay_mp.csv or nabh_mp.csv for fuzzy matching
  const matchReviewRows: string[] = [
    "registry,input_name,input_district,candidate_facility_id,candidate_facility_name,similarity_score,decision_needed",
  ];
  let matchedPmjayCount = 0;
  let queuedReviewCount = 0;

  const manualPmjayCsv = path.join(SOURCES_DIR, "pmjay_mp.csv");
  if (fs.existsSync(manualPmjayCsv)) {
    const lines = fs
      .readFileSync(manualPmjayCsv, "utf8")
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0);
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",").map((s) => s.trim().replace(/^"|"$/g, ""));
      const inputName = cols[0];
      const inputDist = cols[1] || "";
      if (!inputName) continue;

      let bestFac: (typeof allFacilities)[0] | null = null;
      let bestSim = 0;
      for (const f of allFacilities) {
        if (
          inputDist &&
          f.district_name.toLowerCase() !== inputDist.toLowerCase()
        ) {
          continue;
        }
        const sim = tokenJaccard(inputName, f.name_display);
        if (sim > bestSim) {
          bestSim = sim;
          bestFac = f;
        }
      }
      if (bestFac && bestSim >= 0.9) {
        await client.query(
          `INSERT INTO pmjay_empanelment (
             facility_id, empanelled, specialties, source_id, provenance, confidence, verified_at, notes
           )
           VALUES ($1, TRUE, '{}', 'src-pmjay-registry', 'official', $2, now(), 'Matched >= 0.90 from /db/sources/pmjay_mp.csv')
           ON CONFLICT (facility_id) DO UPDATE SET
             empanelled = TRUE,
             provenance = 'official',
             confidence = EXCLUDED.confidence,
             verified_at = now();`,
          [bestFac.id, bestSim]
        );
        matchedPmjayCount++;
      } else if (bestFac && bestSim >= 0.45) {
        matchReviewRows.push(
          [
            "PMJAY",
            inputName,
            inputDist,
            bestFac.id,
            bestFac.name_display,
            bestSim.toFixed(3),
            "CONFIRM_MATCH_UNDER_0.90",
          ]
            .map(csvEscape)
            .join(",")
        );
        queuedReviewCount++;
      }
    }
  }

  fs.writeFileSync(
    path.join(REVIEW_DIR, "matches.csv"),
    matchReviewRows.join("\n"),
    "utf8"
  );

  // Rule: Unverified accreditation or empanelment stays strictly NULL ("unknown"), never FALSE.
  // Insert NULL unknown placeholders cleanly for facilities lacking an official match.
  await client.query(`
    INSERT INTO pmjay_empanelment (
      facility_id, empanelled, specialties, source_id, provenance, confidence, verified_at, notes
    )
    SELECT
      f.id,
      NULL::boolean,
      NULL::text[],
      'src-pmjay-registry',
      'derived'::provenance_type,
      0.0,
      NULL,
      'Unverified against official PM-JAY hospital finder; strictly NULL (unknown), never assumed FALSE.'
    FROM facilities f
    ON CONFLICT (facility_id) DO NOTHING;
  `);

  await client.query(`
    INSERT INTO accreditations (
      facility_id, body, level, status, source_id, provenance, confidence, verified_at, notes
    )
    SELECT
      f.id,
      'NABH'::accreditation_body_enum,
      NULL,
      NULL,
      'src-nabh-registry',
      'derived'::provenance_type,
      0.0,
      NULL,
      'Unverified against official NABH directory; status strictly NULL (unknown).'
    FROM facilities f
    ON CONFLICT (facility_id, body) DO NOTHING;
  `);

  return {
    nabhPortalNote,
    pmjayPortalNote,
    totalNullPmjayUnknown: allFacilities.length - matchedPmjayCount,
    matchedOfficialPmjay: matchedPmjayCount,
    queuedReviewMatches: queuedReviewCount,
  };
}
