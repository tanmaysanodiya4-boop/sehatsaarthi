import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import dotenv from "dotenv";
import { Pool, type PoolClient } from "pg";
import { build100Treatments, type TreatmentSeedItem } from "./data/treatments-100";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const SOURCES_DIR = path.resolve(process.cwd(), "db/sources");
const TEMPLATES_DIR = path.resolve(process.cwd(), "db/templates");
const REVIEW_DIR = path.resolve(process.cwd(), "db/review");

const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 SehatSaarthiBot/1.0";

export interface HbpAttemptLog {
  url: string;
  httpStatus: number | string;
  bytes: number;
  sha256: string | null;
  outcome: string;
}

export interface HbpImportResult {
  mode: "official_pdf" | "official_csv" | "fallback_modeled";
  attempts: HbpAttemptLog[];
  hbpRatesCount: number;
  treatmentsCount: number;
  mappingsCount: number;
  inconsistentTiersCount: number;
}

interface ParsedManualCsvRow {
  package_code: string;
  procedure_code: string;
  specialty: string;
  procedure_name: string;
  nrp: number;
  tier1_x: number | null;
  tier2_y: number | null;
  tier3_z: number | null;
  source_page: number | null;
  hbp_version: string;
  source_url: string;
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function csvEscape(v: string | number | boolean | null | undefined): string {
  const s = v === null || v === undefined ? "" : String(v);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

async function fetchWithPoliteRetry(
  url: string
): Promise<{ status: number; buffer: Buffer; contentType: string; sha256: string } | { status: number | string; error: string }> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": BROWSER_UA,
          Accept: "application/pdf,text/html,application/xhtml+xml,*/*;q=0.8",
        },
        redirect: "follow",
        signal: AbortSignal.timeout(15_000),
      });
      // Immediately stop trying on 403 / 429 blocks
      if (res.status === 403 || res.status === 429) {
        return {
          status: res.status,
          error: `Blocked with HTTP ${res.status}; respecting server policy and moving on.`,
        };
      }
      const arr = Buffer.from(await res.arrayBuffer());
      const contentType = res.headers.get("content-type") || "";
      const textSnippet = arr.slice(0, 4096).toString("utf8").toLowerCase();
      if (
        textSnippet.includes("captcha") ||
        textSnippet.includes("cf-turnstile") ||
        textSnippet.includes("verify you are human")
      ) {
        return {
          status: res.status,
          error: "CAPTCHA / bot gate detected; stopping without bypass.",
        };
      }
      const sha256 = crypto.createHash("sha256").update(arr).digest("hex");
      return { status: res.status, buffer: arr, contentType, sha256 };
    } catch (err) {
      if (attempt === 1) {
        return {
          status: "NETWORK_ERROR",
          error: err instanceof Error ? err.message : "Fetch error",
        };
      }
      await sleep(1200);
    }
  }
  return { status: "UNKNOWN", error: "Retries exhausted" };
}

/**
 * Validates that a local or downloaded PDF buffer really is an HBP rate schedule
 * (> 20 pages + procedure/tier rate header terms). Uses pdfjs-dist locally.
 */
async function validateHbpPdfBuffer(
  buf: Buffer
): Promise<{ valid: boolean; pages: number; reason: string }> {
  try {
    if (!buf.slice(0, 5).toString("utf8").startsWith("%PDF-")) {
      return { valid: false, pages: 0, reason: "Not a valid %PDF header" };
    }
    const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(buf),
      verbosity: 0,
    });
    const doc = await loadingTask.promise;
    const pages = doc.numPages;
    if (pages <= 20) {
      return { valid: false, pages, reason: `Too few pages (${pages} <= 20)` };
    }
    let sampleText = "";
    for (let p = 1; p <= Math.min(12, pages); p++) {
      const page = await doc.getPage(p);
      const tc = await page.getTextContent();
      sampleText += " " + tc.items.map((i) => ("str" in i ? i.str : "")).join(" ");
    }
    const lower = sampleText.toLowerCase();
    const hasRates =
      (lower.includes("package") || lower.includes("procedure")) &&
      (lower.includes("tier") || lower.includes("nrp") || lower.includes("reference"));
    if (!hasRates) {
      return {
        valid: false,
        pages,
        reason: "PDF lacks package/procedure and NRP/tier rate columns (likely manual/guideline only)",
      };
    }
    return { valid: true, pages, reason: "Validated HBP PDF structure" };
  } catch (err) {
    return {
      valid: false,
      pages: 0,
      reason: err instanceof Error ? err.message : "PDF parse error",
    };
  }
}

