import assert from "node:assert/strict";
import path from "node:path";
import dotenv from "dotenv";
import { Pool } from "pg";
import { NextRequest } from "next/server";
import { computeQualityScore } from "../qualityIndex";
import { computeProcedurePrice } from "../procedurePrice";
import { rankHospitals, DEFAULT_PREFERENCES } from "../recommend";
import { getAllHospitals, getTreatmentById } from "../data";
import { GET as getSnapshot } from "../../app/api/data/snapshot/route";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });

async function runTests() {
  console.log("=== D8: Data Trust Layer QA & Unit Tests ===");

  // 1. Unit Tests: Quality Index (unknown lowers confidence, medical college > DH > clinic)
  const medCollegeQ = computeQualityScore({
    nabhVerified: true,
    pmjayQualityVerified: true,
    pmjayEmpanelled: true,
    emergency24x7: true,
    emergencySource: "osm",
    icuAvailable: true,
    nicuAvailable: true,
    bloodBankAvailable: true,
    ambulanceAvailable: true,
    ctAvailable: true,
    mriAvailable: true,
    labAvailable: true,
    departmentCount: 12,
    doctorCount: 30,
    servicesSource: "modeled",
  });
  const unverifiedClinicQ = computeQualityScore({
    nabhVerified: null,
    pmjayQualityVerified: null,
    pmjayEmpanelled: null,
    emergency24x7: null,
    icuAvailable: null,
    nicuAvailable: null,
    bloodBankAvailable: null,
    ambulanceAvailable: null,
    ctAvailable: null,
    mriAvailable: null,
    labAvailable: null,
    departmentCount: 1,
    doctorCount: 1,
  });
  assert.equal(medCollegeQ.qualityIndex, 100);
  assert.ok(medCollegeQ.confidence > 0.75);
  assert.ok(unverifiedClinicQ.qualityIndex < 15);
  assert.ok(unverifiedClinicQ.confidence < 0.35);
  console.log(
    `[PASS] Quality Index unit test: Verified MedCollege=${medCollegeQ.qualityIndex} (conf=${medCollegeQ.confidence}) vs Unverified Clinic=${unverifiedClinicQ.qualityIndex} (conf=${unverifiedClinicQ.confidence})`
  );

  // 2. Unit Tests: Procedure Price Calculation
  const govtGeneral = computeProcedurePrice({
    hbpTierRate: 30000,
    hbpProvenance: "official",
    facilityType: "district_hospital",
    roomType: "general",
    stayDays: 4,
  });
  const pvtRoomPrivate = computeProcedurePrice({
    hbpTierRate: 30000,
    hbpProvenance: "modeled",
    facilityType: "private_multispecialty",
    roomType: "private",
    stayDays: 4,
  });
  assert.ok(govtGeneral.priceMid < pvtRoomPrivate.priceMid);
  assert.equal(govtGeneral.basis.hbpProvenance, "official");
  assert.equal(pvtRoomPrivate.basis.hbpProvenance, "modeled");
  console.log(
    `[PASS] Procedure Price unit test: DH General=${govtGeneral.priceLow}-${govtGeneral.priceHigh} vs Pvt Room=${pvtRoomPrivate.priceLow}-${pvtRoomPrivate.priceHigh}`
  );

  // 3. Unit Tests: Recommendation Ranking + Unknown status note
  const hospitals = getAllHospitals().slice(0, 3).map((h, i) => ({
    ...h,
    pmjayStatus: i === 0 ? null : true,
    nabhStatus: i === 0 ? null : "accredited",
  }));
  const trt = getTreatmentById("trt-04")!;
  const rank = (trustedIds?: Set<string>) => rankHospitals(
    hospitals.map((h, idx) => ({
      hospital: h,
      distanceKm: 2 + idx * 3,
      estimatedCost: 25000 + idx * 12000,
      costLow: 21000 + idx * 10000,
      costHigh: 29000 + idx * 14000,
      itemized: {
        consultation: 2000,
        diagnostics: 3000,
        procedure: 15000,
        medicines: 3500,
        followUp: 1500,
      },
      pmjayEmpanelled: h.pmjayEmpanelled,
    })),
    trt,
    DEFAULT_PREFERENCES,
    { useRealCost: false, trustedIds }
  );
  const ranked = rank();
  assert.equal(ranked.length, 3);
  assert.ok(ranked.every((r) => r.partnerBonus === 0));
  // A trusted partner gains 3 points at most, and only with the right department.
  for (const r of rank(new Set(hospitals.map((h) => h.id)))) {
    const before = ranked.find((x) => x.candidate.hospital.id === r.candidate.hospital.id)!;
    assert.equal(r.partnerBonus, r.hasSpecialty ? 3 : 0);
    assert.ok(r.totalScore - before.totalScore <= 3.001 && r.totalScore <= 100);
  }
  assert.equal(ranked[0].rank, 1);
  assert.ok(ranked[0].explanation.en.length > 10);
  console.log(`[PASS] Recommendation unit test: Top=${ranked[0].candidate.hospital.name}, score=${ranked[0].totalScore}`);

  // 4. Fallback Test: Remove DATABASE_URL & reset global pool, verify /api/data/snapshot falls back cleanly to JSON
  const savedDbUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  const g = global as unknown as { __sehatPgPool?: unknown };
  const savedPool = g.__sehatPgPool;
  delete g.__sehatPgPool;

  const fallbackRes = await getSnapshot(new NextRequest("http://localhost/api/data/snapshot"));
  assert.equal(fallbackRes.status, 200);
  const fallbackJson = (await fallbackRes.json()) as {
    mode: string;
    facilities: unknown[];
    treatments: unknown[];
  };
  assert.equal(fallbackRes.status, 200);
  assert.equal(fallbackJson.mode, "offline");
  assert.equal(fallbackJson.facilities.length, 30);
  assert.ok(fallbackJson.treatments.length >= 120, `Expected >=120 treatments, got ${fallbackJson.treatments.length}`);
  console.log(
    `[PASS] Fallback test (DATABASE_URL unset): status=${fallbackRes.status}, mode=${fallbackJson.mode}, facilities=${fallbackJson.facilities.length}, treatments=${fallbackJson.treatments.length}`
  );

  // Restore DATABASE_URL for RLS verification
  if (savedDbUrl) process.env.DATABASE_URL = savedDbUrl;
  g.__sehatPgPool = savedPool;

  // 5. Supabase RLS Verification (anon can SELECT public reference tables, CANNOT write or read operational tables)
  if (savedDbUrl) {
    const pool = new Pool({
      connectionString: savedDbUrl,
      ssl:
        savedDbUrl.includes("localhost") || savedDbUrl.includes("127.0.0.1")
          ? false
          : { rejectUnauthorized: false },
    });
    const client = await pool.connect();
    try {
      // Public read allowed
      await client.query("BEGIN;");
      await client.query("SET LOCAL ROLE anon;");
      const readRes = await client.query("SELECT COUNT(*)::int AS cnt FROM facilities;");
      assert.ok(readRes.rows[0].cnt >= 14000);
      await client.query("ROLLBACK;");

      const assertAnonDenied = async (sql: string) => {
        await client.query("BEGIN;");
        await client.query("SET LOCAL ROLE anon;");
        await assert.rejects(
          () => client.query(sql),
          (err: unknown) => {
            const e = err as { code?: string };
            return e.code === "42501";
          }
        );
        await client.query("ROLLBACK;");
      };

      // Public write on reference table must fail with 42501
      await assertAnonDenied(
        "INSERT INTO states (id, code, name, source_id, provenance, confidence) VALUES ('x', 'XX', 'Test', 'src-osm-overpass', 'demo', 0.5);"
      );
      // Public write on data_reports must fail with 42501 (all writes server-side!)
      await assertAnonDenied(
        "INSERT INTO data_reports (facility_id, field, message, source_id) VALUES (NULL, 'phone', 'hack', 'src-demo-seed');"
      );
      // Public read on admin_audit_log must fail with 42501
      await assertAnonDenied("SELECT * FROM admin_audit_log LIMIT 1;");

      console.log(
        `[PASS] Supabase RLS check: anon read verified (${readRes.rows[0].cnt} facilities), anon writes & admin_audit_log read strictly denied (42501)`
      );
    } finally {
      client.release();
      await pool.end();
    }
  }
}

runTests().catch((err) => {
  console.error("QA Test Failed:", err);
  process.exit(1);
});
