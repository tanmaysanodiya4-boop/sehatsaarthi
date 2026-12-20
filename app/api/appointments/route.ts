import { NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { getServerAuthUser } from "@/lib/supabase/server";
import { checkActionRateLimit, extractClientIp } from "@/lib/authSecurity";

export async function POST(req: NextRequest) {
  const ip = extractClientIp(req);
  if (!checkActionRateLimit(`appt:${ip}`, 10, 15 * 60_000)) {
    return NextResponse.json(
      { error: "Too many appointment requests. Please try again later." },
      { status: 429 }
    );
  }

  let body: {
    facilityId?: string;
    patientName?: string;
    phone?: string;
    specialty?: string;
    preferredTime?: string;
    notes?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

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

  const user = await getServerAuthUser();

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

  // Record aggregated non-personal event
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
