/** Business rules: phone validation, consult tiers, consent wording. Run: npx tsx lib/__tests__/business.test.ts */
import assert from "node:assert/strict";
import { consentText, consultTerms, FREE_CONSULT_MINUTES, normalizeIndianMobile, PARTNER_PLANS } from "../business";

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
console.log("[PASS] Business rules: phone, consult tiers, consent, plans.");
