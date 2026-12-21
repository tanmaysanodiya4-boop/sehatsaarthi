import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { getServerAuthUser } from "@/lib/supabase/server";
import { checkActionRateLimit, extractClientIp } from "@/lib/authSecurity";

/**
 * GET /api/appointments
 * Returns signed-in patient's appointments sorted nearest date first.
 */
export async function GET() {
  const user = await getServerAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const res = await queryDb<{
    id: string;
    treatment_id: string;
    treatment_name: string | null;
    hospital_id: string | null;
    hospital_name: string;
    city: string;
    department: string | null;
    doctor_name: string | null;
    budget: number;
    estimate_low: number | null;
    estimate_high: number | null;
    appointment_date: string;
    appointment_time: string | null;
    note: string | null;
    status: string;
    created_at: string;
  }>(
    `SELECT id::text, treatment_id, treatment_name, hospital_id, hospital_name, city,
            department, doctor_name, budget, estimate_low, estimate_high,
            appointment_date, appointment_time, note, status, created_at
     FROM public.appointments
     WHERE user_id = $1::uuid
     ORDER BY (appointment_date = '') ASC, appointment_date ASC, created_at DESC;`,
    [user.id]
  );

  if (!res.ok) {
    return NextResponse.json({ appointments: [] });
  }

  return NextResponse.json({ appointments: res.rows });
}

/**
 * POST /api/appointments
 * Supports both:
 * 1) Patient appointment creation (AddToPlanFlow -> public.appointments + portal appointment_requests if hospital is portal-enabled)
 * 2) Direct hospital portal appointment request (public.appointment_requests)
 */
