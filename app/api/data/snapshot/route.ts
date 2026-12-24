import { NextRequest, NextResponse } from "next/server";
import { lastGoodJson, readBundled, SNAPSHOT_FILE } from "@/lib/savedCopy";
import { buildSnapshot } from "@/lib/snapshotServer";

/** Public hospital list (/api/data/snapshot). Falls back to the last good copy, then the bundled copy. */
export async function GET(req: NextRequest) {
  if (!process.env.DATABASE_URL || req.nextUrl.searchParams.get("ids")) return buildSnapshot(req);
  const body = await lastGoodJson(
    "snapshot",
    async () => {
      const text = await (await buildSnapshot(req)).text();
      return text.startsWith('{"mode":"live"') ? text : null;
    },
    () => readBundled(SNAPSHOT_FILE)
  );
  if (!body) return buildSnapshot(req);
  return new NextResponse(body, {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=3600" },
  });
}
