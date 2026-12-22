import path from "node:path";
import dotenv from "dotenv";
import { Client } from "pg";
import { createClient } from "@supabase/supabase-js";
import dns from "node:dns";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Ignore
}

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

const DEMO_PASSWORD =
  process.env.DEMO_ACCOUNT_PASSWORD?.trim() || "SehatDemo#2026";

/**
 * The admin account has real power over the live data, so its password is never in the code.
 * Its email must be an inbox the team owns: "Forgot password" sends the code there.
 */
const ADMIN_EMAIL = (process.env.ADMIN_ACCOUNT_EMAIL || process.env.SMTP_USER || "").trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_ACCOUNT_PASSWORD?.trim() || "";

function passwordFor(spec: DemoAccountSpec): string {
  if (spec.role !== "admin") return DEMO_PASSWORD;
  if (!ADMIN_EMAIL) {
    throw new Error("Set ADMIN_ACCOUNT_EMAIL (or SMTP_USER) in .env.local to an inbox you own first.");
  }
  if (ADMIN_PASSWORD.length < 12 || ADMIN_PASSWORD === DEMO_PASSWORD) {
    throw new Error("Set ADMIN_ACCOUNT_PASSWORD (12+ characters, not the demo password) in .env.local first.");
  }
  return ADMIN_PASSWORD;
}

interface DemoAccountSpec {
  email: string;
  role: "patient" | "hospital_staff" | "admin";
  fullName: string;
  phone: string;
  tierKey?: "bhopal" | "tier2" | "tier3";
}

const DEMO_ACCOUNTS: DemoAccountSpec[] = [
  {
    email: "patient.demo@sehatsaarthi.in",
    role: "patient",
    fullName: "Aarav Verma (Demo Patient)",
    phone: "9893000101",
  },
  {
    email: ADMIN_EMAIL,
    role: "admin",
    fullName: "Platform Admin (Demo)",
    phone: "9893000100",
  },
  {
    email: "staff.bhopal@sehatsaarthi.in",
    role: "hospital_staff",
    fullName: "Bhopal Hospital Coordinator (Demo)",
    phone: "9893000201",
    tierKey: "bhopal",
  },
  {
    email: "staff.tier2@sehatsaarthi.in",
    role: "hospital_staff",
    fullName: "Tier 2 Hospital Coordinator (Demo)",
    phone: "9893000202",
    tierKey: "tier2",
  },
  {
    email: "staff.tier3@sehatsaarthi.in",
    role: "hospital_staff",
    fullName: "Tier 3 Hospital Coordinator (Demo)",
    phone: "9893000203",
    tierKey: "tier3",
  },
];

async function pickDemoFacilities(client: Client) {
  // 1. Bhopal emergency-ready facility
  const bhopalRes = await client.query<{
    id: string;
    name_display: string;
    city_name: string;
  }>(`
    SELECT f.id, f.name_display, COALESCE(c.name, 'Bhopal') AS city_name
    FROM public.facilities f
    LEFT JOIN public.cities c ON c.id = f.city_id
    LEFT JOIN public.districts d ON d.id = f.district_id
    WHERE (LOWER(COALESCE(c.name, '')) = 'bhopal' OR LOWER(COALESCE(d.name, '')) = 'bhopal')
      AND f.care_level >= 3
    ORDER BY
      CASE WHEN f.name_display ILIKE '%hamidia%' OR f.name_display ILIKE '%aiims%' OR f.name_display ILIKE '%bansal%' THEN 0 ELSE 1 END,
      f.care_level DESC,
      f.id ASC
    LIMIT 1;
  `);

  // 2. Tier 2 facility (Indore / Jabalpur / Gwalior / Ujjain)
  const tier2Res = await client.query<{
    id: string;
    name_display: string;
    city_name: string;
  }>(`
    SELECT f.id, f.name_display, COALESCE(c.name, 'Indore') AS city_name
    FROM public.facilities f
    LEFT JOIN public.cities c ON c.id = f.city_id
    WHERE c.tier_label = 'Y'
      AND LOWER(COALESCE(c.name, '')) <> 'bhopal'
      AND f.care_level >= 3
    ORDER BY f.care_level DESC, f.id ASC
    LIMIT 1;
  `);

  // 3. Tier 3 facility (district HQ / town outside Bhopal/Indore)
  const tier3Res = await client.query<{
    id: string;
    name_display: string;
    city_name: string;
  }>(`
    SELECT f.id, f.name_display, COALESCE(c.name, d.hq_city_name, 'Tier 3') AS city_name
    FROM public.facilities f
    LEFT JOIN public.cities c ON c.id = f.city_id
    LEFT JOIN public.districts d ON d.id = f.district_id
    WHERE (c.tier_label = 'Z' OR c.is_district_hq = TRUE)
      AND LOWER(COALESCE(c.name, d.hq_city_name, '')) NOT IN ('bhopal', 'indore', 'jabalpur')
      AND f.care_level >= 2
    ORDER BY
      CASE WHEN LOWER(COALESCE(c.name, d.hq_city_name, '')) IN ('sehore', 'vidisha', 'raisen') THEN 0 ELSE 1 END,
      f.care_level DESC,
      f.id ASC
    LIMIT 1;
  `);

  const bhopal = bhopalRes.rows[0];
  const tier2 = tier2Res.rows[0];
  const tier3 = tier3Res.rows[0];

  if (!bhopal || !tier2 || !tier3) {
    throw new Error(
      `Could not resolve 3 demo facilities (got bhopal=${Boolean(bhopal)}, tier2=${Boolean(tier2)}, tier3=${Boolean(tier3)}). Ensure Stage B/C facilities are seeded.`
    );
  }

  return { bhopal, tier2, tier3 };
}

