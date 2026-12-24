import { after, NextRequest, NextResponse } from "next/server";
import { queryDb } from "@/lib/db";
import { planById } from "@/lib/business";
import { getServerAuthUser } from "@/lib/supabase/server";
import { checkActionRateLimit, extractClientIp } from "@/lib/authSecurity";
import { sendClaimReceived } from "@/lib/mailer";
import { getAllHospitals } from "@/lib/data";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim() || "";
  const user = await getServerAuthUser();

  const facRes = await queryDb<{
    id: string;
    name_display: string;
    city_name: string | null;
    district_name: string | null;
    facility_type: string;
    provenance: string;
  }>(
    `SELECT
       f.id,
       f.name_display,
       c.name AS city_name,
       d.name AS district_name,
       f.facility_type::text,
       f.provenance::text
     FROM public.facilities f
     LEFT JOIN public.cities c ON c.id = f.city_id
     LEFT JOIN public.districts d ON d.id = f.district_id
     WHERE ($1 = '' OR f.name_display ILIKE '%' || $1 || '%' OR COALESCE(c.name, '') ILIKE '%' || $1 || '%' OR COALESCE(d.name, '') ILIKE '%' || $1 || '%')
     ORDER BY f.care_level DESC, f.name_display ASC
     LIMIT 30;`,
    [q]
  );

  const facilities = facRes.ok
    ? facRes.rows
    : getAllHospitals()
        .filter((h) =>
          !q
            ? true
            : `${h.name} ${h.city}`.toLowerCase().includes(q.toLowerCase())
        )
        .slice(0, 30)
        .map((h) => ({
          id: h.id,
          name_display: h.name,
          city_name: h.city,
          district_name: h.city,
          facility_type: h.type,
          provenance: h.provenance ?? "demo",
        }));

  let myClaims: Array<{
    id: string;
    facility_id: string;
    facility_name: string | null;
    registration_no: string;
    contact_phone: string;
    status: string;
    note: string | null;
    created_at: string;
  }> = [];

  if (user) {
    const cRes = await queryDb<{
      id: string;
      facility_id: string;
      facility_name: string | null;
      registration_no: string;
      contact_phone: string;
      status: string;
      note: string | null;
      created_at: string;
    }>(
      `SELECT hc.id::text, hc.facility_id, f.name_display AS facility_name, hc.registration_no, hc.contact_phone, hc.status::text, hc.note, hc.created_at
       FROM public.hospital_claims hc
       LEFT JOIN public.facilities f ON f.id = hc.facility_id
       WHERE hc.user_id = $1
       ORDER BY hc.created_at DESC
       LIMIT 10;`,
      [user.id]
    );
    if (cRes.ok) myClaims = cRes.rows;
  }

  return NextResponse.json({
    authenticated: Boolean(user),
    user,
    facilities,
    myClaims,
  });
}

export async function POST(req: NextRequest) {
  const ip = extractClientIp(req);
  if (!checkActionRateLimit(`claim:${ip}`, 10, 15 * 60_000)) {
    return NextResponse.json(
      { error: "Too many claim submissions. Please wait and try again." },
      { status: 429 }
    );
  }

  const user = await getServerAuthUser();
  if (!user) {
    return NextResponse.json(
      { error: "Please sign in or sign up before claiming a facility listing." },
      { status: 401 }
    );
  }

  let body: {
    facilityId?: string;
    registrationNo?: string;
    contactPhone?: string;
    plan?: string;
    role?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const facilityId = typeof body.facilityId === "string" ? body.facilityId.trim() : "";
  const registrationNo =
    typeof body.registrationNo === "string" ? body.registrationNo.trim().slice(0, 60) : "";
  const contactPhone =
    typeof body.contactPhone === "string" ? body.contactPhone.trim().slice(0, 20) : "";

  if (!facilityId || registrationNo.length < 3 || contactPhone.replace(/\D/g, "").length < 8) {
    return NextResponse.json(
      { error: "Select a facility and provide registration number and contact phone." },
      { status: 400 }
    );
  }

  const role = ["owner", "doctor", "manager", "staff"].find((r) => r === body.role);
  const wants = planById(typeof body.plan === "string" ? body.plan : null);

  const existingPending = await queryDb<{ id: string }>(
    "SELECT id::text FROM public.hospital_claims WHERE user_id = $1 AND facility_id = $2 AND status = 'pending' LIMIT 1;",
    [user.id, facilityId]
  );
  if (existingPending.ok && existingPending.rows[0]) {
    return NextResponse.json(
      { error: "A pending claim for this facility is already in review." },
      { status: 409 }
    );
  }

  const facility = await queryDb<{ name_display: string }>(
    "SELECT name_display FROM public.facilities WHERE id = $1 LIMIT 1;",
    [facilityId]
  );
  if (facility.ok && !facility.rows[0]) {
    return NextResponse.json({ error: "This hospital is not in our list." }, { status: 400 });
  }

  const insertRes = await queryDb<{ id: string }>(
    `INSERT INTO public.hospital_claims (user_id, facility_id, registration_no, contact_phone, status, note)
     VALUES ($1, $2, $3, $4, 'pending', $5)
     RETURNING id::text;`,
    [
      user.id,
      facilityId,
      registrationNo,
      contactPhone,
      `Submitted via /hospital/register (demo verification).${role ? ` Sent by the ${role}.` : ""}${wants ? ` Interested in ${wants.nameEn}.` : ""}`,
    ]
  );

  if (!insertRes.ok) {
    return NextResponse.json(
      { error: "Database unavailable right now; unable to submit claim." },
      { status: 503 }
    );
  }

  const hospitalName = facility.ok ? facility.rows[0]?.name_display : undefined;
  after(() => sendClaimReceived(user.email, hospitalName ?? "Hospital"));

  return NextResponse.json({
    ok: true,
    claimId: insertRes.rows[0]?.id,
    status: "pending",
  });
}
