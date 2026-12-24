/** Follow-up rules: price, 21 days, who may ask, and the two reports side by side. Run: npx tsx lib/__tests__/followup.test.ts */
import assert from "node:assert/strict";
import { allVisits, isToday, sortVisits, suggestedFee } from "../../components/hospital/visits";
import { addDays, cleanValues, compareReports, daysBetween, followupConsent, followupFee, followupState, indiaToday, isClock, isDay, lastFollowupDay, type FirstVisit, type ReportValue } from "../followup";
import { SAMPLE_REPORTS } from "../followupSample";
import { canComeBack, demoArrival, demoBusinessAction, newDemoHospital } from "../hospitalDemo";

// Price: 39% at most, and a hospital can only go lower.
assert.equal(followupFee(500, 39), 195);
assert.equal(followupFee(500, 80), 195, "never above 39%");
assert.equal(followupFee(500, 0), 0);
assert.equal(followupFee(333, 39), 130);

// Dates are Indian dates: 24 Dec 20:00 UTC is already 25 Dec in India.
assert.equal(indiaToday(Date.parse("2026-12-24T20:00:00Z")), "2026-12-25");
assert.equal(lastFollowupDay("2026-12-24"), "2027-01-14");
assert.equal(addDays("2028-02-28", 1), "2028-02-29");
assert.equal(daysBetween("2026-12-24", "2027-01-14"), 21);
assert.ok(isDay("2026-12-24") && !isDay("2026-02-30") && !isDay("24-12-2026") && !isDay(""));
assert.ok(isClock("09:05") && !isClock("24:00") && !isClock("9:5"));

const visit: FirstVisit = { kind: "appointment", status: "completed", followup_of: null, visited_on: "2026-12-01", fee_inr: 500, followup_pct: 39, has_followup: false };
assert.equal(followupState(visit, true, "2026-12-10"), "ready");
assert.equal(followupState(visit, false, "2026-12-10"), "premium");
assert.equal(followupState(visit, true, "2026-12-22"), "ready", "day 21 still counts");
assert.equal(followupState(visit, true, "2026-12-23"), "late");
assert.equal(followupState({ ...visit, has_followup: true }, true, "2026-12-10"), "used");
assert.equal(followupState({ ...visit, followup_of: "x" }, true, "2026-12-10"), "none", "no follow-up of a follow-up");
assert.equal(followupState({ ...visit, followup_pct: null }, true, "2026-12-10"), "none", "the hospital has it off");
assert.equal(followupState({ ...visit, status: "booked" }, true, "2026-12-10"), "none");
assert.equal(followupState({ ...visit, kind: "online_consult" }, true, "2026-12-10"), "none");

assert.match(followupConsent("AIIMS Bhopal", true), /both reports/);
assert.doesNotMatch(followupConsent("AIIMS Bhopal", false), /report/, "only names what is really shared");

// Reports
const v = (value: number, low: number | null, high: number | null, unit = "mg/dL", name = "Test"): ReportValue => ({ name, value, unit, low, high });
const change = (a: ReportValue, b: ReportValue) => compareReports([a], [b])[0].change;
assert.equal(change(v(168, 70, 99), v(131, 70, 99)), "closer");
assert.equal(change(v(168, 70, 99), v(95, 70, 99)), "now-normal");
assert.equal(change(v(95, 70, 99), v(131, 70, 99)), "now-outside");
assert.equal(change(v(131, 70, 99), v(168, 70, 99)), "further");
assert.equal(change(v(168, 70, 99), v(168, 70, 99)), "same");
assert.equal(change(v(80, 70, 99), v(90, 70, 99)), "normal");
assert.equal(change(v(168, null, null), v(131, null, null)), "changed", "no range, no verdict");
assert.equal(change(v(9.3, 4, 6, "mmol/L"), v(131, 70, 99)), "changed", "different units are never judged");
assert.equal(change(v(9, 12, 16), v(18, 12, 16)), "closer", "2 above is nearer than 3 below");
const rows = compareReports(SAMPLE_REPORTS.before, SAMPLE_REPORTS.after);
assert.equal(rows[0].name, "Serum Creatinine", "what got worse comes first");
assert.equal(rows.at(-1)!.change, "normal");
assert.deepEqual(compareReports([v(1, 0, 2, "", "A")], [v(1, 0, 2, "", "B")]).map((r) => r.change), ["only-new", "only-first"]);

const dirty = cleanValues([{ name: "<b>Sugar</b>", value: "120", unit: "mg/dL" }, { name: "sugar", value: 5 }, { name: "", value: 1 }, { name: "X", value: "abc" }, null, { name: "Y", value: -1 }]);
assert.ok(dirty.every((d) => !/[<>]/.test(d.name)));
assert.equal(dirty.length, 2);
assert.equal(cleanValues("nope").length, 0);
assert.ok(cleanValues(Array.from({ length: 200 }, (_, i) => ({ name: `t${i}`, value: i }))).length <= 40);

// The demo hospital follows the same rules.
let d = newDemoHospital();
const back = d.biz.leads.find((l) => l.followup_of && l.followup_report!.after.length > 0)!;
assert.equal(back.fee_inr, followupFee(back.first_visit!.fee_inr!, 39));
const before = d.biz.leads.length;
d = demoArrival(d, "followup");
assert.equal(d.biz.leads.length, before + 1);
while (canComeBack(d)) d = demoArrival(d, "followup");
assert.equal(demoArrival(d, "followup"), d, "one follow-up per visit");

let waiting = d.biz.leads.find((l) => l.status === "new" && l.kind === "appointment" && !l.followup_of)!;
d = demoBusinessAction(d, { leadId: waiting.id, status: "booked", visitDate: indiaToday(), visitTime: "15:00" });
waiting = d.biz.leads.find((l) => l.id === waiting.id)!;
assert.ok(isToday(waiting));
d = demoBusinessAction(d, { leadId: waiting.id, status: "completed", feeInr: 400 });
waiting = d.biz.leads.find((l) => l.id === waiting.id)!;
assert.deepEqual([waiting.visited_on, waiting.fee_inr, waiting.followup_pct], [indiaToday(), 400, 39]);
d = demoBusinessAction(d, { action: "set_followup", on: false, pct: null });
assert.equal(d.biz.followupPct, null);
assert.equal(d.biz.leads.find((l) => l.id === waiting.id)!.followup_pct, 39, "a promise stays when the hospital turns it off");

// One register: requests from the plan page sit in the same list.
const plan = { id: "7", patient_name: "P", phone: "9", specialty: "Orthopedics", preferred_time: "2026-12-26 10:00", status: "confirmed", notes: null, created_at: new Date().toISOString() };
const all = allVisits({ ...d.portal, appointments: [plan] }, d.biz);
assert.equal(all.length, d.biz.leads.length + 1);
assert.deepEqual([all.at(-1)!.status, all.at(-1)!.preferred_date], ["booked", "2026-12-26"]);
const booked = sortVisits(all.filter((x) => x.status === "booked"), "booked").map((x) => `${x.visit_date ?? x.preferred_date} ${x.visit_time ?? "99"}`);
assert.deepEqual(booked, [...booked].sort());
const member = newDemoHospital().biz.leads.find((l) => l.discount_pct === 10)!;
assert.equal(suggestedFee(member, d.portal, d.biz), 360, "₹400 less the 10% promised");

console.log("followup tests passed");