async function ensureAuthUser(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabaseAdmin: any,
  existingUsersMap: Map<string, string>,
  spec: DemoAccountSpec
): Promise<string> {
  const existingId = existingUsersMap.get(spec.email.toLowerCase());
  if (existingId) {
    const { error } = await supabaseAdmin.auth.admin.updateUserById(existingId, {
      password: passwordFor(spec),
      email_confirm: true,
      user_metadata: { full_name: spec.fullName, phone: spec.phone },
    });
    if (error) {
      throw new Error(`Failed updating ${spec.email}: ${error.message}`);
    }
    return existingId;
  }

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: spec.email,
    password: passwordFor(spec),
    email_confirm: true,
    user_metadata: { full_name: spec.fullName, phone: spec.phone },
  });
  if (error || !data.user?.id) {
    throw new Error(
      `Failed creating ${spec.email}: ${error?.message ?? "unknown"}`
    );
  }
  return data.user.id;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    process.env.SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!databaseUrl || !supabaseUrl || !serviceKey) {
    console.error(
      "Missing DATABASE_URL, SUPABASE_URL, or SUPABASE_SERVICE_ROLE_KEY in .env.local"
    );
    process.exit(1);
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const client = new Client({
    connectionString: databaseUrl,
    ssl:
      databaseUrl.includes("localhost") || databaseUrl.includes("127.0.0.1")
        ? false
        : { rejectUnauthorized: false },
  });

  await client.connect();

  try {
    console.log("=== Seeding Demo Accounts & Portal Facilities ===");
    const facilities = await pickDemoFacilities(client);

    // Fetch existing auth users (paginated page 1, up to 200)
    const { data: listData, error: listErr } =
      await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 200 });
    if (listErr) {
      throw new Error(`Failed listing Supabase users: ${listErr.message}`);
    }
    const existingMap = new Map<string, string>();
    for (const u of listData.users) {
      if (u.email) existingMap.set(u.email.toLowerCase(), u.id);
    }

    const seededSummary: Array<{
      email: string;
      role: string;
      facility: string;
    }> = [];

    let patientUserId = "";
    const facilityIdsByKey = {
      bhopal: facilities.bhopal.id,
      tier2: facilities.tier2.id,
      tier3: facilities.tier3.id,
    };

    for (const acc of DEMO_ACCOUNTS) {
      const uid = await ensureAuthUser(supabaseAdmin, existingMap, acc);
      if (acc.role === "patient") patientUserId = uid;

      const linkedFacilityId = acc.tierKey
        ? facilityIdsByKey[acc.tierKey]
        : null;

      await client.query(
        `INSERT INTO public.profiles (id, role, full_name, phone, facility_id)
         VALUES ($1, $2::app_role_enum, $3, $4, $5)
         ON CONFLICT (id) DO UPDATE
           SET role = EXCLUDED.role,
               full_name = EXCLUDED.full_name,
               phone = EXCLUDED.phone,
               facility_id = EXCLUDED.facility_id,
               updated_at = now();`,
        [uid, acc.role, acc.fullName, acc.phone, linkedFacilityId]
      );

      seededSummary.push({
        email: acc.email,
        role: acc.role,
        facility: linkedFacilityId ?? "(none)",
      });
    }

    // Mark the 3 demo hospitals as emergency_24x7=true + hospital_verified + live availability
    const bedPresets = [
      { id: facilities.bhopal.id, icu: 6, gen: 28, status: "open" },
      { id: facilities.tier2.id, icu: 4, gen: 18, status: "open" },
      { id: facilities.tier3.id, icu: 2, gen: 14, status: "busy" },
    ];

    for (const preset of bedPresets) {
      await client.query(
        `UPDATE public.facilities
            SET provenance = 'hospital_verified',
                verified_at = now(),
                confidence = GREATEST(confidence, 0.95)
          WHERE id = $1;`,
        [preset.id]
      );

      await client.query(
        `INSERT INTO public.facility_services (
           facility_id, service, available, source_id, provenance, confidence, verified_at, notes
         )
         VALUES ($1, 'emergency_24x7', TRUE, 'src-demo-seed', 'hospital_verified', 0.98, now(), 'Enabled for portal emergency demo')
         ON CONFLICT (facility_id, service) DO UPDATE
           SET available = TRUE,
               provenance = 'hospital_verified',
               verified_at = now();`,
        [preset.id]
      );

      await client.query(
        `INSERT INTO public.facility_availability (facility_id, icu_beds_free, general_beds_free, er_status, updated_at)
         VALUES ($1, $2, $3, $4::er_status_enum, now())
         ON CONFLICT (facility_id) DO UPDATE
           SET icu_beds_free = EXCLUDED.icu_beds_free,
               general_beds_free = EXCLUDED.general_beds_free,
               er_status = EXCLUDED.er_status,
               updated_at = now();`,
        [preset.id, preset.icu, preset.gen, preset.status]
      );

      // Seed baseline non-personal analytics events if none exist yet
      const evCount = await client.query<{ cnt: string }>(
        "SELECT COUNT(*)::text AS cnt FROM public.facility_events WHERE facility_id = $1;",
        [preset.id]
      );
      if (Number(evCount.rows[0]?.cnt ?? 0) === 0) {
        await client.query(
          `INSERT INTO public.facility_events (facility_id, event_type, created_at)
           SELECT $1, ev.kind, now() - (ev.idx || ' hours')::interval
           FROM (
             VALUES
               ('profile_view', 2), ('profile_view', 6), ('profile_view', 14),
               ('search_impression', 1), ('search_impression', 4), ('search_impression', 9), ('search_impression', 18),
               ('compare_select', 3), ('compare_select', 12),
               ('appointment_request', 5)
           ) AS ev(kind, idx);`,
          [preset.id]
        );
      }
    }

    // Seed 1 pending sample hospital claim (idempotent check) if queue is empty
    if (patientUserId) {
      const claimCount = await client.query<{ cnt: string }>(
        "SELECT COUNT(*)::text AS cnt FROM public.hospital_claims WHERE status = 'pending';"
      );
      if (Number(claimCount.rows[0]?.cnt ?? 0) === 0) {
        const extraFac = await client.query<{ id: string }>(
          `SELECT id FROM public.facilities
           WHERE id NOT IN ($1, $2, $3) AND care_level >= 3
           ORDER BY id LIMIT 1;`,
          [facilities.bhopal.id, facilities.tier2.id, facilities.tier3.id]
        );
        if (extraFac.rows[0]?.id) {
          await client.query(
            `INSERT INTO public.hospital_claims (user_id, facility_id, registration_no, contact_phone, status, note)
             VALUES ($1, $2, 'MP-REG-DEMO-4092', '9893000999', 'pending', 'Seeded demo hospital verification request');`,
            [patientUserId, extraFac.rows[0].id]
          );
        }
      }

      // Seed 1 sample appointment request on Bhopal demo hospital if none exist
      const apptCount = await client.query<{ cnt: string }>(
        "SELECT COUNT(*)::text AS cnt FROM public.appointment_requests WHERE facility_id = $1;",
        [facilities.bhopal.id]
      );
      if (Number(apptCount.rows[0]?.cnt ?? 0) === 0) {
        await client.query(
          `INSERT INTO public.appointment_requests (facility_id, patient_user_id, patient_name, phone, specialty, preferred_time, status, notes)
           VALUES ($1, $2, 'Aarav Verma (Demo)', '9893000101', 'General Medicine', 'Tomorrow 10:30 AM', 'pending', 'Demo appointment from Report Analyzer');`,
          [facilities.bhopal.id, patientUserId]
        );
      }
    }

    console.log("\nSeeded Demo Facilities:");
    console.log(`  - Bhopal : ${facilities.bhopal.id} (${facilities.bhopal.name_display})`);
    console.log(`  - Tier 2 : ${facilities.tier2.id} (${facilities.tier2.name_display}, ${facilities.tier2.city_name})`);
    console.log(`  - Tier 3 : ${facilities.tier3.id} (${facilities.tier3.name_display}, ${facilities.tier3.city_name})`);
    console.log("\nSeeded Demo Accounts (emails & roles):");
    for (const s of seededSummary) {
      console.log(`  - ${s.email.padEnd(32)} role=${s.role.padEnd(16)} facility=${s.facility}`);
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("Demo seed failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
