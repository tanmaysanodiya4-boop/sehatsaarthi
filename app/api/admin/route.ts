import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { getServerFlags, queryDb } from "@/lib/db";
import {
  DEFAULT_QUALITY_WEIGHTS,
  computeQualityScore,
  type QualityWeights,
} from "@/lib/qualityIndex";

function isAuthorized(req: NextRequest): boolean {
  const { adminPasscode } = getServerFlags();
  const supplied = req.headers.get("x-admin-passcode")?.trim() || "";
  return Boolean(supplied && supplied === adminPasscode);
}

async function logAudit(
  action: string,
  targetTable: string,
  targetId: string,
  changes: Record<string, unknown>
) {
  await queryDb(
    `INSERT INTO admin_audit_log (actor, action, target_table, target_id, changes, source_id, provenance, confidence, verified_at)
     VALUES ('admin', $1, $2, $3, $4::jsonb, 'src-mp-census-derived', 'derived', 1.0, now());`,
    [action, targetTable, targetId, JSON.stringify(changes)]
  );
}

/**
 * Server-side passcode-protected Admin API (GET lists queues, assumptions,
 * facilities, audit log; POST executes CRUD, verification, recompute, and CSV export).
 */
export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized admin passcode" }, { status: 401 });
  }

  const q = req.nextUrl.searchParams.get("q")?.trim() || "";
  const exportKind = req.nextUrl.searchParams.get("export");

  if (exportKind === "assumptions") {
    const aRes = await queryDb<{
      id: string;
      kind: string;
      key: string;
      low: string;
      high: string;
      rationale: string;
    }>("SELECT id, kind, key, low::text, high::text, rationale FROM pricing_assumptions ORDER BY kind, key;");
    const lines = [
      "id,kind,key,low,high,rationale",
      ...(aRes.ok ? aRes.rows : []).map(
        (r) =>
          `"${r.id}","${r.kind}","${r.key}",${r.low},${r.high},"${r.rationale.replace(/"/g, '""')}"`
      ),
    ];
    return new NextResponse(lines.join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="sehatsaarthi-assumptions.csv"',
      },
    });
  }

  if (exportKind === "facilities") {
    const fExp = await queryDb<{
      id: string;
      name_display: string;
      facility_type: string;
      care_level: number;
      phone: string | null;
      provenance: string;
      confidence: number;
    }>(
      "SELECT id, name_display, facility_type::text, care_level, phone, provenance::text, confidence FROM facilities ORDER BY care_level DESC, id LIMIT 500;"
    );
    const lines = [
      "id,name_display,facility_type,care_level,phone,provenance,confidence",
      ...(fExp.ok ? fExp.rows : []).map(
        (r) =>
          `"${r.id}","${r.name_display.replace(/"/g, '""')}","${r.facility_type}",${r.care_level},"${r.phone ?? ""}","${r.provenance}",${r.confidence}`
      ),
    ];
    return new NextResponse(lines.join("\n"), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="sehatsaarthi-facilities-top500.csv"',
      },
    });
  }

  const [facRes, assRes, repRes, audRes, docRes] = await Promise.all([
    queryDb<{
      id: string;
      name_display: string;
      facility_type: string;
      care_level: number;
      phone: string | null;
      district_id: string;
      provenance: string;
      confidence: number;
      verified_at: string | null;
      pmjay_empanelled: boolean | null;
      quality_index: string | null;
    }>(
      `SELECT
         f.id, f.name_display, f.facility_type::text, f.care_level, f.phone, f.district_id,
         f.provenance::text, f.confidence, f.verified_at,
         pe.empanelled AS pmjay_empanelled, qs.quality_index::text
       FROM facilities f
       LEFT JOIN pmjay_empanelment pe ON pe.facility_id = f.id
       LEFT JOIN quality_scores qs ON qs.facility_id = f.id
       WHERE ($1 = '' OR f.name_display ILIKE '%' || $1 || '%' OR f.id ILIKE '%' || $1 || '%')
       ORDER BY f.care_level DESC, qs.quality_index DESC NULLS LAST
       LIMIT 35;`,
      [q]
    ),
    queryDb<{
      id: string;
      kind: string;
      key: string;
      low: string;
      high: string;
      rationale: string;
      editable: boolean;
    }>("SELECT id, kind, key, low::text, high::text, rationale, editable FROM pricing_assumptions ORDER BY kind, key;"),
    queryDb<{
      id: string;
      facility_id: string | null;
      field: string;
      message: string;
      status: string;
      created_at: string;
    }>("SELECT id::text, facility_id, field, message, status, created_at FROM data_reports ORDER BY created_at DESC LIMIT 40;"),
    queryDb<{
      id: string;
      actor: string;
      action: string;
      target_table: string;
      target_id: string;
      changes: unknown;
      created_at: string;
    }>("SELECT id::text, actor, action, target_table, target_id, changes, created_at FROM admin_audit_log ORDER BY created_at DESC LIMIT 40;"),
    queryDb<{
      id: string;
      display_name: string;
      specialty: string;
      qualification: string;
      consultation_fee: number;
      is_demo: boolean;
    }>("SELECT id, display_name, specialty, qualification, consultation_fee, is_demo FROM doctors ORDER BY id LIMIT 25;"),
  ]);

  const readReviewCsv = (file: string) => {
    const p = path.resolve(process.cwd(), "db/review", file);
    if (!fs.existsSync(p)) return [];
    return fs
      .readFileSync(p, "utf8")
      .split(/\r?\n/)
      .filter(Boolean)
      .slice(0, 30);
  };

  return NextResponse.json({
    ok: facRes.ok,
    facilities: facRes.ok ? facRes.rows : [],
    assumptions: assRes.ok
      ? assRes.rows.map((a) => ({ ...a, low: Number(a.low), high: Number(a.high) }))
      : [],
    reports: repRes.ok ? repRes.rows : [],
    auditLog: audRes.ok ? audRes.rows : [],
    doctors: docRes.ok ? docRes.rows : [],
    reviewMatchesCsv: readReviewCsv("matches.csv"),
    reviewHbpCsv: readReviewCsv("hbp_sample.csv"),
  });
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Unauthorized admin passcode" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const action = body.action as string;

    if (action === "update_facility") {
      const { id, name_display, phone, care_level, mark_verified, pmjay_empanelled } = body;
      if (!id) return NextResponse.json({ error: "Missing facility id" }, { status: 400 });

      await queryDb(
        `UPDATE facilities SET
           name_display = COALESCE($2, name_display),
           phone = COALESCE($3, phone),
           care_level = COALESCE($4, care_level),
           provenance = CASE WHEN $5 IS TRUE THEN 'official'::provenance_type ELSE provenance END,
           confidence = CASE WHEN $5 IS TRUE THEN 1.0 ELSE confidence END,
           verified_at = CASE WHEN $5 IS TRUE THEN now() ELSE verified_at END,
           updated_at = now()
         WHERE id = $1;`,
        [id, name_display || null, phone ?? null, care_level ? Number(care_level) : null, Boolean(mark_verified)]
      );

      if (pmjay_empanelled === true || pmjay_empanelled === false || pmjay_empanelled === null) {
        await queryDb(
          `UPDATE pmjay_empanelment SET
             empanelled = $2,
             provenance = CASE WHEN $2 IS NOT NULL THEN 'official'::provenance_type ELSE 'derived'::provenance_type END,
             confidence = CASE WHEN $2 IS NOT NULL THEN 1.0 ELSE 0.0 END,
             verified_at = CASE WHEN $2 IS NOT NULL THEN now() ELSE NULL END
           WHERE facility_id = $1;`,
          [id, pmjay_empanelled]
        );
      }

      await logAudit("UPDATE_FACILITY", "facilities", id, {
        name_display,
        phone,
        care_level,
        mark_verified,
        pmjay_empanelled,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "upsert_assumption") {
      const { id, low, high, rationale } = body;
      if (!id) return NextResponse.json({ error: "Missing assumption id" }, { status: 400 });
      await queryDb(
        "UPDATE pricing_assumptions SET low = $2, high = $3, rationale = COALESCE($4, rationale) WHERE id = $1;",
        [id, Number(low), Number(high), rationale || null]
      );
      await logAudit("UPDATE_ASSUMPTION", "pricing_assumptions", id, { low, high, rationale });
      return NextResponse.json({ ok: true });
    }

    if (action === "create_demo_doctor") {
      const { facilityId, displayName, specialty, qualification, fee } = body;
      if (!facilityId || !displayName || !specialty) {
        return NextResponse.json({ error: "Missing doctor fields" }, { status: 400 });
      }
      const docId = `doc-adm-${Date.now()}`;
      await queryDb(
        `INSERT INTO doctors (id, display_name, gender, specialty, qualification, experience_years, languages, consultation_fee, is_demo, source_id, provenance, confidence, notes)
         VALUES ($1, $2, 'Unspecified', $3, $4, 8, ARRAY['Hindi','English'], $5, TRUE, 'src-demo-seed', 'demo', 0.5, 'Added via Admin (Demo profile)');`,
        [docId, displayName, specialty, qualification || "MBBS", Number(fee) || 300]
      );
      await queryDb(
        `INSERT INTO doctor_affiliations (doctor_id, facility_id, role, source_id, provenance, confidence)
         VALUES ($1, $2, 'Consultant', 'src-demo-seed', 'demo', 0.5) ON CONFLICT DO NOTHING;`,
        [docId, facilityId]
      );
      await logAudit("CREATE_DEMO_DOCTOR", "doctors", docId, { facilityId, displayName, specialty, fee });
      return NextResponse.json({ ok: true, docId });
    }

    if (action === "resolve_report") {
      const { id, status } = body;
      await queryDb(
        "UPDATE data_reports SET status = $2, verified_at = now() WHERE id = $1::bigint;",
        [id, status === "dismissed" ? "dismissed" : "resolved"]
      );
      await logAudit("RESOLVE_REPORT", "data_reports", String(id), { status });
      return NextResponse.json({ ok: true });
    }

    if (action === "recompute_quality_index") {
      // Load editable quality weights from pricing_assumptions
      const wRes = await queryDb<{ key: string; low: string }>(
        "SELECT key, low::text FROM pricing_assumptions WHERE kind = 'quality_weight';"
      );
      const weights: QualityWeights = { ...DEFAULT_QUALITY_WEIGHTS };
      if (wRes.ok) {
        for (const r of wRes.rows) {
          if (r.key in weights) {
            weights[r.key as keyof QualityWeights] = Number(r.low);
          }
        }
      }

      // Recompute across top 500 prioritized facilities (plus all flagged/verified ones)
      const qRows = await queryDb<{
        facility_id: string;
        nabh_status: string | null;
        pmjay_emp: boolean | null;
        dept_cnt: string;
        doc_cnt: string;
        svcs: string[] | null;
      }>(`
        SELECT
          f.id AS facility_id,
          acc.status AS nabh_status,
          pe.empanelled AS pmjay_emp,
          (SELECT COUNT(*) FROM departments d WHERE d.facility_id = f.id)::text AS dept_cnt,
          (SELECT COUNT(*) FROM doctor_affiliations da WHERE da.facility_id = f.id)::text AS doc_cnt,
          (SELECT ARRAY_AGG(fs.service::text) FROM facility_services fs WHERE fs.facility_id = f.id AND fs.available IS TRUE) AS svcs
        FROM facilities f
        LEFT JOIN accreditations acc ON acc.facility_id = f.id AND acc.body = 'NABH'
        LEFT JOIN pmjay_empanelment pe ON pe.facility_id = f.id
        ORDER BY CASE WHEN f.verified_at IS NOT NULL THEN 0 ELSE 1 END, f.care_level DESC
        LIMIT 500;
      `);

      let updated = 0;
      if (qRows.ok) {
        const fids: string[] = [];
        const qis: number[] = [];
        const comps: string[] = [];
        const confs: number[] = [];
        for (const row of qRows.rows) {
          const s = new Set(row.svcs ?? []);
          const computed = computeQualityScore(
            {
              nabhVerified: row.nabh_status === "accredited" ? true : null,
              pmjayQualityVerified: null,
              pmjayEmpanelled: row.pmjay_emp,
              emergency24x7: s.has("emergency_24x7") ? true : null,
              icuAvailable: s.has("icu") ? true : null,
              nicuAvailable: s.has("nicu") ? true : null,
              bloodBankAvailable: s.has("blood_bank") ? true : null,
              ambulanceAvailable: s.has("ambulance") ? true : null,
              ctAvailable: s.has("ct") ? true : null,
              mriAvailable: s.has("mri") ? true : null,
              labAvailable: s.has("lab") ? true : null,
              departmentCount: Number(row.dept_cnt),
              doctorCount: Number(row.doc_cnt),
            },
            weights
          );
          fids.push(row.facility_id);
          qis.push(computed.qualityIndex);
          comps.push(JSON.stringify(computed.components));
          confs.push(computed.confidence);
        }

        if (fids.length > 0) {
          await queryDb(
            `UPDATE quality_scores qs SET
               quality_index = u.qi,
               components = u.comp::jsonb,
               confidence = u.conf,
               computed_at = now()
             FROM UNNEST($1::text[], $2::numeric[], $3::text[], $4::float8[]) AS u(fid, qi, comp, conf)
             WHERE qs.facility_id = u.fid;`,
            [fids, qis, comps, confs]
          );
          updated = fids.length;
        }
      }

      await logAudit("RECOMPUTE_QUALITY_INDEX", "quality_scores", "batch_500", {
        updatedCount: updated,
        weights,
      });
      return NextResponse.json({ ok: true, updated });
    }

    return NextResponse.json({ error: "Unsupported admin action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Admin operation error" },
      { status: 500 }
    );
  }
}
