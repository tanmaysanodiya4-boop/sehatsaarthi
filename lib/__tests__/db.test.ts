import assert from "node:assert/strict";
import { crowdSafeUrl, queryDb } from "@/lib/db";

// Supabase's shared pooler: move from the 15-client port to the one made for crowds, and touch nothing else.
const at = (host: string, tail = "/postgres") => `postgresql://postgres.ref:p%40ss@${host}${tail}`;
assert.equal(crowdSafeUrl(at("aws-1.pooler.supabase.com:5432")), at("aws-1.pooler.supabase.com:6543"));
assert.equal(crowdSafeUrl(at("aws-1.pooler.supabase.com:5432", "/postgres?a=5432")), at("aws-1.pooler.supabase.com:6543", "/postgres?a=5432"));
for (const same of [at("aws-1.pooler.supabase.com:6543"), at("db.ref.supabase.co:5432"), at("localhost:5432"), at("127.0.0.1:54322")]) assert.equal(crowdSafeUrl(same), same);

async function main() {
  // A database that cannot be reached is an ordinary answer, never a crash, and never shows the password.
  process.env.DATABASE_URL = "postgresql://user:secret@127.0.0.1:9/none";
  const res = await queryDb("select 1");
  assert.equal(res.ok, false);
  assert.ok(!JSON.stringify(res).includes("secret"));
  await global.__sehatPgPool?.end();
  console.log("db.test.ts: all checks passed");
}
void main();