function writePriorityTemplate(treatments: TreatmentSeedItem[]) {
  fs.mkdirSync(TEMPLATES_DIR, { recursive: true });
  const priority = treatments.filter((t) => t.priorityHbp).slice(0, 60);
  const header = [
    "treatment_id",
    "treatment_name",
    "specialty",
    "suggested_search_term",
    "package_code",
    "procedure_code",
    "nrp",
    "tier1_x",
    "tier2_y",
    "tier3_z",
    "source_page",
  ].join(",");
  const rows = priority.map((t) =>
    [
      t.id,
      t.name,
      t.specialty,
      t.suggestedSearchTerm,
      "",
      "",
      "",
      "",
      "",
      "",
      "",
    ]
      .map(csvEscape)
      .join(",")
  );
  fs.writeFileSync(
    path.join(TEMPLATES_DIR, "hbp_rates_priority.csv"),
    [header, ...rows].join("\n"),
    "utf8"
  );
}

function readManualCsv(csvPath: string): ParsedManualCsvRow[] {
  const raw = fs.readFileSync(csvPath, "utf8").trim();
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const reqCols = ["package_code", "procedure_code", "procedure_name", "nrp"];
  for (const col of reqCols) {
    if (!headers.includes(col)) {
      throw new Error(`Manual HBP CSV missing required column: ${col}`);
    }
  }

  const idx = (name: string) => headers.indexOf(name);
  const rows: ParsedManualCsvRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const pkg = cols[idx("package_code")] || "";
    const code = cols[idx("procedure_code")] || "";
    const name = cols[idx("procedure_name")] || "";
    const nrp = Number(cols[idx("nrp")]);
    if (!pkg || !code || !name || !Number.isFinite(nrp) || nrp <= 0) {
      continue;
    }
    const specIdx = idx("specialty");
    const t1Idx = idx("tier1_x");
    const t2Idx = idx("tier2_y");
    const t3Idx = idx("tier3_z");
    const pgIdx = idx("source_page");
    const verIdx = idx("hbp_version");
    const urlIdx = idx("source_url");

    const t1 = t1Idx >= 0 && cols[t1Idx] ? Number(cols[t1Idx]) : null;
    const t2 = t2Idx >= 0 && cols[t2Idx] ? Number(cols[t2Idx]) : null;
    const t3 = t3Idx >= 0 && cols[t3Idx] ? Number(cols[t3Idx]) : null;
    const pg = pgIdx >= 0 && cols[pgIdx] ? Number.parseInt(cols[pgIdx], 10) : null;

    rows.push({
      package_code: pkg,
      procedure_code: code,
      specialty: specIdx >= 0 && cols[specIdx] ? cols[specIdx] : "General Surgery",
      procedure_name: name,
      nrp,
      tier1_x: t1 !== null && Number.isFinite(t1) ? t1 : null,
      tier2_y: t2 !== null && Number.isFinite(t2) ? t2 : null,
      tier3_z: t3 !== null && Number.isFinite(t3) ? t3 : null,
      source_page: pg !== null && Number.isFinite(pg) ? pg : null,
      hbp_version: verIdx >= 0 && cols[verIdx] ? cols[verIdx] : "HBP-2022",
      source_url:
        urlIdx >= 0 && cols[urlIdx]
          ? cols[urlIdx]
          : "https://pmjay.gov.in/sites/default/files/2022-04/HBP%202022%20..pdf",
    });
  }
  return rows;
}

