import fs from "node:fs";
import path from "node:path";
import { after, NextRequest, NextResponse } from "next/server";
import { sendClaimDecision } from "@/lib/mailer";
import { queryDb } from "@/lib/db";
import { getServerAuthUser } from "@/lib/supabase/server";
import {
  DEFAULT_QUALITY_WEIGHTS,
  computeQualityScore,
  type QualityWeights,
} from "@/lib/qualityIndex";

async function requireAdmin() {
  const user = await getServerAuthUser();
  if (!user || user.role !== "admin") {
    return null;
  }
  return user;
}

async function logAudit(
  actor: string,
  action: string,
  targetTable: string,
  targetId: string,
  changes: Record<string, unknown>
) {
  await queryDb(
    `INSERT INTO admin_audit_log (actor, action, target_table, target_id, changes, source_id, provenance, confidence, verified_at)
     VALUES ($1, $2, $3, $4, $5::jsonb, 'src-mp-census-derived', 'derived', 1.0, now());`,
    [actor, action, targetTable, targetId, JSON.stringify(changes)]
  );
}

/**
 * Role-protected Admin API (requires authenticated user with profiles.role = 'admin').
 * Handles claims queue, facilities, users/roles, pricing assumptions, data reports, and audit log.
 */
export async function GET(req: NextRequest) {
  const adminUser = await requireAdmin();
  if (!adminUser) {
    return NextResponse.json(
      { error: "Admin role authentication required." },
      { status: 403 }
    );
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

  const [claimsRes, usersRes, facRes, assRes, repRes, audRes, docRes] =
    await Promise.all([
      queryDb<{
        id: string;
        user_id: string;
        applicant_name: string | null;
        facility_id: string;
        facility_name: string | null;
        registration_no: string;
        contact_phone: string;
        status: string;
        note: string | null;
        created_at: string;
        reviewed_at: string | null;
      }>(`
        SELECT
          hc.id::text,
          hc.user_id::text,
          p.full_name AS applicant_name,
          hc.facility_id,
          f.name_display AS facility_name,
          hc.registration_no,
          hc.contact_phone,
          hc.status::text,
          hc.note,
          hc.created_at,
          hc.reviewed_at
        FROM public.hospital_claims hc
        LEFT JOIN public.profiles p ON p.id = hc.user_id
        LEFT JOIN public.facilities f ON f.id = hc.facility_id
        ORDER BY CASE WHEN hc.status = 'pending' THEN 0 ELSE 1 END, hc.created_at DESC
        LIMIT 50;
      `),
      queryDb<{
        id: string;
        role: string;
        full_name: string;
        phone: string | null;
        facility_id: string | null;
        facility_name: string | null;
        created_at: string;
      }>(`
        SELECT
          p.id::text,
          p.role::text,
          p.full_name,
          p.phone,
          p.facility_id,
          f.name_display AS facility_name,
          p.created_at
        FROM public.profiles p
        LEFT JOIN public.facilities f ON f.id = p.facility_id
        ORDER BY p.created_at DESC
        LIMIT 60;
      `),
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
      }>("SELECT id::text, actor, action, target_table, target_id, changes, created_at FROM admin_audit_log ORDER BY created_at DESC LIMIT 50;"),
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
    adminEmail: adminUser.email,
    claims: claimsRes.ok ? claimsRes.rows : [],
    users: usersRes.ok ? usersRes.rows : [],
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
  const adminUser = await requireAdmin();
  if (!adminUser) {
    return NextResponse.json(
      { error: "Admin role authentication required." },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const action = body.action as string;

    if (action === "review_claim") {
      const { claimId, decision, note } = body as {
        claimId?: string;
        decision?: "approved" | "rejected";
        note?: string;
      };
      if (!claimId || (decision !== "approved" && decision !== "rejected")) {
        return NextResponse.json({ error: "Invalid claim review payload" }, { status: 400 });
      }

      // One statement: the claim, the staff role and the hospital badge change together or
      // not at all. Only a pending claim can be decided, and an admin never loses the admin role.
      const claimRes = await queryDb<{
        user_id: string;
        facility_id: string;
        facility_name: string | null;
        email: string | null;
      }>(
        `WITH claim AS (
           UPDATE public.hospital_claims
              SET status = $2::claim_status_enum,
                  reviewed_by = $3,
                  reviewed_at = now(),
                  note = COALESCE(NULLIF($4, ''), note)
            WHERE id = $1::bigint AND status = 'pending'
            RETURNING user_id, facility_id
         ), staff AS (
           UPDATE public.profiles p
              SET role = CASE WHEN p.role = 'admin' THEN p.role ELSE 'hospital_staff'::app_role_enum END,
                  facility_id = claim.facility_id,
                  updated_at = now()
             FROM claim
            WHERE p.id = claim.user_id AND $2 = 'approved'
         ), badge AS (
           UPDATE public.facilities f
              SET provenance = 'hospital_verified'::provenance_type,
                  verified_at = now(),
                  confidence = GREATEST(f.confidence, 0.95),
                  updated_at = now()
             FROM claim
            WHERE f.id = claim.facility_id AND $2 = 'approved'
         )
         SELECT claim.user_id::text, claim.facility_id, f.name_display AS facility_name, u.email
           FROM claim
           LEFT JOIN public.facilities f ON f.id = claim.facility_id
           LEFT JOIN auth.users u ON u.id = claim.user_id;`,
        [claimId, decision, adminUser.id, note ?? ""]
      );
      if (!claimRes.ok) {
        return NextResponse.json({ error: "Could not save the decision. Please try again." }, { status: 503 });
      }
      const claim = claimRes.rows[0];
      if (!claim) {
        return NextResponse.json({ error: "Claim not found or already reviewed" }, { status: 404 });
      }
      const staffEmail = claim.email;
      if (staffEmail) {
        after(() => sendClaimDecision(staffEmail, claim.facility_name ?? "Hospital", decision === "approved"));
      }

      await logAudit(adminUser.email || adminUser.id, "REVIEW_HOSPITAL_CLAIM", "hospital_claims", claimId, {
        decision,
        facilityId: claim.facility_id,
        applicantId: claim.user_id,
        note,
      });

      return NextResponse.json({ ok: true, decision });
    }

    if (action === "update_user_role") {
      const { userId, role, facilityId } = body as {
        userId?: string;
        role?: string;
        facilityId?: string | null;
      };
      if (
        !userId ||
        (role !== "patient" && role !== "hospital_staff" && role !== "admin")
      ) {
        return NextResponse.json({ error: "Invalid user role update" }, { status: 400 });
      }
      await queryDb(
        `UPDATE public.profiles
            SET role = $2::app_role_enum,
                facility_id = $3,
                updated_at = now()
          WHERE id = $1;`,
        [userId, role, role === "hospital_staff" ? facilityId || null : null]
      );
      await logAudit(adminUser.email || adminUser.id, "UPDATE_USER_ROLE", "profiles", userId, {
        role,
        facilityId,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "update_facility") {
      const { id, name_display, phone, care_level, mark_verified, pmjay_empanelled } = body;
      if (!id) return NextResponse.json({ error: "Missing facility id" }, { status: 400 });

      await queryDb(
        `UPDATE facilities SET
           name_display = COALESCE($2, name_display),
           phone = COALESCE($3, phone),
           care_level = COALESCE($4, care_level),
           provenance = CASE WHEN $5 IS TRUE THEN 'hospital_verified'::provenance_type ELSE provenance END,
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

      await logAudit(adminUser.email || adminUser.id, "UPDATE_FACILITY", "facilities", id, {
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
      await logAudit(adminUser.email || adminUser.id, "UPDATE_ASSUMPTION", "pricing_assumptions", id, {
        low,
        high,
        rationale,
      });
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
      await logAudit(adminUser.email || adminUser.id, "CREATE_DEMO_DOCTOR", "doctors", docId, {
        facilityId,
        displayName,
        specialty,
        fee,
      });
      return NextResponse.json({ ok: true, docId });
    }

    if (action === "resolve_report") {
      const { id, status } = body;
      await queryDb(
        "UPDATE data_reports SET status = $2, verified_at = now() WHERE id = $1::bigint;",
        [id, status === "dismissed" ? "dismissed" : "resolved"]
      );
      await logAudit(adminUser.email || adminUser.id, "RESOLVE_REPORT", "data_reports", String(id), {
        status,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "recompute_quality_index") {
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

      await logAudit(adminUser.email || adminUser.id, "RECOMPUTE_QUALITY_INDEX", "quality_scores", "batch_500", {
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
