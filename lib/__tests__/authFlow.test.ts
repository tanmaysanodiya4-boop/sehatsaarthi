/**
 * End-to-end check of accounts against a running server (default http://localhost:3125)
 * whose mails go to a local file. Creates throwaway accounts and deletes them again.
 *
 * Run: MAIL_LOG=<file> npx tsx lib/__tests__/authFlow.test.ts
 */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import dotenv from "dotenv";
import { Client } from "pg";
import { normalizeIndianPhone } from "../authSecurity";

dotenv.config({ path: ".env.local", quiet: true });
const BASE = process.env.AUTH_TEST_URL ?? "http://localhost:3125";
const MAIL_LOG = process.env.MAIL_LOG ?? "";
const run = randomBytes(4).toString("hex");
const domain = `${run}.sehat.test`;
const newPassword = () => `Aa1${randomBytes(9).toString("hex")}`;

assert.equal(normalizeIndianPhone("+91 98765 43210"), "9876543210");
assert.equal(normalizeIndianPhone("098765-43210"), "9876543210");
assert.equal(normalizeIndianPhone("9198765432"), "9198765432");
assert.equal(normalizeIndianPhone("12345"), null);

let ip = 0;
async function call(path: string, body?: unknown, cookie = "", method = body ? "POST" : "GET") {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", cookie, "x-forwarded-for": `test-${run}-${ip++}` },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const jar = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const json = (await res.json().catch(() => ({}))) as Record<string, any>;
  return { status: res.status, json, cookie: jar };
}

const mailsTo = (email: string): string[] =>
  readFileSync(MAIL_LOG, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as { to: string; raw: string })
    .filter((m) => m.to.includes(email))
    .map((m) => m.raw);
async function waitMail(email: string, count: number) {
  for (let i = 0; i < 60; i++) {
    const m = mailsTo(email);
    if (m.length >= count) return m[count - 1];
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`mail ${count} did not arrive`);
}
const codeIn = (raw: string) => /Subject: (\d{6,10})/.exec(raw)?.[1] ?? "";
const pass = (msg: string) => console.log(`[PASS] ${msg}`);

