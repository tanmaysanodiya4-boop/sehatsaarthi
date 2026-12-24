import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { getServerAuthUser } from "@/lib/supabase/server";
import { maskPhone } from "@/lib/business";

async function resolvePortalScope(req: NextRequest) {
  const user = await getServerAuthUser();
  if (!user) return { errorStatus: 401 as const };
  if (user.role !== "hospital_staff" && user.role !== "admin") {
    return { errorStatus: 403 as const };
  }

  const requestedFacilityId = req.nextUrl.searchParams.get("facilityId")?.trim();
  const facilityId =
    user.role === "admin" && requestedFacilityId
      ? requestedFacilityId
      : user.facilityId;

  if (!facilityId) {
    return { errorStatus: 403 as const };
  }
  return { user, facilityId };
}

export async function GET(req: NextRequest) {
  const scope = await resolvePortalScope(req);
  if ("errorStatus" in scope) {
    return NextResponse.json(
      { error: "Authorized hospital staff session required." },
      { status: scope.errorStatus }
    );
  }
  const { user, facilityId } = scope;
  const adminView = user.role === "admin";

  await queryDb("SELECT public.expire_stale_alerts();");

  const [
    facRes,
    availRes,
    alertsRes,
    apptsRes,
    servicesRes,
    deptsRes,
    doctorsRes,
    overridesRes,
    treatmentsRes,
    eventsRes,
    medianRes,
    leadsRes,
  ] = await Promise.all([
    queryDb<{
      id: string;
      name_display: string;
      facility_type: string;
      care_level: number;
      phone: string | null;
      website: string | null;
      address: string | null;
      provenance: string;
      tier_label: string | null;
    }>(
      `SELECT f.id, f.name_display, f.facility_type::text, f.care_level, f.phone, f.website, f.address, f.provenance::text, COALESCE(c.tier_label::text, 'Y') AS tier_label
       FROM public.facilities f
       LEFT JOIN public.cities c ON c.id = f.city_id
       WHERE f.id = $1 LIMIT 1;`,
      [facilityId]
    ),
    queryDb<{
      icu_beds_free: number;
      general_beds_free: number;
      er_status: string;
      updated_at: string;
    }>(
      "SELECT icu_beds_free, general_beds_free, er_status::text, updated_at FROM public.facility_availability WHERE facility_id = $1 LIMIT 1;",
      [facilityId]
    ),
    // Strictly scoped to this facility's alert_targets
    queryDb<{
      alert_id: string;
      distance_km: number;
      target_status: string;
      reason: string | null;
      responded_at: string | null;
      condition_type: string;
      notes_short: string;
      lat: number;
      lng: number;
      contact_phone: string;
      alert_status: string;
      created_at: string;
      expires_at: string;
    }>(
      `SELECT
         t.alert_id::text,
         t.distance_km,
         t.status::text AS target_status,
         t.reason,
         t.responded_at,
         a.condition_type::text,
         a.notes_short,
         a.lat,
         a.lng,
         a.contact_phone,
         a.status::text AS alert_status,
         a.created_at,
         a.expires_at
       FROM public.alert_targets t
       JOIN public.emergency_alerts a ON a.id = t.alert_id
       WHERE t.facility_id = $1
       ORDER BY CASE WHEN t.status = 'pending' AND a.status = 'open' THEN 0 ELSE 1 END, a.created_at DESC
       LIMIT 35;`,
      [facilityId]
    ),
    queryDb<{
      id: string;
      patient_name: string;
      phone: string;
      specialty: string;
      preferred_time: string;
      status: string;
      notes: string | null;
      created_at: string;
    }>(
      `SELECT id::text, patient_name, phone, specialty, preferred_time, status, notes, created_at
       FROM public.appointment_requests
       WHERE facility_id = $1
       ORDER BY created_at DESC LIMIT 30;`,
      [facilityId]
    ),
    queryDb<{ service: string; available: boolean | null }>(
      "SELECT service::text, available FROM public.facility_services WHERE facility_id = $1 ORDER BY service;",
      [facilityId]
    ),
    queryDb<{ specialty: string; fee_min: number | null; fee_max: number | null }>(
      "SELECT specialty, fee_min, fee_max FROM public.departments WHERE facility_id = $1 ORDER BY specialty;",
      [facilityId]
    ),
    queryDb<{
      id: string;
      display_name: string;
      specialty: string;
      qualification: string;
      consultation_fee: number;
      languages: string[];
      is_demo: boolean;
    }>(
      `SELECT d.id, d.display_name, d.specialty, d.qualification, d.consultation_fee, d.languages, d.is_demo
       FROM public.doctors d
       JOIN public.doctor_affiliations da ON da.doctor_id = d.id
       WHERE da.facility_id = $1
       ORDER BY d.specialty, d.display_name;`,
      [facilityId]
    ),
    queryDb<{
      procedure_id: string;
      procedure_name: string;
      room_type: string;
      price_low: string;
      price_high: string;
      hbp_reference: string | null;
      deviation_flag: boolean;
      provenance: string;
      updated_at: string;
    }>(
      `SELECT fpo.procedure_id, t.name AS procedure_name, fpo.room_type, fpo.price_low::text, fpo.price_high::text, fpo.hbp_reference::text, fpo.deviation_flag, fpo.provenance, fpo.updated_at
       FROM public.facility_price_overrides fpo
       JOIN public.treatments t ON t.id = fpo.procedure_id
       WHERE fpo.facility_id = $1
       ORDER BY t.name;`,
      [facilityId]
    ),
    queryDb<{ id: string; name: string; specialty: string; base_price: string }>(
      "SELECT id, name, specialty, base_price::text FROM public.treatments WHERE is_core_20 = TRUE ORDER BY id LIMIT 30;"
    ),
    queryDb<{ event_type: string; cnt: string }>(
      `SELECT event_type, COUNT(*)::text AS cnt
       FROM public.facility_events
       WHERE facility_id = $1
       GROUP BY event_type;`,
      [facilityId]
    ),
    queryDb<{
      procedure_id: string;
      procedure_name: string;
      your_mid: string;
      tier_median: string;
    }>(
      `SELECT
         t.id AS procedure_id,
         t.name AS procedure_name,
         COALESCE(
           (SELECT ((fpo.price_low + fpo.price_high) / 2.0)::text FROM public.facility_price_overrides fpo WHERE fpo.facility_id = $1 AND fpo.procedure_id = t.id AND fpo.room_type = 'general' LIMIT 1),
           (SELECT fpp.price_mid::text FROM public.facility_procedure_prices fpp WHERE fpp.facility_id = $1 AND fpp.procedure_id = t.id AND fpp.room_type = 'general' LIMIT 1),
           t.base_price::text
         ) AS your_mid,
         COALESCE(
           (SELECT PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY fpp2.price_mid)::text FROM public.facility_procedure_prices fpp2 WHERE fpp2.procedure_id = t.id AND fpp2.room_type = 'general'),
           t.base_price::text
         ) AS tier_median
       FROM public.treatments t
       WHERE t.is_core_20 = TRUE
       ORDER BY t.id
       LIMIT 6;`,
      [facilityId]
    ),
    // The dashboard asks every 5 seconds: when this number grows, it loads the patient list at once.
    queryDb<{ n: number }>("SELECT COUNT(*)::int AS n FROM public.hospital_leads WHERE facility_id = $1;", [facilityId]),
  ]);

  const eventsMap: Record<string, number> = {
    profile_view: 0,
    search_impression: 0,
    compare_select: 0,
    appointment_request: 0,
  };
  if (eventsRes.ok) {
    for (const r of eventsRes.rows) {
      eventsMap[r.event_type] = Number(r.cnt);
    }
  }

  return NextResponse.json({
    user: { id: user.id, email: user.email, role: user.role },
    facility: facRes.ok ? facRes.rows[0] ?? null : null,
    availability: availRes.ok ? availRes.rows[0] ?? null : null,
    adminView,
    leadCount: leadsRes.ok ? leadsRes.rows[0]?.n ?? 0 : null,
    alerts: alertsRes.ok
      ? alertsRes.rows.map((a) => (adminView ? { ...a, contact_phone: maskPhone(a.contact_phone) } : a))
      : [],
    appointments: apptsRes.ok
      ? apptsRes.rows.map((a) => (adminView ? { ...a, phone: maskPhone(a.phone) } : a))
      : [],
    services: servicesRes.ok ? servicesRes.rows : [],
    departments: deptsRes.ok ? deptsRes.rows : [],
    doctors: doctorsRes.ok ? doctorsRes.rows : [],
    priceOverrides: overridesRes.ok
      ? overridesRes.rows.map((o) => ({
          ...o,
          price_low: Number(o.price_low),
          price_high: Number(o.price_high),
          hbp_reference: o.hbp_reference ? Number(o.hbp_reference) : null,
        }))
      : [],
    treatments: treatmentsRes.ok
      ? treatmentsRes.rows.map((t) => ({ ...t, base_price: Number(t.base_price) }))
      : [],
    analytics: {
      events: eventsMap,
      priceComparison: medianRes.ok
        ? medianRes.rows.map((m) => ({
            procedureId: m.procedure_id,
            name: m.procedure_name,
            yourPrice: Math.round(Number(m.your_mid)),
            tierMedian: Math.round(Number(m.tier_median)),
          }))
        : [],
    },
  });
}

