/** Business rules: phone validation, consult tiers, consent wording. Run: npx tsx lib/__tests__/business.test.ts */
import assert from "node:assert/strict";
import { activePlan, consentText, consultTerms, FREE_CONSULT_MINUTES, maskPhone, normalizeIndianMobile, PARTNER_PLANS, patientsToCover } from "../business";
import { hospitalSample } from "../hospitalSample";

assert.equal(normalizeIndianMobile("+91 98765 43210"), "9876543210");
assert.equal(normalizeIndianMobile("09876543210"), "9876543210");
assert.equal(normalizeIndianMobile("98765-43210"), "9876543210");
assert.equal(normalizeIndianMobile("12345"), null);
assert.equal(normalizeIndianMobile("5876543210"), null, "Indian mobiles start 6-9");

const free = consultTerms(false);
const prem = consultTerms(true);
assert.equal(free.tier, "free");
assert.equal(free.minutes, FREE_CONSULT_MINUTES);
assert.ok(prem.minutes > free.minutes, "premium gets a longer call");
assert.ok(prem.priority > free.priority, "premium jumps the queue");

const c = consentText("AIIMS Bhopal");
assert.match(c, /AIIMS Bhopal/);
assert.match(c, /name, phone number/);
assert.match(c, /shares nothing else/);

assert.ok(PARTNER_PLANS.every((p) => p.monthlyFeeInr > 0), "partners pay a fixed fee");
// Only an active plan counts; paused, held or missing means the free listing.
assert.equal(activePlan(null), null);
assert.equal(activePlan({ plan: "plus", status: "paused" }), null);
assert.equal(activePlan({ plan: "plus", status: "pending" }), null);
assert.equal(activePlan({ plan: "plus", status: "active" }), "plus");
assert.equal(activePlan({ plan: "standard", status: "active" }), "standard");

assert.equal(patientsToCover(4999, 500), 10);
assert.equal(patientsToCover(5000, 500), 10);
assert.equal(patientsToCover(4999, 0), null);
assert.equal(patientsToCover(4999, Number("")), null);

assert.equal(maskPhone("9876543210"), "98••••••10");
assert.equal(maskPhone("123"), "", "too short to hide safely");
assert.equal(maskPhone(null), "");

// The public sample must never look like a real hospital or patient.
const { portal, biz } = hospitalSample();
assert.match(portal.facility!.name_display, /Example/);
assert.ok(biz.leads.every((l) => /Example/.test(l.patient_name) && l.patient_phone.includes("•")));

console.log("[PASS] Business rules: phone, consult tiers, consent, plans.");