async function main() {
  assert.ok(existsSync(MAIL_LOG), "Set MAIL_LOG to the local mail file");
  const db = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
  await db.connect();
  const row = async (email: string) =>
    (
      await db.query(
        `SELECT u.id::text, u.email_confirmed_at IS NOT NULL AS confirmed, p.role::text, p.full_name, p.phone, p.facility_id
           FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id WHERE u.email = $1`,
        [email]
      )
    ).rows[0];

  try {
    const email = `patient@${domain}`;
    const pw = newPassword();
    const form = { email, password: pw, fullName: "Test Patient", phone: "+91 98765 43210", privacyConsent: true };

    // Bad input
    for (const [change, code] of [
      [{ email: "x" }, "bad_email"],
      [{ fullName: "" }, "bad_name"],
      [{ phone: "123" }, "bad_phone"],
      [{ password: "short" }, "weak_password"],
      [{ privacyConsent: false }, "consent_required"],
    ] as const) {
      assert.equal((await call("/api/auth/signup", { ...form, ...change })).json.code, code);
    }
    assert.equal(await row(email), undefined);
    pass("wrong details are refused and nothing is stored");

    // Signup: saved, mailed, but not usable before the code
    const s = await call("/api/auth/signup", form);
    assert.deepEqual([s.status, s.json.needsCode, s.json.signedIn, s.cookie], [200, true, false, ""]);
    let r = await row(email);
    assert.deepEqual(
      [r.confirmed, r.role, r.full_name, r.phone, r.facility_id],
      [false, "patient", "Test Patient", "9876543210", null]
    );
    const code1 = codeIn(await waitMail(email, 1));
    assert.ok(code1, "mail has a code");
    pass("signup stores name, phone and role, and mails a code");

    assert.equal((await call("/api/auth/login", { email, password: pw })).json.code, "email_not_confirmed");
    assert.equal((await call("/api/auth/login", { email, password: "Wrong1234" })).json.code, "invalid_credentials");
    const wrong = code1 === "000000" ? "111111" : "000000";
    assert.equal((await call("/api/auth/verify", { email, code: wrong, password: pw })).json.code, "bad_code");
    pass("no sign-in before confirmation; a wrong code is refused");

    // Resend replaces the old code
    assert.equal((await call("/api/auth/signup", { email, password: pw, resend: true })).status, 200);
    const code2 = codeIn(await waitMail(email, 2));
    r = await row(email);
    assert.equal(r.full_name, "Test Patient", "resend keeps the profile");
    if (code1 !== code2) {
      assert.equal((await call("/api/auth/verify", { email, code: code1, password: pw })).json.code, "bad_code");
    }
    const v = await call("/api/auth/verify", { email, code: code2, password: pw });
    assert.equal(v.status, 200, JSON.stringify(v.json));
    assert.ok(v.cookie.includes("sehat_sb_access"));
    assert.equal((await call("/api/auth/me", undefined, v.cookie)).json.user.email, email);
    assert.equal((await row(email)).confirmed, true);
    assert.equal((await call("/api/auth/verify", { email, code: code2, password: pw })).json.code, "bad_code");
    pass("the new code confirms the email, signs in, and works only once");

    // Existing email: same answer, told by mail, nothing changed
    const again = await call("/api/auth/signup", { ...form, password: newPassword(), fullName: "Someone Else" });
    assert.deepEqual([again.status, again.json], [s.status, s.json]);
    assert.equal(codeIn(await waitMail(email, 3)), "");
    assert.equal((await row(email)).full_name, "Test Patient");
    assert.equal((await call("/api/auth/login", { email, password: pw })).status, 200);
    pass("a second signup with the same email reveals nothing and changes nothing");

    // Somebody signs up with an email that is not theirs; the owner then confirms it
    const owned = `owner@${domain}`;
    const strangerPw = newPassword();
    const ownerPw = newPassword();
    await call("/api/auth/signup", { ...form, email: owned, password: strangerPw });
    await waitMail(owned, 1);
    await call("/api/auth/signup", { ...form, email: owned, password: ownerPw });
    const ownerCode = codeIn(await waitMail(owned, 2));
    assert.equal((await call("/api/auth/verify", { email: owned, code: ownerCode, password: ownerPw })).status, 200);
    assert.equal((await call("/api/auth/login", { email: owned, password: strangerPw })).status, 401);
    assert.equal((await call("/api/auth/login", { email: owned, password: ownerPw })).status, 200);
    pass("a stranger's earlier password stops working once the owner confirms");

    // Forgot password
    const nobody = await call("/api/auth/password", { email: `nobody@${domain}` });
    const reset = await call("/api/auth/password", { email });
    assert.deepEqual([nobody.status, nobody.json], [reset.status, reset.json]);
    const resetCode = codeIn(await waitMail(email, 4));
    const pw2 = newPassword();
    const done = await call("/api/auth/verify", { email, code: resetCode, password: pw2, purpose: "reset" });
    assert.equal(done.status, 200, JSON.stringify(done.json));
    assert.equal((await call("/api/auth/login", { email, password: pw })).status, 401);
    assert.equal((await call("/api/auth/login", { email, password: pw2 })).status, 200);
    assert.equal((await call("/api/auth/me", undefined, v.cookie)).json.authenticated, false);
    assert.equal(mailsTo(`nobody@${domain}`).length, 0);
    pass("password reset works, ends old sessions, and hides unknown emails");

    // Portal is closed to a patient, and signed-out visitors go to sign in
    const portal = await call("/api/portal", undefined, done.cookie);
    assert.ok([401, 403].includes(portal.status), `portal gave ${portal.status}`);
    assert.equal((await call("/account")).status, 307);
    pass("patients cannot open the hospital portal; signed-out visitors are sent to sign in");

    // Hospital claim (stays pending: approving would mark a real hospital as verified)
    const list = await call("/api/hospital/claim?q=Bhopal", undefined, done.cookie);
    const facilityId = list.json.facilities[0].id;
    const claim = { facilityId, registrationNo: "TEST-1", contactPhone: "9876543210" };
    assert.equal((await call("/api/hospital/claim", claim)).status, 401);
    assert.equal((await call("/api/hospital/claim", { ...claim, facilityId: "nope" }, done.cookie)).status, 400);
    assert.equal((await call("/api/hospital/claim", claim, done.cookie)).status, 200);
    assert.equal((await call("/api/hospital/claim", claim, done.cookie)).status, 409);
    const mine = await call("/api/hospital/claim", undefined, done.cookie);
    assert.deepEqual([mine.json.myClaims.length, mine.json.myClaims[0].status], [1, "pending"]);
    await waitMail(email, 5);
    pass("a hospital request is stored once, shown as pending, and confirmed by mail");

    // Delete account
    const id = (await row(email)).id;
    assert.equal((await call("/api/account", undefined, done.cookie, "DELETE")).status, 200);
    assert.equal(await row(email), undefined);
    const left = await db.query(
      "SELECT (SELECT count(*) FROM public.profiles WHERE id=$1)::int + (SELECT count(*) FROM public.hospital_claims WHERE user_id=$1)::int AS n",
      [id]
    );
    assert.equal(left.rows[0].n, 0);
    pass("deleting the account removes the login, the profile and the requests");
  } finally {
    const gone = await db.query("DELETE FROM auth.users WHERE email LIKE $1", [`%@${domain}`]);
    console.log(`cleaned up ${gone.rowCount} test account(s)`);
    await db.end();
  }
}

main().catch((err) => {
  console.error("[FAIL]", err);
  process.exit(1);
});
