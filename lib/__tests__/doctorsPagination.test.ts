import assert from "node:assert/strict";
import {
  queryDoctorsPaginated,
  queryOfflineDoctorsPaginated,
} from "../doctorsQuery";
import {
  HOSPITAL_INITIAL_SIZE,
  HOSPITAL_OVERFLOW_THRESHOLD,
  HOSPITAL_PAGE_SIZE,
  INITIAL_PAGE_SIZE,
  PAGE_SIZE,
} from "../../components/ShowMoreFooter";
import { CITY_CENTERS } from "../geo";

async function run() {
  // Verify exported UI pagination constants
  assert.equal(INITIAL_PAGE_SIZE, 3);
  assert.equal(PAGE_SIZE, 5);
  assert.equal(HOSPITAL_OVERFLOW_THRESHOLD, 12);
  assert.equal(HOSPITAL_INITIAL_SIZE, 6);
  assert.equal(HOSPITAL_PAGE_SIZE, 6);

  // 1. Offline paginated page 1 (limit=3, offset=0) without coords -> relevance + name sort
  const page1 = queryOfflineDoctorsPaginated({
    limit: INITIAL_PAGE_SIZE,
    offset: 0,
  });
  assert.equal(page1.mode, "offline");
  assert.equal(page1.items.length, 3);
  assert.ok(page1.total > 10, `Expected >10 seeded doctors, got ${page1.total}`);
  assert.equal(page1.nextOffset, 3);

  // Verify lightweight payload (no large arrays or unused heavy fields)
  const sampleRow = page1.items[0] as unknown as Record<string, unknown>;
  assert.equal("availableDays" in sampleRow, false);
  assert.equal("estimatedMinutes" in sampleRow, false);

  // 2. "Show more" page 2 (limit=5, offset=3)
  const page2 = queryOfflineDoctorsPaginated({
    limit: PAGE_SIZE,
    offset: page1.nextOffset ?? 3,
  });
  assert.equal(page2.items.length, 5);
  assert.equal(page2.total, page1.total);
  assert.equal(page2.nextOffset, 8);
  const page1Ids = new Set(page1.items.map((d) => d.doctorId));
  for (const row of page2.items) {
    assert.equal(page1Ids.has(row.doctorId), false, "No duplicate doctor across pages");
  }

  // 3. Exhaust pagination until nextOffset === null
  const seenIds = new Set<string>();
  let cursor: number | null = 0;
  let pagesFetched = 0;
  while (cursor !== null) {
    const res = queryOfflineDoctorsPaginated({
      limit: cursor === 0 ? INITIAL_PAGE_SIZE : PAGE_SIZE,
      offset: cursor,
    });
    for (const item of res.items) seenIds.add(item.doctorId);
    cursor = res.nextOffset;
    pagesFetched++;
    assert.ok(pagesFetched < 200, "Pagination loop guard");
  }
  assert.equal(seenIds.size, page1.total, "Paginating to end must visit every item");

  // 4. Location granted (coordinates sent) -> strict ascending distanceKm sort
  const indoreCoords = CITY_CENTERS.Indore;
  const nearPage = queryOfflineDoctorsPaginated({
    limit: 10,
    offset: 0,
    lat: indoreCoords.lat,
    lng: indoreCoords.lng,
  });
  for (let i = 1; i < nearPage.items.length; i++) {
    assert.ok(
      nearPage.items[i].distanceKm >= nearPage.items[i - 1].distanceKm,
      "Expected ascending distanceKm when coordinates are sent"
    );
  }
  assert.equal(nearPage.items[0].cityName, "Indore");

  // 5. Filtered queries update total and reset pagination cleanly
  const cardio = queryOfflineDoctorsPaginated({
    specialty: "Cardiology",
    hospitalType: "government",
    limit: INITIAL_PAGE_SIZE,
    offset: 0,
  });
  assert.ok(cardio.total > 0 && cardio.total < page1.total);
  for (const d of cardio.items) {
    assert.equal(d.specialty, "Cardiology");
    assert.equal(d.facilityType, "government");
  }

  // Measure payload size reduction (3 rows vs 90 rows)
  const payload3Bytes = Buffer.byteLength(JSON.stringify(page1), "utf8");
  const full90 = queryOfflineDoctorsPaginated({ limit: 50, offset: 0 });
  const page2_50 = queryOfflineDoctorsPaginated({ limit: 50, offset: 50 });
  const payloadOldBytes =
    Buffer.byteLength(JSON.stringify(full90.items), "utf8") +
    Buffer.byteLength(JSON.stringify(page2_50.items.slice(0, 40)), "utf8");

  // 6. Test queryDoctorsPaginated (live Postgres SQL if configured, else clean offline fallback)
  const apiRes = await queryDoctorsPaginated({
    limit: INITIAL_PAGE_SIZE,
    offset: 0,
    lat: CITY_CENTERS.Bhopal.lat,
    lng: CITY_CENTERS.Bhopal.lng,
  });
  assert.equal(apiRes.items.length, Math.min(INITIAL_PAGE_SIZE, apiRes.total));
  assert.ok(apiRes.mode === "live" || apiRes.mode === "offline");

  console.log(
    `[PASS] Doctors pagination tests passed | offlineTotal=${page1.total} | activeMode=${apiRes.mode} (total=${apiRes.total}) | 3-row payload=${payload3Bytes}B vs 90-row=${payloadOldBytes}B`
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
