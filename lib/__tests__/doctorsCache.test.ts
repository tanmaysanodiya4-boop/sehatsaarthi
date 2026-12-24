import assert from "node:assert/strict";
import { isSharedDoctorQuery } from "@/lib/doctorsCache";
import { CITY_CENTERS } from "@/lib/geo";

const ask = (q: Record<string, string>) => isSharedDoctorQuery(new URLSearchParams(q));
const b = CITY_CENTERS.Bhopal;
const bhopal = { lat: b.lat.toFixed(4), lng: b.lng.toFixed(4) };

assert.equal(ask({ specialty: "Cardiology", ...bhopal, search: "" }), true, "the city default is the same for everybody");
assert.equal(ask({ specialty: "All" }), true);
// A person's own place or words are never kept, however close they are to the centre.
assert.equal(ask({ ...bhopal, lat: (b.lat + 0.0001).toFixed(4) }), false);
assert.equal(ask({ lat: "22.7196", lng: "" }), false);
assert.equal(ask({ lat: String(b.lat + 0.00001), lng: bhopal.lng }), false);
assert.equal(ask({ ...bhopal, search: "Dr. Verma" }), false);
console.log("doctorsCache.test.ts: all checks passed");
