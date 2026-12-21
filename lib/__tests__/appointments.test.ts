/**
 * Unit tests for Appointments store, calendar days-left math,
 * legacy "sehat_v1_plans" migration, and /cost -> /appointments flow.
 *
 * Run via: npx.cmd tsx lib/__tests__/appointments.test.ts
 */
import assert from "node:assert/strict";
import {
  APPOINTMENTS_STORAGE_KEY,
  LEGACY_PENDING_PLAN_KEY,
  LEGACY_PLANS_KEY,
  LEGACY_PROFILE_KEY,
  buildIcsContent,
  computeDaysLeft,
  createAppointmentLocal,
  getAppointments,
  migrateLegacyPlansStorage,
  partitionAppointments,
} from "../appointments";

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number) {
    return Array.from(this.map.keys())[index] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
}

function run() {
  // 1. Days-left math tests
  const refToday = new Date(2026, 0, 30, 14, 30); // Jan 30, 2026 14:30 local
  const resToday = computeDaysLeft("2026-01-30", refToday);
  assert.equal(resToday?.daysLeft, 0);
  assert.equal(resToday?.isToday, true);
  assert.equal(resToday?.labelEn, "Today");

  const resTomorrow = computeDaysLeft("2026-01-31", refToday);
  assert.equal(resTomorrow?.daysLeft, 1);
  assert.equal(resTomorrow?.isTomorrow, true);
  assert.equal(resTomorrow?.labelEn, "Tomorrow");

  // Month boundary: Jan 30 -> Feb 2 = +3 days
  const resMonthBoundary = computeDaysLeft("2026-02-02", refToday);
  assert.equal(resMonthBoundary?.daysLeft, 3);
  assert.equal(resMonthBoundary?.labelEn, "3 days left");

  // 30 days ahead from Jan 30 -> Mar 1 (2026 non-leap year)
  const res30d = computeDaysLeft("2026-03-01", refToday);
  assert.equal(res30d?.daysLeft, 30);
  assert.equal(res30d?.labelEn, "30 days left");

  // Year boundary: Dec 30, 2026 -> Jan 2, 2027 = +3 days
  const resYearEnd = new Date(2026, 11, 30, 22, 15);
  const resYearCross = computeDaysLeft("2027-01-02", resYearEnd);
  assert.equal(resYearCross?.daysLeft, 3);
  assert.equal(resYearCross?.labelEn, "3 days left");

  // Past date
  const resPast = computeDaysLeft("2026-01-25", refToday);
  assert.equal(resPast?.daysLeft, -5);
  assert.equal(resPast?.isPast, true);

  // 2. Migration from legacy "sehat_v1_plans"
  const storage = new MemoryStorage();
  storage.setItem(
    LEGACY_PLANS_KEY,
    JSON.stringify([
      {
        id: "old-1",
        treatmentId: "trt-07",
        treatmentName: "Knee Replacement",
        hospitalId: "bhp-05",
        hospitalName: "Chirayu Medical College",
        city: "Bhopal",
        budget: 145000,
        targetDate: "2026-03-10",
        notes: "Bring X-ray",
      },
      {
        id: "old-nodate",
        treatmentId: "trt-01",
        hospitalName: "No Date Hosp",
        city: "Indore",
        budget: 500,
      },
    ])
  );
  storage.setItem(LEGACY_PROFILE_KEY, JSON.stringify({ name: "Demo" }));
  storage.setItem(LEGACY_PENDING_PLAN_KEY, JSON.stringify({ treatmentId: "trt-01" }));

  const migrated = migrateLegacyPlansStorage(storage);
  assert.equal(migrated.length, 1, "Only dated legacy plan should migrate into appointments");
  assert.equal(migrated[0].appointmentDate, "2026-03-10");
  assert.equal(migrated[0].hospitalName, "Chirayu Medical College");
  assert.equal(storage.getItem(LEGACY_PLANS_KEY), null, "Legacy plans key must be deleted");
  assert.equal(storage.getItem(LEGACY_PROFILE_KEY), null, "Legacy profile key must be deleted");
  assert.equal(storage.getItem(LEGACY_PENDING_PLAN_KEY), null, "Legacy pending key must be deleted");
  assert.ok(storage.getItem(APPOINTMENTS_STORAGE_KEY), "New appointments key must be saved");

  // 3. /cost -> /appointments create & sorting flow
  const costAppt = createAppointmentLocal(
    {
      treatmentId: "trt-06",
      treatmentName: "Cataract Surgery",
      hospitalId: "bhp-01",
      hospitalName: "AIIMS Bhopal",
      city: "Bhopal",
      budget: 18500,
      estimateLow: 12000,
      estimateHigh: 18500,
      appointmentDate: "2026-02-15",
      time: "10:30",
      note: "OPD registration",
      status: "planned",
    },
    storage
  );
  assert.ok(costAppt.id);

  const list = getAppointments(storage);
  assert.equal(list.length, 2);
  assert.equal(list[0].appointmentDate, "2026-02-15", "Nearest date must sort first");

  const { upcoming, past } = partitionAppointments(list, refToday);
  assert.equal(upcoming.length, 2);
  assert.equal(past.length, 0);

  const ics = buildIcsContent(costAppt);
  assert.ok(ics.includes("BEGIN:VCALENDAR") && ics.includes("AIIMS Bhopal"));

  console.log("[PASS] All appointments tests passed (days-left, migration, store & ICS).");
}

run();