export async function POST(req: NextRequest) {
  const scope = await resolvePortalScope(req);
  if ("errorStatus" in scope) {
    return NextResponse.json(
      { error: "Authorized hospital staff session required." },
      { status: scope.errorStatus }
    );
  }
  const { user, facilityId } = scope;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const action = String(body.action ?? "");

  // An admin can correct a hospital's facts, but never answer a patient in the hospital's name.
  if (user.role === "admin" && ["accept_alert", "decline_alert", "update_appointment"].includes(action)) {
    return NextResponse.json({ error: "Only the hospital can answer its patients." }, { status: 403 });
  }

  if (action === "accept_alert") {
    const alertId = String(body.alertId ?? "");
    const res = await queryDb<{ result: Record<string, unknown> }>(
      "SELECT public.accept_alert($1::uuid, $2, $3::uuid) AS result;",
      [alertId, facilityId, user.id]
    );
    const out = res.ok ? res.rows[0]?.result : undefined;
    if (!res.ok || !out) {
      return NextResponse.json({ error: "Failed to accept alert." }, { status: 500 });
    }
    if (!out.ok) {
      return NextResponse.json(
        { error: String(out.error || "Alert could not be accepted"), detail: out },
        { status: 409 }
      );
    }
    return NextResponse.json({ ok: true, result: out });
  }

  if (action === "decline_alert") {
    const alertId = String(body.alertId ?? "");
    const reason = String(body.reason ?? "").trim();
    if (!reason) {
      return NextResponse.json(
        { error: "Please select a decline reason (no beds / no specialist / diverted)." },
        { status: 400 }
      );
    }
    const res = await queryDb<{ result: Record<string, unknown> }>(
      "SELECT public.decline_alert($1::uuid, $2, $3::uuid, $4) AS result;",
      [alertId, facilityId, user.id, reason]
    );
    const out = res.ok ? res.rows[0]?.result : undefined;
    if (!res.ok || !out?.ok) {
      return NextResponse.json(
        { error: String(out?.error || "Failed to decline alert.") },
        { status: 400 }
      );
    }
    return NextResponse.json({ ok: true });
  }

  if (action === "update_availability") {
    const icuBedsFree = Math.max(0, Math.round(Number(body.icuBedsFree ?? 0)));
    const generalBedsFree = Math.max(0, Math.round(Number(body.generalBedsFree ?? 0)));
    const erStatus = ["open", "busy", "diverted"].includes(String(body.erStatus))
      ? String(body.erStatus)
      : "open";

    await queryDb(
      `INSERT INTO public.facility_availability (facility_id, icu_beds_free, general_beds_free, er_status, updated_at, updated_by)
       VALUES ($1, $2, $3, $4::er_status_enum, now(), $5::uuid)
       ON CONFLICT (facility_id) DO UPDATE SET
         icu_beds_free = EXCLUDED.icu_beds_free,
         general_beds_free = EXCLUDED.general_beds_free,
         er_status = EXCLUDED.er_status,
         updated_at = now(),
         updated_by = EXCLUDED.updated_by;`,
      [facilityId, icuBedsFree, generalBedsFree, erStatus, user.id]
    );

    await queryDb(
      `INSERT INTO public.admin_audit_log (actor, action, target_table, target_id, changes, source_id, provenance, confidence)
       VALUES ($1, 'PORTAL_UPDATE_AVAILABILITY', 'facility_availability', $2, $3::jsonb, 'src-demo-seed', 'hospital_verified', 1.0);`,
      [
        user.email || user.id,
        facilityId,
        JSON.stringify({ icuBedsFree, generalBedsFree, erStatus }),
      ]
    );
    return NextResponse.json({ ok: true });
  }

  if (action === "update_profile") {
    const phone = typeof body.phone === "string" ? body.phone.trim() : null;
    const website = typeof body.website === "string" ? body.website.trim() : null;
    const toggleService =
      typeof body.toggleService === "string" ? body.toggleService : null;
    const toggleAvailable =
      typeof body.toggleAvailable === "boolean" ? body.toggleAvailable : null;

    if (phone !== null || website !== null) {
      await queryDb(
        `UPDATE public.facilities
            SET phone = COALESCE($2, phone),
                website = COALESCE($3, website),
                provenance = 'hospital_verified'::provenance_type,
                verified_at = now(),
                updated_at = now()
          WHERE id = $1;`,
        [facilityId, phone || null, website || null]
      );
    }

    if (toggleService && toggleAvailable !== null) {
      await queryDb(
        `INSERT INTO public.facility_services (facility_id, service, available, source_id, provenance, confidence, verified_at)
         VALUES ($1, $2::service_type_enum, $3, 'src-demo-seed', 'hospital_verified', 0.95, now())
         ON CONFLICT (facility_id, service) DO UPDATE SET
           available = EXCLUDED.available,
           provenance = 'hospital_verified',
           verified_at = now();`,
        [facilityId, toggleService, toggleAvailable]
      );
    }

    await queryDb(
      `INSERT INTO public.admin_audit_log (actor, action, target_table, target_id, changes, source_id, provenance, confidence)
       VALUES ($1, 'PORTAL_UPDATE_PROFILE', 'facilities', $2, $3::jsonb, 'src-demo-seed', 'hospital_verified', 1.0);`,
      [user.email || user.id, facilityId, JSON.stringify({ phone, website, toggleService, toggleAvailable })]
    );
    return NextResponse.json({ ok: true });
  }

  if (action === "add_portal_demo_doctor") {
    const displayName = String(body.displayName ?? "").trim();
    const specialty = String(body.specialty ?? "").trim();
    const qualification = String(body.qualification ?? "MBBS, MD").trim();
    const fee = Math.max(0, Math.round(Number(body.fee ?? 400)));
    if (!displayName || !specialty) {
      return NextResponse.json({ error: "Doctor display name and specialty required." }, { status: 400 });
    }
    const docId = `doc-prt-${Date.now()}`;
    await queryDb(
      `INSERT INTO public.doctors (id, display_name, gender, specialty, qualification, experience_years, languages, consultation_fee, is_demo, source_id, provenance, confidence, notes)
       VALUES ($1, $2, 'Unspecified', $3, $4, 10, ARRAY['Hindi','English'], $5, TRUE, 'src-demo-seed', 'demo', 0.6, 'Added via Hospital Portal (Demo profile)');`,
      [docId, displayName, specialty, qualification, fee]
    );
    await queryDb(
      `INSERT INTO public.doctor_affiliations (doctor_id, facility_id, role, source_id, provenance, confidence)
       VALUES ($1, $2, 'Consultant', 'src-demo-seed', 'hospital_verified', 0.8) ON CONFLICT DO NOTHING;`,
      [docId, facilityId]
    );
    await queryDb(
      `INSERT INTO public.departments (facility_id, specialty, fee_min, fee_max, source_id, provenance, confidence)
       VALUES ($1, $2, $3, $4, 'src-demo-seed', 'hospital_verified', 0.8)
       ON CONFLICT (facility_id, specialty) DO NOTHING;`,
      [facilityId, specialty, fee, fee + 200]
    );
    await queryDb(
      `INSERT INTO public.admin_audit_log (actor, action, target_table, target_id, changes, source_id, provenance, confidence)
       VALUES ($1, 'PORTAL_ADD_DOCTOR_DEMO', 'doctors', $2, $3::jsonb, 'src-demo-seed', 'demo', 0.8);`,
      [user.email || user.id, docId, JSON.stringify({ facilityId, displayName, specialty, fee })]
    );
    return NextResponse.json({ ok: true, docId });
  }

  if (action === "upsert_price_override") {
    const procedureId = String(body.procedureId ?? "");
    const roomType = ["general", "semi-private", "private"].includes(String(body.roomType))
      ? String(body.roomType)
      : "general";
    const priceLow = Math.round(Number(body.priceLow ?? 0));
    const priceHigh = Math.round(Number(body.priceHigh ?? 0));

    if (!procedureId || priceLow <= 0 || priceHigh < priceLow) {
      return NextResponse.json(
        { error: "Valid procedure, low price, and high price (>= low) required." },
        { status: 400 }
      );
    }

    // Look up HBP or treatment baseline reference to detect > 3x deviations
    const refRes = await queryDb<{ hbp_ref: string }>(
      `SELECT COALESCE(
         (SELECT fpp.hbp_reference::text FROM public.facility_procedure_prices fpp WHERE fpp.facility_id = $1 AND fpp.procedure_id = $2 LIMIT 1),
         (SELECT t.base_price::text FROM public.treatments t WHERE t.id = $2 LIMIT 1)
       ) AS hbp_ref;`,
      [facilityId, procedureId]
    );
    const hbpReference = (refRes.ok ? Number(refRes.rows[0]?.hbp_ref ?? 0) : 0) || null;
    const deviationFlag = Boolean(hbpReference && priceHigh > hbpReference * 3);

    await queryDb(
      `INSERT INTO public.facility_price_overrides (
         facility_id, procedure_id, room_type, price_low, price_high, hbp_reference, deviation_flag, provenance, updated_by, updated_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'hospital_reported', $8::uuid, now())
       ON CONFLICT (facility_id, procedure_id, room_type) DO UPDATE SET
         price_low = EXCLUDED.price_low,
         price_high = EXCLUDED.price_high,
         hbp_reference = EXCLUDED.hbp_reference,
         deviation_flag = EXCLUDED.deviation_flag,
         provenance = 'hospital_reported',
         updated_by = EXCLUDED.updated_by,
         updated_at = now();`,
      [facilityId, procedureId, roomType, priceLow, priceHigh, hbpReference, deviationFlag, user.id]
    );

    await queryDb(
      `INSERT INTO public.admin_audit_log (actor, action, target_table, target_id, changes, source_id, provenance, confidence)
       VALUES ($1, 'PORTAL_UPSERT_PRICE_OVERRIDE', 'facility_price_overrides', $2, $3::jsonb, 'src-demo-seed', 'hospital_reported', 0.9);`,
      [
        user.email || user.id,
        `${facilityId}:${procedureId}:${roomType}`,
        JSON.stringify({ priceLow, priceHigh, hbpReference, deviationFlag }),
      ]
    );

    return NextResponse.json({ ok: true, deviationFlag, hbpReference });
  }

  if (action === "update_appointment") {
    const appointmentId = String(body.appointmentId ?? "");
    const status = ["confirmed", "declined", "completed"].includes(String(body.status))
      ? String(body.status)
      : "";
    if (!appointmentId || !status) {
      return NextResponse.json({ error: "Invalid appointment update." }, { status: 400 });
    }
    await queryDb(
      `UPDATE public.appointment_requests
          SET status = $3
        WHERE id = $1::bigint AND facility_id = $2;`,
      [appointmentId, facilityId, status]
    );
    await queryDb(
      `INSERT INTO public.admin_audit_log (actor, action, target_table, target_id, changes, source_id, provenance, confidence)
       VALUES ($1, 'PORTAL_UPDATE_APPOINTMENT', 'appointment_requests', $2, $3::jsonb, 'src-demo-seed', 'hospital_verified', 1.0);`,
      [user.email || user.id, appointmentId, JSON.stringify({ facilityId, status })]
    );
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported portal action." }, { status: 400 });
}
