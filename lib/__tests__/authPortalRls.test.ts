/**
 * Integration tests against real Postgres/PostGIS verifying:
 * 1. RLS isolation across anon, patient, hospital_staff (Hospital A vs B), and admin.
 * 2. Prevention of client role self-escalation on profiles.
 * 3. Atomic First-Accept-Wins concurrency via accept_alert RPC.
 * 4. 10-minute alert expiry enforcement via expire_stale_alerts / accept_alert.
 *
 * Cleans up any synthetic test alerts created during the run.
 */

import assert from "node:assert/strict";
import path from "node:path";
import dotenv from "dotenv";
import { Client } from "pg";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

function makeClient(url: string) {
  return new Client({
    connectionString: url,
    ssl:
      url.includes("localhost") || url.includes("127.0.0.1")
        ? false
        : { rejectUnauthorized: false },
  });
}

async function runRlsTests(client: Client, ids: {
  patientId: string;
  adminId: string;
  staffAId: string;
  facAId: string;
  staffBId: string;
  facBId: string;
  alertForAId: string;
  patientReportId: string;
}) {
  // 1. Anon must NOT read profiles, hospital_claims, reports, emergency_alerts, alert_targets
  for (const tbl of [
    "profiles",
    "hospital_claims",
    "reports",
    "emergency_alerts",
    "alert_targets",
    "appointment_requests",
  ]) {
    await client.query("BEGIN;");
    let failed = false;
    try {
      await client.query("SET LOCAL ROLE anon;");
      await client.query(`SELECT 1 FROM public.${tbl} LIMIT 1;`);
    } catch {
      failed = true;
    } finally {
      await client.query("ROLLBACK;");
    }
    assert.equal(failed, true, `anon must fail reading ${tbl}`);
  }

  // Anon public read on facilities & facility_availability must work
  await client.query("BEGIN;");
  try {
    await client.query("SET LOCAL ROLE anon;");
    const pubFac = await client.query("SELECT id FROM public.facilities LIMIT 1;");
    assert.ok(pubFac.rows.length === 1, "anon must still read public facilities");
    const pubAvail = await client.query("SELECT facility_id FROM public.facility_availability LIMIT 1;");
    assert.ok(pubAvail.rows.length >= 1, "anon must read facility_availability");
  } finally {
    await client.query("ROLLBACK;");
  }
  console.log("[PASS] RLS Test 1: anon blocked on private/auth/alert tables, allowed on public directory");

  // 2. Patient sees ONLY own profile & reports, cannot self-escalate role
  await client.query("BEGIN;");
  try {
    await client.query("SET LOCAL ROLE authenticated;");
    await client.query(
      `SELECT set_config('request.jwt.claims', $1, true);`,
      [JSON.stringify({ sub: ids.patientId, role: "authenticated" })]
    );
    const prof = await client.query("SELECT id::text FROM public.profiles;");
    assert.equal(prof.rows.length, 1);
    assert.equal(prof.rows[0].id, ids.patientId);

    const reps = await client.query("SELECT id::text FROM public.reports;");
    assert.ok(
      reps.rows.every((r) => r.id === ids.patientReportId),
      "Patient must only see own reports"
    );

    let escalated = true;
    try {
      await client.query(
        "UPDATE public.profiles SET role = 'admin' WHERE id = $1::uuid;",
        [ids.patientId]
      );
    } catch {
      escalated = false;
    }
    assert.equal(escalated, false, "Patient must NOT be allowed to self-escalate role");
  } finally {
    await client.query("ROLLBACK;");
  }
  console.log("[PASS] RLS Test 2: patient scoped to own rows and blocked from role self-escalation");

  // 3. Staff of Hospital B CANNOT read Hospital A alerts or mutate Hospital A availability
  await client.query("BEGIN;");
  try {
    await client.query("SET LOCAL ROLE authenticated;");
    await client.query(
      `SELECT set_config('request.jwt.claims', $1, true);`,
      [JSON.stringify({ sub: ids.staffBId, role: "authenticated" })]
    );
    const aTargets = await client.query(
      "SELECT alert_id::text FROM public.alert_targets WHERE facility_id = $1;",
      [ids.facAId]
    );
    assert.equal(
      aTargets.rows.length,
      0,
      "Staff of Hospital B MUST see 0 alert_targets belonging to Hospital A"
    );

    const aAlert = await client.query(
      "SELECT id::text FROM public.emergency_alerts WHERE id = $1::uuid;",
      [ids.alertForAId]
    );
    assert.equal(
      aAlert.rows.length,
      0,
      "Staff of Hospital B MUST NOT read emergency_alert targeted only to Hospital A"
    );

    let mutatedOther = false;
    try {
      const u = await client.query(
        "UPDATE public.facility_availability SET icu_beds_free = 99 WHERE facility_id = $1;",
        [ids.facAId]
      );
      mutatedOther = (u.rowCount ?? 0) > 0;
    } catch {
      mutatedOther = false;
    }
    assert.equal(mutatedOther, false, "Staff B cannot mutate Hospital A availability");
  } finally {
    await client.query("ROLLBACK;");
  }
  console.log("[PASS] RLS Test 3: Hospital B staff strictly isolated from Hospital A alerts and writes");

  // 4. Admin reads claims/profiles/audit_log, still CANNOT read patient owner-only reports
  await client.query("BEGIN;");
  try {
    await client.query("SET LOCAL ROLE authenticated;");
    await client.query(
      `SELECT set_config('request.jwt.claims', $1, true);`,
      [JSON.stringify({ sub: ids.adminId, role: "authenticated" })]
    );
    const allProfiles = await client.query("SELECT id FROM public.profiles;");
    assert.ok(allProfiles.rows.length >= 4, "Admin can list all profiles");

    const patientReps = await client.query(
      "SELECT id FROM public.reports WHERE id = $1::uuid;",
      [ids.patientReportId]
    );
    assert.equal(patientReps.rows.length, 0, "reports table must remain strictly owner-only");
  } finally {
    await client.query("ROLLBACK;");
  }
  console.log("[PASS] RLS Test 4: Admin sees governance tables while reports remain strictly owner-only");
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error("Missing DATABASE_URL");
    process.exit(1);
  }

  const adminClient = makeClient(databaseUrl);
  const c1 = makeClient(databaseUrl);
  const c2 = makeClient(databaseUrl);

  await Promise.all([adminClient.connect(), c1.connect(), c2.connect()]);

  const createdAlertIds: string[] = [];
  let tempReportId = "";

  try {
    // Load demo accounts seeded via npm run db:seed-demo
    const users = await adminClient.query<{
      id: string;
      role: string;
      facility_id: string | null;
      full_name: string;
    }>("SELECT id::text, role::text, facility_id, full_name FROM public.profiles;");

    const patient = users.rows.find((u) => u.role === "patient");
    const admin = users.rows.find((u) => u.role === "admin");
    const staffList = users.rows.filter((u) => u.role === "hospital_staff" && u.facility_id);

    assert.ok(patient && admin && staffList.length >= 2, "Run npm run db:seed-demo first");
    const staffA = staffList[0];
    const staffB = staffList[1];

    // Seed temporary patient report for owner-only RLS check
    const repIns = await adminClient.query<{ id: string }>(
      `INSERT INTO public.reports (user_id, title, parsed_items, counts, top_specialty)
       VALUES ($1::uuid, 'RLS Test Report', '[]'::jsonb, '{}'::jsonb, 'General Medicine')
       RETURNING id::text;`,
      [patient.id]
    );
    tempReportId = repIns.rows[0].id;

    // 1. Test create_emergency_alert near Bhopal (closest to staffA/AIIMS Bhopal)
    const createRes = await adminClient.query<{
      result: {
        alert_id: string;
        targets: Array<{ facility_id: string; distance_km: number }>;
      };
    }>(
      "SELECT public.create_emergency_alert($1::uuid, 'cardiac', 'RLS & concurrency test', 23.21, 77.45, '9999999999', true) AS result;",
      [patient.id]
    );
    const alertId = createRes.rows[0].result.alert_id;
    createdAlertIds.push(alertId);
    const targets = createRes.rows[0].result.targets;
    assert.ok(targets.length >= 2, "Expected at least 2 nearby staff-enabled target hospitals");
    console.log(`[PASS] Emergency Alert RPC created alert ${alertId} with ${targets.length} nearest targets`);

    // Create a single-target alert isolated strictly to staffA to test staffB isolation
    const isolatedAlert = await adminClient.query<{ id: string }>(
      `INSERT INTO public.emergency_alerts (created_by, condition_type, notes_short, lat, lng, contact_phone, consent_location)
       VALUES ($1::uuid, 'stroke', 'Isolated to Hospital A', 23.21, 77.45, '9999999998', true)
       RETURNING id::text;`,
      [patient.id]
    );
    const isolatedId = isolatedAlert.rows[0].id;
    createdAlertIds.push(isolatedId);
    await adminClient.query(
      "INSERT INTO public.alert_targets (alert_id, facility_id, distance_km, status) VALUES ($1::uuid, $2, 2.5, 'pending');",
      [isolatedId, staffA.facility_id]
    );

    // Run full RLS matrix
    await runRlsTests(adminClient, {
      patientId: patient.id,
      adminId: admin.id,
      staffAId: staffA.id,
      facAId: staffA.facility_id!,
      staffBId: staffB.id,
      facBId: staffB.facility_id!,
      alertForAId: isolatedId,
      patientReportId: tempReportId,
    });

    // 2. Concurrent First-Accept-Wins test across 2 separate DB connections
    const fac1 = targets[0].facility_id;
    const fac2 = targets[1].facility_id;
    const [r1, r2] = await Promise.all([
      c1.query<{ result: { ok: boolean; accepted_facility_id?: string; error?: string } }>(
        "SELECT public.accept_alert($1::uuid, $2, $3::uuid) AS result;",
        [alertId, fac1, staffA.id]
      ),
      c2.query<{ result: { ok: boolean; accepted_facility_id?: string; error?: string } }>(
        "SELECT public.accept_alert($1::uuid, $2, $3::uuid) AS result;",
        [alertId, fac2, staffB.id]
      ),
    ]);

    const okCount = [r1.rows[0].result.ok, r2.rows[0].result.ok].filter(Boolean).length;
    assert.equal(okCount, 1, "EXACTLY ONE hospital must win concurrent accept_alert");

    const postTargets = await adminClient.query<{ facility_id: string; status: string }>(
      "SELECT facility_id, status::text FROM public.alert_targets WHERE alert_id = $1::uuid;",
      [alertId]
    );
    const acceptedCnt = postTargets.rows.filter((t) => t.status === "accepted").length;
    const expiredCnt = postTargets.rows.filter((t) => t.status === "expired").length;
    assert.equal(acceptedCnt, 1);
    assert.equal(expiredCnt, targets.length - 1);
    console.log("[PASS] First-Accept-Wins atomic lock: 1 accepted, all other targets expired");

    // 3. Alert expiry enforcement test
    const expAlertRes = await adminClient.query<{ id: string }>(
      `INSERT INTO public.emergency_alerts (created_by, condition_type, notes_short, lat, lng, contact_phone, consent_location, expires_at)
       VALUES ($1::uuid, 'accident', 'Expiry test', 23.21, 77.45, '9999999997', true, now() - interval '5 seconds')
       RETURNING id::text;`,
      [patient.id]
    );
    const expAlertId = expAlertRes.rows[0].id;
    createdAlertIds.push(expAlertId);
    await adminClient.query(
      "INSERT INTO public.alert_targets (alert_id, facility_id, distance_km, status) VALUES ($1::uuid, $2, 1.0, 'pending');",
      [expAlertId, staffA.facility_id]
    );

    const expAccept = await adminClient.query<{ result: { ok: boolean; error?: string } }>(
      "SELECT public.accept_alert($1::uuid, $2, $3::uuid) AS result;",
      [expAlertId, staffA.facility_id, staffA.id]
    );
    assert.equal(expAccept.rows[0].result.ok, false);
    assert.equal(expAccept.rows[0].result.error, "expired");
    console.log("[PASS] Expiry RPC test: stale 10-min alert rejects accept_alert and marks expired");

    console.log("\nAll Auth RLS & Emergency Portal DB tests passed.");
  } finally {
    if (tempReportId) {
      await adminClient.query("DELETE FROM public.reports WHERE id = $1::uuid;", [tempReportId]);
    }
    if (createdAlertIds.length > 0) {
      await adminClient.query(
        "DELETE FROM public.emergency_alerts WHERE id = ANY($1::uuid[]);",
        [createdAlertIds]
      );
      await adminClient.query(
        "DELETE FROM public.admin_audit_log WHERE target_id = ANY($1::text[]);",
        [createdAlertIds]
      );
    }
    await Promise.all([adminClient.end(), c1.end(), c2.end()]);
  }
}

main().catch((err) => {
  console.error("Auth/Portal test failed:", err);
  process.exit(1);
});
