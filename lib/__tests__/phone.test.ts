import assert from "node:assert/strict";
import { hospitalTel } from "@/lib/phone";

// A missing number is stored as 108 in the hospital list: "Call" must not quietly ring the ambulance line.
for (const none of ["108", " 108 ", "112", "", null, undefined, "Not recorded", "12"]) assert.equal(hospitalTel(none), null, `no link for ${none}`);
assert.equal(hospitalTel("0755-2742212"), "tel:07552742212");
assert.equal(hospitalTel("+91 755 2742212"), "tel:+917552742212");
assert.equal(hospitalTel("0755-2540222; 0755-2540223"), "tel:07552540222", "the first of several numbers");
console.log("phone.test.ts: all checks passed");
