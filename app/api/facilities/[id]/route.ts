import { NextRequest, NextResponse } from "next/server";
import { getHospitalById } from "@/lib/data";
import { savedHospital } from "@/lib/savedCopy";
import { getServerFlags, queryDb } from "@/lib/db";

/**
 * On-demand facility detail endpoint returning services (incl. NULL unknown),
 * departments, demo doctors ('Dr. X. Surname'), quality breakdown, accreditations,
 * PM-JAY status, and modeled vs HBP procedure prices.
 */
export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const flags = getServerFlags();

  const facRes = await queryDb<{
    id: string;
    name_display: string;
    facility_type: string;
    care_level: number;
    district_id: string;
    district_name: string;
    city_name: string | null;
    tier_label: string | null;
    lat: number;
    lng: number;
    address: string | null;
    phone: string | null;
    website: string | null;
    operator: string | null;
    location_approximate: boolean;
    provenance: string;
    confidence: number;
    verified_at: string | null;
    quality_index: string | null;
    quality_confidence: string | null;
    quality_components: unknown;
    pmjay_empanelled: boolean | null;
    nabh_status: string | null;
    demo_rating: string | null;
    demo_rating_count: number | null;
  }>(
    `SELECT
       f.id, f.name_display, f.facility_type::text, f.care_level,
       f.district_id, d.name AS district_name, c.name AS city_name, c.tier_label::text,
       f.lat, f.lng, f.address, f.phone, f.website, f.operator,
       f.location_approximate, f.provenance::text, f.confidence, f.verified_at,
       qs.quality_index::text, qs.confidence::text AS quality_confidence, qs.components AS quality_components,
       pe.empanelled AS pmjay_empanelled, acc.status AS nabh_status,
       pr.rating::text AS demo_rating, pr.count AS demo_rating_count
     FROM facilities f
     JOIN districts d ON d.id = f.district_id
     LEFT JOIN cities c ON c.id = f.city_id
     LEFT JOIN quality_scores qs ON qs.facility_id = f.id
     LEFT JOIN pmjay_empanelment pe ON pe.facility_id = f.id
     LEFT JOIN accreditations acc ON acc.facility_id = f.id AND acc.body = 'NABH'
     LEFT JOIN patient_ratings_demo pr ON pr.facility_id = f.id
     WHERE f.id = $1;`,
    [id]
  );

  if (!facRes.ok || facRes.rows.length === 0) {
    const fallback = getHospitalById(id) ?? savedHospital(id);
    if (!fallback) {
      return NextResponse.json({ error: "Facility not found" }, { status: 404 });
    }
    return NextResponse.json({
      mode: "offline",
      facility: fallback,
      services: fallback.facilities.map((s) => ({
        service: s,
        available: true,
        provenance: "modeled",
      })),
      departments: fallback.specialties.map((sp) => ({
        specialty: sp,
        fee_min: null,
        fee_max: null,
      })),
      doctors: [],
      prices: [],
    });
  }

  const [svcRes, deptRes, docRes, priceRes] = await Promise.all([
    queryDb<{ service: string; available: boolean | null; provenance: string; notes: string | null }>(
      "SELECT service::text, available, provenance::text, notes FROM facility_services WHERE facility_id = $1 ORDER BY service;",
      [id]
    ),
    queryDb<{ specialty: string; fee_min: number | null; fee_max: number | null; opd_days: string[] }>(
      "SELECT specialty, fee_min, fee_max, opd_days FROM departments WHERE facility_id = $1 ORDER BY specialty;",
      [id]
    ),
    queryDb<{
      id: string;
      display_name: string;
      gender: string;
      specialty: string;
      qualification: string;
      experience_years: number;
      languages: string[];
      consultation_fee: number;
      is_demo: boolean;
      role: string;
      opd_schedule: string | null;
      provenance: string;
    }>(
      `SELECT
         doc.id, doc.display_name, doc.gender, doc.specialty, doc.qualification,
         doc.experience_years, doc.languages, doc.consultation_fee, doc.is_demo,
         da.role, da.opd_schedule, doc.provenance::text
       FROM doctor_affiliations da
       JOIN doctors doc ON doc.id = da.doctor_id
       WHERE da.facility_id = $1
       ORDER BY doc.specialty, doc.experience_years DESC
       LIMIT 60;`,
      [id]
    ),
    queryDb<{
      procedure_id: string;
      procedure_name: string;
      specialty: string;
      room_type: string;
      price_low: string;
      price_mid: string;
      price_high: string;
      hbp_reference: string;
      basis: unknown;
      provenance: string;
    }>(
      `SELECT
         p.procedure_id, t.name AS procedure_name, t.specialty, p.room_type,
         p.price_low::text, p.price_mid::text, p.price_high::text, p.hbp_reference::text,
         p.basis, p.provenance::text
       FROM facility_procedure_prices p
       JOIN treatments t ON t.id = p.procedure_id
       WHERE p.facility_id = $1
       ORDER BY t.is_core_20 DESC, t.name, p.room_type
       LIMIT 50;`,
      [id]
    ),
  ]);

  const row = facRes.rows[0];
  return NextResponse.json({
    mode: "live",
    facility: {
      ...row,
      quality_index: row.quality_index ? Number(row.quality_index) : null,
      quality_confidence: row.quality_confidence
        ? Number(row.quality_confidence)
        : null,
      demo_rating:
        flags.showDemoRatings && row.demo_rating ? Number(row.demo_rating) : null,
      demo_rating_count:
        flags.showDemoRatings ? row.demo_rating_count : null,
    },
    services: svcRes.ok ? svcRes.rows : [],
    departments: deptRes.ok ? deptRes.rows : [],
    doctors: docRes.ok ? docRes.rows : [],
    prices: priceRes.ok
      ? priceRes.rows.map((p) => ({
          ...p,
          price_low: Number(p.price_low),
          price_mid: Number(p.price_mid),
          price_high: Number(p.price_high),
          hbp_reference: Number(p.hbp_reference),
        }))
      : [],
  });
}