export async function runHbpAndTreatmentsImport(
  client: PoolClient
): Promise<HbpImportResult> {
  fs.mkdirSync(SOURCES_DIR, { recursive: true });
  fs.mkdirSync(TEMPLATES_DIR, { recursive: true });
  fs.mkdirSync(REVIEW_DIR, { recursive: true });

  const treatments = build100Treatments();
  const attempts: HbpAttemptLog[] = [];

  const localPdfPath = path.join(SOURCES_DIR, "hbp2022.pdf");
  const localCsvPath = path.join(SOURCES_DIR, "hbp_rates_manual.csv");

  let mode: HbpImportResult["mode"] = "fallback_modeled";
  let manualRows: ParsedManualCsvRow[] = [];

  // Step 1: Check local manual CSV or PDF
  if (fs.existsSync(localCsvPath)) {
    try {
      manualRows = readManualCsv(localCsvPath);
      if (manualRows.length > 0) {
        mode = "official_csv";
        attempts.push({
          url: "file://db/sources/hbp_rates_manual.csv",
          httpStatus: "LOCAL",
          bytes: fs.statSync(localCsvPath).size,
          sha256: crypto
            .createHash("sha256")
            .update(fs.readFileSync(localCsvPath))
            .digest("hex"),
          outcome: `Loaded ${manualRows.length} validated manual HBP rows`,
        });
      }
    } catch (err) {
      attempts.push({
        url: "file://db/sources/hbp_rates_manual.csv",
        httpStatus: "LOCAL_INVALID",
        bytes: fs.statSync(localCsvPath).size,
        sha256: null,
        outcome: err instanceof Error ? err.message : "CSV parse failed",
      });
    }
  } else if (fs.existsSync(localPdfPath)) {
    const buf = fs.readFileSync(localPdfPath);
    const val = await validateHbpPdfBuffer(buf);
    attempts.push({
      url: "file://db/sources/hbp2022.pdf",
      httpStatus: "LOCAL",
      bytes: buf.length,
      sha256: crypto.createHash("sha256").update(buf).digest("hex"),
      outcome: `${val.valid ? "VALID" : "INVALID"} (${val.pages} pages): ${val.reason}`,
    });
  }

  // Step 2: Polite network acquisition attempts if still in fallback mode (skippable via --skip-download)
  if (mode === "fallback_modeled" && !process.argv.includes("--skip-download")) {
    const directUrlA =
      "https://pmjay.gov.in/sites/default/files/2022-04/HBP%202022%20..pdf";
    const candidates: string[] = [directUrlA];

    // 2b: Discover links from pmjay.gov.in/hospital/hbc
    const hbcRes = await fetchWithPoliteRetry("https://pmjay.gov.in/hospital/hbc");
    if ("buffer" in hbcRes) {
      attempts.push({
        url: "https://pmjay.gov.in/hospital/hbc",
        httpStatus: hbcRes.status,
        bytes: hbcRes.buffer.length,
        sha256: hbcRes.sha256,
        outcome: "HTML index scanned for PDF rate-list links",
      });
      const html = hbcRes.buffer.toString("utf8");
      const matches = [...html.matchAll(/href=["']([^"']*HBP[^"']*\.pdf)["']/gi)];
      for (const m of matches.slice(0, 3)) {
        try {
          const abs = new URL(m[1], "https://pmjay.gov.in/hospital/hbc").toString();
          if (!candidates.includes(abs)) candidates.push(abs);
        } catch {}
      }
    } else {
      attempts.push({
        url: "https://pmjay.gov.in/hospital/hbc",
        httpStatus: hbcRes.status,
        bytes: 0,
        sha256: null,
        outcome: hbcRes.error,
      });
    }

    // 2c: Check nha.gov.in for HBP rate list links
    const nhaRes = await fetchWithPoliteRetry("https://nha.gov.in/PM-JAY");
    if ("buffer" in nhaRes) {
      attempts.push({
        url: "https://nha.gov.in/PM-JAY",
        httpStatus: nhaRes.status,
        bytes: nhaRes.buffer.length,
        sha256: nhaRes.sha256,
        outcome: "HTML index checked for HBP rate documents",
      });
      const html = nhaRes.buffer.toString("utf8");
      const matches = [...html.matchAll(/href=["']([^"']*hbp[^"']*\.pdf)["']/gi)];
      for (const m of matches.slice(0, 2)) {
        try {
          const abs = new URL(m[1], "https://nha.gov.in/PM-JAY").toString();
          if (!candidates.includes(abs)) candidates.push(abs);
        } catch {}
      }
    } else {
      attempts.push({
        url: "https://nha.gov.in/PM-JAY",
        httpStatus: nhaRes.status,
        bytes: 0,
        sha256: null,
        outcome: nhaRes.error,
      });
    }

    // Try candidate PDF downloads politely
    for (const url of candidates) {
      await sleep(900);
      const res = await fetchWithPoliteRetry(url);
      if ("buffer" in res && res.status === 200) {
        const val = await validateHbpPdfBuffer(res.buffer);
        attempts.push({
          url,
          httpStatus: res.status,
          bytes: res.buffer.length,
          sha256: res.sha256,
          outcome: val.valid
            ? `Validated HBP PDF (${val.pages} pages)`
            : `Rejected download: ${val.reason}`,
        });
        if (val.valid) {
          fs.writeFileSync(localPdfPath, res.buffer);
          mode = "official_pdf";
          break;
        }
      } else {
        attempts.push({
          url,
          httpStatus: res.status,
          bytes: "buffer" in res ? res.buffer.length : 0,
          sha256: "sha256" in res ? res.sha256 : null,
          outcome: "error" in res ? res.error : `HTTP ${res.status} not usable`,
        });
      }
    }
  }

  // Always write/refresh the 60-procedure manual completion template cleanly
  writePriorityTemplate(treatments);

  // Build hbp_rates rows (official if manual CSV validated; otherwise illustrative fallback)
  let hbpRowsToInsert: Array<{
    id: string;
    package_code: string;
    procedure_code: string;
    specialty: string;
    procedure_name: string;
    nrp: number;
    tier1_x: number;
    tier2_y: number;
    tier3_z: number;
    hbp_version: string;
    source_page: number | null;
    inconsistent_tiers: boolean;
    source_id: string;
    provenance: "official" | "modeled";
    confidence: number;
    verified_at: string | null;
    notes: string;
  }> = [];

  if (mode === "official_csv" && manualRows.length > 0) {
    hbpRowsToInsert = manualRows.map((r) => {
      const t1 = r.tier1_x ?? r.nrp;
      const t2 = r.tier2_y ?? r.nrp;
      const t3 = r.tier3_z ?? r.nrp;
      // Flag (never auto-fix) if higher tier rate is unexpectedly lower than lower tier
      const inconsistent = t1 < t2 || t2 < t3;
      return {
        id: `hbp-${r.procedure_code}`,
        package_code: r.package_code,
        procedure_code: r.procedure_code,
        specialty: r.specialty,
        procedure_name: r.procedure_name,
        nrp: r.nrp,
        tier1_x: t1,
        tier2_y: t2,
        tier3_z: t3,
        hbp_version: r.hbp_version,
        source_page: r.source_page,
        inconsistent_tiers: inconsistent,
        source_id: "src-hbp-nha",
        provenance: "official",
        confidence: 1.0,
        verified_at: new Date().toISOString(),
        notes: `Imported from validated official HBP CSV (${r.source_url})`,
      };
    });
  } else {
    // Fallback modeled mode — strictly marked provenance='modeled', NEVER 'official'
    hbpRowsToInsert = treatments.map((t) => {
      const nrp = t.pmjayCovered
        ? Math.round(t.basePrice * Math.max(0.65, t.coveredShare || 0.72))
        : t.basePrice;
      const tier1_x = Math.round(nrp * 1.1);
      const tier2_y = nrp;
      const tier3_z = Math.round(nrp * 0.9);
      return {
        id: `hbp-${t.hbpProcedureCode}`,
        package_code: t.hbpPackageCode,
        procedure_code: t.hbpProcedureCode,
        specialty: t.specialty,
        procedure_name: t.name,
        nrp,
        tier1_x,
        tier2_y,
        tier3_z,
        hbp_version: "PENDING-HBP-2022",
        source_page: null,
        inconsistent_tiers: tier1_x < tier2_y || tier2_y < tier3_z,
        source_id: "src-modeled-ref",
        provenance: "modeled",
        confidence: 0.5,
        verified_at: null,
        notes: "Illustrative reference price (official HBP import pending)",
      };
    });
  }

  for (const r of hbpRowsToInsert) {
    await client.query(
      `INSERT INTO hbp_rates (
         id, package_code, procedure_code, specialty, procedure_name,
         nrp, tier1_x, tier2_y, tier3_z, implant_cost, hbp_version,
         source_page, inconsistent_tiers, source_id, provenance, confidence, verified_at, notes
       )
       VALUES (
         $1, $2, $3, $4, $5,
         $6, $7, $8, $9, 0, $10,
         $11, $12, $13, $14::provenance_type, $15, $16, $17
       )
       ON CONFLICT (id) DO UPDATE SET
         package_code = EXCLUDED.package_code,
         procedure_code = EXCLUDED.procedure_code,
         specialty = EXCLUDED.specialty,
         procedure_name = EXCLUDED.procedure_name,
         nrp = EXCLUDED.nrp,
         tier1_x = EXCLUDED.tier1_x,
         tier2_y = EXCLUDED.tier2_y,
         tier3_z = EXCLUDED.tier3_z,
         hbp_version = EXCLUDED.hbp_version,
         source_page = EXCLUDED.source_page,
         inconsistent_tiers = EXCLUDED.inconsistent_tiers,
         source_id = EXCLUDED.source_id,
         provenance = EXCLUDED.provenance,
         confidence = EXCLUDED.confidence,
         verified_at = EXCLUDED.verified_at,
         notes = EXCLUDED.notes;`,
      [
        r.id,
        r.package_code,
        r.procedure_code,
        r.specialty,
        r.procedure_name,
        r.nrp,
        r.tier1_x,
        r.tier2_y,
        r.tier3_z,
        r.hbp_version,
        r.source_page,
        r.inconsistent_tiers,
        r.source_id,
        r.provenance,
        r.confidence,
        r.verified_at,
        r.notes,
      ]
    );
  }

  // B6: Upsert all 100 treatments & map to hbp_rates in treatment_hbp_map
  const hbpByCode = new Map(hbpRowsToInsert.map((r) => [r.procedure_code, r]));
  let mappingsCount = 0;

  for (const t of treatments) {
    const matchedHbp = hbpByCode.get(t.hbpProcedureCode);
    const tProvenance =
      matchedHbp?.provenance === "official" ? "official" : "modeled";
    const tSource =
      tProvenance === "official" ? "src-hbp-nha" : "src-modeled-ref";
    const tConf = tProvenance === "official" ? 0.95 : 0.6;

    await client.query(
      `INSERT INTO treatments (
         id, name, specialty, category, sensitive, hbp_procedure_codes, base_price, typical_stay_days,
         breakdown, pmjay_covered, covered_share, is_core_20,
         source_id, provenance, confidence, verified_at, notes
       )
       VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8,
         $9::jsonb, $10, $11, $12,
         $13, $14::provenance_type, $15, $16, $17
       )
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         specialty = EXCLUDED.specialty,
         category = EXCLUDED.category,
         sensitive = EXCLUDED.sensitive,
         hbp_procedure_codes = EXCLUDED.hbp_procedure_codes,
         base_price = EXCLUDED.base_price,
         typical_stay_days = EXCLUDED.typical_stay_days,
         breakdown = EXCLUDED.breakdown,
         pmjay_covered = EXCLUDED.pmjay_covered,
         covered_share = EXCLUDED.covered_share,
         is_core_20 = EXCLUDED.is_core_20,
         source_id = EXCLUDED.source_id,
         provenance = EXCLUDED.provenance,
         confidence = EXCLUDED.confidence,
         verified_at = EXCLUDED.verified_at,
         notes = EXCLUDED.notes;`,
      [
        t.id,
        t.name,
        t.specialty,
        t.category,
        t.sensitive,
        [t.hbpProcedureCode],
        t.basePrice,
        t.typicalStayDays,
        JSON.stringify(t.breakdown),
        t.pmjayCovered,
        t.coveredShare,
        t.isCore20,
        tSource,
        tProvenance,
        tConf,
        tProvenance === "official" ? new Date().toISOString() : null,
        tProvenance === "official"
          ? "Mapped to verified official HBP rate schedule."
          : "Illustrative reference price (official HBP import pending).",
      ]
    );

    if (matchedHbp) {
      await client.query(
        `INSERT INTO treatment_hbp_map (
           treatment_id, hbp_rate_id, procedure_code, justification,
           source_id, provenance, confidence, notes
         )
         VALUES (
           $1, $2, $3, $4,
           $5, 'derived', 0.80, 'Clinically mapped treatment to HBP procedure taxonomy.'
         )
         ON CONFLICT (treatment_id, hbp_rate_id) DO UPDATE SET
           justification = EXCLUDED.justification;`,
        [
          t.id,
          matchedHbp.id,
          matchedHbp.procedure_code,
          t.hbpJustification,
          tSource,
        ]
      );
      mappingsCount++;
    }
  }

  // Write /db/review/hbp_sample.csv (25 random sample rows for manual review)
  const shuffled = [...hbpRowsToInsert].sort((a, b) =>
    crypto
      .createHash("md5")
      .update(a.id)
      .digest("hex")
      .localeCompare(crypto.createHash("md5").update(b.id).digest("hex"))
  );
  const sample25 = shuffled.slice(0, 25);
  const reviewHeader = [
    "id",
    "package_code",
    "procedure_code",
    "specialty",
    "procedure_name",
    "nrp",
    "tier1_x",
    "tier2_y",
    "tier3_z",
    "inconsistent_tiers",
    "provenance",
    "notes",
  ].join(",");
  const reviewLines = sample25.map((r) =>
    [
      r.id,
      r.package_code,
      r.procedure_code,
      r.specialty,
      r.procedure_name,
      r.nrp,
      r.tier1_x,
      r.tier2_y,
      r.tier3_z,
      r.inconsistent_tiers,
      r.provenance,
      r.notes,
    ]
      .map(csvEscape)
      .join(",")
  );
  fs.writeFileSync(
    path.join(REVIEW_DIR, "hbp_sample.csv"),
    [reviewHeader, ...reviewLines].join("\n"),
    "utf8"
  );

  console.log("\n=== B5 HBP Sample (25 Rows for Manual Review -> /db/review/hbp_sample.csv) ===");
  for (const r of sample25) {
    console.log(
      `  [${r.provenance}] ${r.procedure_code.padEnd(10)} ${r.procedure_name.slice(0, 42).padEnd(44)} NRP=INR ${r.nrp} (X=${r.tier1_x}/Y=${r.tier2_y}/Z=${r.tier3_z})`
    );
  }

  return {
    mode,
    attempts,
    hbpRatesCount: hbpRowsToInsert.length,
    treatmentsCount: treatments.length,
    mappingsCount,
    inconsistentTiersCount: hbpRowsToInsert.filter((r) => r.inconsistent_tiers).length,
  };
}

// Allow standalone re-running via `npm run db:import-hbp`
if (require.main === module) {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error("Missing DATABASE_URL");
    process.exit(1);
  }
  const pool = new Pool({
    connectionString: databaseUrl,
    ssl:
      databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1")
        ? false
        : { rejectUnauthorized: false },
  });
  pool
    .connect()
    .then(async (client) => {
      try {
        const res = await runHbpAndTreatmentsImport(client);
        console.log("\nHBP Import Summary:", JSON.stringify(res, null, 2));
      } finally {
        client.release();
        await pool.end();
      }
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
