/** Business rules: phone validation, consult tiers, consent wording. Run: npx tsx lib/__tests__/business.test.ts */
import assert from "node:assert/strict";
import { activePlan, consentText, consultTerms, FREE_CONSULT_MINUTES, isTrustedPartner, maskPhone, normalizeIndianMobile, PARTNER_PLANS, patientsToCover, placePartner, PREMIUM_PRICE_INR, readOffer } from "../business";
import { loadPremium } from "../businessServer";
import { demoArrival, demoBusinessAction, demoExpire, demoPortalAction, newDemoHospital } from "../hospitalDemo";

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

// The demo hospital must never look like a real hospital or patient.
let demo = newDemoHospital();
assert.match(demo.portal.facility!.name_display, /^Demo Hospital/);
assert.ok(demo.biz.leads.every((l) => /\(example\)/.test(l.patient_name) && l.patient_phone.includes("•")));
assert.equal(demo.biz.stats.now.asked, demo.biz.leads.length, "the funnel agrees with the list");

const waiting = demo.biz.leads.find((l) => l.status === "new")!;
const bookedBefore = demo.biz.stats.now.booked;
demo = demoBusinessAction(demo, { leadId: waiting.id, status: "booked" });
assert.equal(demo.biz.stats.now.booked, bookedBefore + 1);

demo = demoArrival(demo, "request");
assert.equal(demo.biz.leads[0].status, "new");
demo = demoArrival(demo, "emergency");
const alertId = demo.portal.alerts[0].alert_id;
assert.equal(demoPortalAction(demo, { action: "accept_alert", alertId }).portal.alerts[0].target_status, "accepted");
assert.equal(demoExpire(demo, Date.now() + 20 * 60_000).portal.alerts[0].target_status, "expired");

demo = demoBusinessAction(demo, { action: "choose_plan", plan: "free" });
assert.equal(activePlan(demo.biz.partner), null);
demo = demoBusinessAction(demo, { action: "choose_plan", plan: "standard" });
assert.equal(demo.biz.demand, null, "the city report is only in Partner Plus");
assert.equal(demo.biz.payments[0].amountInr, PARTNER_PLANS[0].monthlyFeeInr);
demo = demoBusinessAction(demo, { action: "choose_plan", plan: "plus" });
assert.ok(demo.biz.demand);
demo = demoPortalAction(demo, { action: "upsert_price_override", procedureId: "p1", roomType: "general", priceLow: 15000, priceHigh: 17000 });
assert.equal(demo.portal.priceOverrides.filter((o) => o.procedure_id === "p1").length, 1, "a new price replaces the old one");
assert.equal(demo.portal.analytics.priceComparison[0].yourPrice, 16000);

// Partner boost: small, capped, and gone when patients are unhappy.
const partner = { plan: "standard", status: "active" };
assert.equal(isTrustedPartner(partner, null), true);
assert.equal(isTrustedPartner(partner, { avg: 1, count: 4 }), true, "a few angry ratings are not enough");
assert.equal(isTrustedPartner(partner, { avg: 3.4, count: 5 }), false);
assert.equal(isTrustedPartner(partner, { avg: 3.5, count: 50 }), true);
assert.equal(isTrustedPartner({ plan: "plus", status: "paused" }, { avg: 5, count: 50 }), false, "no plan, no tag");
const listed = (kms: Record<string, number>, trusted: string[]) =>
  placePartner(Object.entries(kms).map(([id, distanceKm]) => ({ id, distanceKm })), new Set(trusted)).map((h) => h.id).join("");
const city = { a: 1, b: 2, c: 3, d: 4, e: 9, f: 30 };
assert.equal(listed(city, ["e"]), "abecdf", "a nearby partner reaches 3rd place");
assert.equal(listed(city, ["d", "e"]), "abdcef", "only one partner moves");
assert.equal(listed(city, ["f"]), "abcdef", "a far partner does not");
assert.equal(listed(city, ["a"]), "abcdef", "never pushed down");
assert.equal(listed(city, []), "abcdef");
assert.equal(listed({}, ["a"]), "");

// Discounts and consent
assert.equal(readOffer("0", "bill"), null);
assert.equal(readOffer(null, null), null);
assert.deepEqual(readOffer("15", "bill"), { pct: 15, on: "bill" });
assert.doesNotMatch(consentText("X"), /Premium/);
assert.match(consentText("X", true), /Premium membership/);
assert.equal(PREMIUM_PRICE_INR, 139);

let offerDemo = demoBusinessAction(newDemoHospital(), { action: "set_discount", pct: 20, on: "bill" });
assert.deepEqual(offerDemo.biz.offer, { pct: 20, on: "bill" });
assert.equal(offerDemo.biz.leads.filter((l) => l.discount_pct === 10).length, 1, "a promised discount does not change");
offerDemo = demoArrival(demoArrival(offerDemo, "request"), "request");
assert.equal(offerDemo.biz.leads.filter((l) => l.discount_pct === 20).length, 1);
const sampleStars = offerDemo.biz.ratings.recent.map((r) => r.stars);
assert.equal(offerDemo.biz.ratings.avg, sampleStars.reduce((a, b) => a + b, 0) / offerDemo.biz.ratings.count);

// Admins have Premium without buying it, and without a database row
void loadPremium({ id: "admin", role: "admin" }).then((p) => assert.deepEqual(p, { active: true, expiresAt: null }));

console.log("[PASS] Business rules: phone, consult tiers, consent, plans.");
