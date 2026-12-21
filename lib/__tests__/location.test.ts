/**
 * Mocked Geolocation & Location-First Discovery Tests
 * Covers all states: granted, denied (error & Permissions API), timeout,
 * unavailable (unsupported & insecure context), 30-minute stale expiry,
 * approximate road distance / travel ETA, and Addendum mental health / Tele-MANAS checks.
 */

import assert from "node:assert/strict";
import { computeDistanceMetrics } from "../geo";
import {
  LOCATION_SESSION_KEY,
  LOCATION_TTL_MS,
  acquireDeviceLocation,
  readSessionLocation,
  resolveEffectiveLocation,
  writeSessionLocation,
  type StorageLike,
} from "../location";
import { analyzeConversation } from "../symptomEngine";

class MemorySessionStorage implements StorageLike {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

async function runTests() {
  console.log("=== Geolocation States & Addendum Unit Tests ===\n");

  // 1. GRANTED state + sessionStorage TTL persistence
  const store = new MemorySessionStorage();
  const grantedOutcome = await acquireDeviceLocation({
    isSecure: true,
    hostname: "sehatsaarthi.vercel.app",
    now: () => 1_700_000_000_000,
    permissions: {
      query: async () => ({ state: "prompt" }),
    },
    geolocation: {
      getCurrentPosition: (ok) => {
        ok({
          coords: { latitude: 23.2599, longitude: 77.4126, accuracy: 85.4 },
        });
      },
    },
  });
  assert.equal(grantedOutcome.status, "granted");
  assert.equal(grantedOutcome.accuracyMeters, 85);
  assert.deepEqual(grantedOutcome.coords, { lat: 23.2599, lng: 77.4126 });

  writeSessionLocation(
    {
      status: "granted",
      source: "gps",
      coords: grantedOutcome.coords,
      accuracyMeters: grantedOutcome.accuracyMeters,
      updatedAt: 1_700_000_000_000,
      selectedTown: null,
      promptDismissed: true,
      errorReason: null,
    },
    store
  );
  const freshRead = readSessionLocation(store, 1_700_000_000_000 + 60_000);
  assert.equal(freshRead.status, "granted");
  const resolvedGranted = resolveEffectiveLocation(freshRead);
  assert.equal(resolvedGranted.hasExplicitLocation, true);
  assert.ok(resolvedGranted.labelEn.includes("±85 m"));
  console.log("[PASS] granted state + accuracy radius + fresh session read");

  // 2. STALE state after 30 minutes
  const staleRead = readSessionLocation(
    store,
    1_700_000_000_000 + LOCATION_TTL_MS + 1000
  );
  assert.equal(staleRead.status, "stale");
  assert.equal(staleRead.coords, null);
  assert.ok(store.getItem(LOCATION_SESSION_KEY) !== null);
  console.log("[PASS] 30-minute GPS expiry -> stale state & coordinates cleared");

  // 3. DENIED via browser geolocation error code 1
  const deniedErr = await acquireDeviceLocation({
    isSecure: true,
    permissions: { query: async () => ({ state: "prompt" }) },
    geolocation: {
      getCurrentPosition: (_ok, err) => {
        err?.({ code: 1, message: "User denied Geolocation" });
      },
    },
  });
  assert.equal(deniedErr.status, "denied");
  assert.equal(deniedErr.errorReason, "permission_denied");
  console.log("[PASS] denied state (error code=1)");

  // 4. DENIED via Permissions API — must NEVER call geolocation.getCurrentPosition again
  let calledAfterDeny = false;
  const deniedPerm = await acquireDeviceLocation({
    isSecure: true,
    permissions: { query: async () => ({ state: "denied" }) },
    geolocation: {
      getCurrentPosition: () => {
        calledAfterDeny = true;
      },
    },
  });
  assert.equal(deniedPerm.status, "denied");
  assert.equal(calledAfterDeny, false, "Must never re-prompt after Permissions API denial");
  console.log("[PASS] denied via Permissions API -> skipped OS re-prompt");

  // 5. TIMEOUT state (error code 3 -> unavailable with errorReason=timeout)
  const timeoutOutcome = await acquireDeviceLocation({
    isSecure: true,
    permissions: { query: async () => ({ state: "prompt" }) },
    geolocation: {
      getCurrentPosition: (_ok, err) => {
        err?.({ code: 3, message: "Timeout expired" });
      },
    },
  });
  assert.equal(timeoutOutcome.status, "unavailable");
  assert.equal(timeoutOutcome.errorReason, "timeout");
  console.log("[PASS] timeout state (error code=3 -> unavailable)");

  // 6. UNAVAILABLE states (unsupported API & insecure context)
  const unsupportedOutcome = await acquireDeviceLocation({
    isSecure: true,
    geolocation: null,
  });
  assert.equal(unsupportedOutcome.status, "unavailable");
  assert.equal(unsupportedOutcome.errorReason, "geolocation_unsupported");

  const insecureOutcome = await acquireDeviceLocation({
    isSecure: false,
    hostname: "example.com",
    geolocation: {
      getCurrentPosition: () => {},
    },
  });
  assert.equal(insecureOutcome.status, "unavailable");
  assert.equal(insecureOutcome.errorReason, "insecure_context");
  console.log("[PASS] unavailable states (unsupported API & insecure context)");

  // 7. Distance metrics (straight haversine, approx road x1.3, rough travel ETA)
  const dm = computeDistanceMetrics(23.2599, 77.4126, 23.2067, 77.4586);
  assert.ok(dm.straightKm > 0);
  assert.equal(dm.approxRoadKm, Math.round(dm.straightKm * 1.3 * 10) / 10);
  assert.ok(dm.estimatedMinutes >= 4);
  assert.ok(dm.travelLabelEn.includes("approx."));
  console.log("[PASS] distance + approx road + travel ETA:", dm);

  // 8. Addendum mental health & crisis protocol verification
  const mhDeva = analyzeConversation(
    [],
    "मुझे बहुत डिप्रेशन और मानसिक परेशानी हो रही है",
    "hi"
  );
  assert.equal(mhDeva.primarySpecialty, "Psychiatry");

  const mhCrisis = analyzeConversation([], "main marna chahta hoon", "en");
  assert.equal(mhCrisis.primarySpecialty, "Psychiatry");
  assert.equal(mhCrisis.urgency, "emergency");
  assert.equal(mhCrisis.isSelfHarm, true);
  assert.ok(mhCrisis.compassionateMessage?.includes("14416"));
  console.log("[PASS] mental health & Tele-MANAS 14416 crisis routing");

  console.log("\nPASS: All location & addendum unit tests succeeded.");
}

runTests();