export async function POST(req: NextRequest) {
  const ip = extractClientIp(req);
  if (!checkActionRateLimit(`appt:${ip}`, 15, 15 * 60_000)) {
    return NextResponse.json(
      { error: "Too many appointment requests. Please try again later." },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const user = await getServerAuthUser();

  if (body.mode === "patient_appointment") {
    if (!user) {
      return NextResponse.json({
        ok: true,
        localOnly: true,
        status: "planned",
      });
    }

    const treatmentId = String(body.treatmentId ?? "trt-01").slice(0, 40);
    const treatmentName = body.treatmentName
      ? String(body.treatmentName).slice(0, 120)
      : null;
    const hospitalId = body.hospitalId ? String(body.hospitalId).slice(0, 80) : null;
    const hospitalName = String(body.hospitalName ?? "Selected Hospital").slice(0, 140);
    const city = String(body.city ?? "Bhopal").slice(0, 60);
    const department = body.department ? String(body.department).slice(0, 80) : null;
    const doctorName = body.doctorName ? String(body.doctorName).slice(0, 80) : null;
    const budget = Math.max(0, Math.round(Number(body.budget) || 0));
    const estimateLow =
      typeof body.estimateLow === "number" ? Math.round(body.estimateLow) : null;
    const estimateHigh =
      typeof body.estimateHigh === "number" ? Math.round(body.estimateHigh) : null;
    const appointmentDate = String(body.appointmentDate ?? "").slice(0, 12);
    const time = body.time ? String(body.time).slice(0, 10) : null;
    const note = body.note ? String(body.note).slice(0, 400) : null;

    let resolvedStatus: "planned" | "requested" = "planned";

    // Check if the chosen hospital has an active portal staff account
    if (hospitalId && appointmentDate) {
      const portalCheck = await queryDb<{ id: string }>(
        `SELECT id::text FROM public.profiles
         WHERE facility_id = $1 AND role = 'hospital_staff'
         LIMIT 1;`,
        [hospitalId]
      );
      if (portalCheck.ok && portalCheck.rows.length > 0) {
        await queryDb(
          `INSERT INTO public.appointment_requests (
             facility_id, patient_user_id, patient_name, phone, specialty, preferred_time, status, notes
           )
           VALUES ($1, $2::uuid, $3, $4, $5, $6, 'pending', $7);`,
          [
            hospitalId,
            user.id,
            user.fullName || user.email.split("@")[0] || "Patient",
            user.phone || "On-file",
            department || treatmentName || "Consultation",
            time ? `${appointmentDate} ${time}` : appointmentDate,
            note || null,
          ]
        );
        resolvedStatus = "requested";
      }
    }

    const ins = await queryDb<{ id: string; status: string }>(
      `INSERT INTO public.appointments (
         user_id, treatment_id, treatment_name, hospital_id, hospital_name, city,
         department, doctor_name, budget, estimate_low, estimate_high,
         appointment_date, appointment_time, note, status
       )
       VALUES ($1::uuid, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       RETURNING id::text, status;`,
      [
        user.id,
        treatmentId,
        treatmentName,
        hospitalId,
        hospitalName,
        city,
        department,
        doctorName,
        budget,
        estimateLow,
        estimateHigh,
        appointmentDate,
        time,
        note,
        resolvedStatus,
      ]
    );

    if (!ins.ok) {
      return NextResponse.json({
        ok: true,
        localOnly: true,
        status: resolvedStatus,
      });
    }

    return NextResponse.json({
      ok: true,
      id: ins.rows[0]?.id,
      status: ins.rows[0]?.status ?? resolvedStatus,
    });
  }

  // Legacy direct portal appointment request
  const facilityId = String(body.facilityId ?? "").trim();
  const patientName = String(body.patientName ?? "").trim().slice(0, 80);
  const phone = String(body.phone ?? "").trim().slice(0, 20);
  const specialty = String(body.specialty ?? "General Medicine").trim().slice(0, 60);
  const preferredTime = String(body.preferredTime ?? "Tomorrow Morning").trim().slice(0, 60);
  const notes = String(body.notes ?? "").trim().slice(0, 240);

  if (!facilityId || patientName.length < 2 || phone.length < 6) {
    return NextResponse.json(
      { error: "Facility, patient name, and phone number are required." },
      { status: 400 }
    );
  }

  const res = await queryDb<{ id: string }>(
    `INSERT INTO public.appointment_requests (
       facility_id, patient_user_id, patient_name, phone, specialty, preferred_time, status, notes
     )
     VALUES ($1, $2::uuid, $3, $4, $5, $6, 'pending', $7)
     RETURNING id::text;`,
    [facilityId, user?.id ?? null, patientName, phone, specialty, preferredTime, notes || null]
  );

  if (!res.ok) {
    return NextResponse.json(
      { error: "Database unavailable right now; please call the hospital directly." },
      { status: 503 }
    );
  }

  await queryDb(
    "INSERT INTO public.facility_events (facility_id, event_type) VALUES ($1, 'appointment_request');",
    [facilityId]
  );

  return NextResponse.json({
    ok: true,
    appointmentId: res.rows[0]?.id,
    status: "pending",
  });
}

/**
 * PATCH /api/appointments
 * Owner edits appointment date/time/note/budget/status.
 */
export async function PATCH(req: NextRequest) {
  const user = await getServerAuthUser();
  if (!user) {
    return NextResponse.json({ ok: true, localOnly: true });
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const id = String(body.id ?? "").trim();
    if (!id) {
      return NextResponse.json({ error: "Appointment id required." }, { status: 400 });
    }

    await queryDb(
      `UPDATE public.appointments
       SET appointment_date = COALESCE($3, appointment_date),
           appointment_time = COALESCE($4, appointment_time),
           note = COALESCE($5, note),
           budget = COALESCE($6, budget),
           status = COALESCE($7, status)
       WHERE id = $1::uuid AND user_id = $2::uuid;`,
      [
        id,
        user.id,
        typeof body.appointmentDate === "string" ? body.appointmentDate.slice(0, 12) : null,
        typeof body.time === "string" ? body.time.slice(0, 10) : null,
        typeof body.note === "string" ? body.note.slice(0, 400) : null,
        typeof body.budget === "number" ? Math.round(body.budget) : null,
        typeof body.status === "string" ? body.status.slice(0, 20) : null,
      ]
    );

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Invalid update payload." }, { status: 400 });
  }
}

/**
 * DELETE /api/appointments?id=... or ?all=1
 */
export async function DELETE(req: NextRequest) {
  const user = await getServerAuthUser();
  if (!user) {
    return NextResponse.json({ ok: true, localOnly: true });
  }

  const all = req.nextUrl.searchParams.get("all");
  const id = req.nextUrl.searchParams.get("id");

  if (all === "1") {
    await queryDb("DELETE FROM public.appointments WHERE user_id = $1::uuid;", [user.id]);
    return NextResponse.json({ ok: true });
  }

  if (!id) {
    return NextResponse.json({ error: "id or all=1 required." }, { status: 400 });
  }

  await queryDb(
    "DELETE FROM public.appointments WHERE id = $1::uuid AND user_id = $2::uuid;",
    [id, user.id]
  );

  return NextResponse.json({ ok: true });
}
