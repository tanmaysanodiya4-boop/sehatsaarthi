/**
 * Decides which map hospitals are outside Madhya Pradesh and writes data/mp_border.json.
 * PIN code first; without a PIN, the 7 nearest hospitals that have one decide. Reads only.
 *
 * Run after importing hospitals: npm run db:mp-list, then db:export-names, db:export-snapshot, db:export-live
 */
import fs from "node:fs";
import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local", quiet: true });
import { queryDb } from "../lib/db";

type Row = { id: string; address: string | null; lat: number; lng: number };

(async () => {
  const res = await queryDb<Row>("SELECT id, address, lat, lng FROM public.facilities ORDER BY id;");
  if (!res.ok || !res.rows.length) throw new Error("Database did not answer.");
  const rows = res.rows.map((r) => {
    const hasPin = /\b[1-9]\d{5}\b/.test(r.address ?? "");
    return { ...r, hasPin, pinMp: /\b4[5-8]\d{4}\b/.test(r.address ?? "") };
  });
  const cells = new Map<string, typeof rows>();
  for (const r of rows) {
    if (!r.hasPin) continue;
    const key = `${Math.floor(r.lat * 4)},${Math.floor(r.lng * 4)}`;
    cells.set(key, [...(cells.get(key) ?? []), r]);
  }
  const shareInMp = (x: (typeof rows)[number]) => {
    const [a, b] = [Math.floor(x.lat * 4), Math.floor(x.lng * 4)];
    let found: Array<[number, boolean]> = [];
    for (let ring = 1; ring <= 8 && found.length < 14; ring++) {
      found = [];
      for (let i = -ring; i <= ring; i++)
        for (let j = -ring; j <= ring; j++)
          for (const y of cells.get(`${a + i},${b + j}`) ?? []) if (y !== x) found.push([(y.lat - x.lat) ** 2 + ((y.lng - x.lng) * 0.92) ** 2, y.pinMp]);
    }
    const near = found.sort((p, q) => p[0] - q[0]).slice(0, 7);
    return near.filter((n) => n[1]).length / Math.max(1, near.length);
  };
  const outsideWithoutPin: string[] = [];
  const insideDespitePin: string[] = [];
  let inside = 0;
  for (const r of rows) {
    if (r.pinMp) inside++;
    else if (r.hasPin) {
      // A wrong PIN deep inside the state: every neighbour is in MP.
      if (shareInMp(r) === 1) {
        insideDespitePin.push(r.id);
        inside++;
      }
    } else if (shareInMp(r) >= 0.5) inside++;
    else outsideWithoutPin.push(r.id);
  }
  fs.writeFileSync("data/mp_border.json", JSON.stringify({ insideMp: inside, total: rows.length, insideDespitePin, outsideWithoutPin }));
  console.log(`${inside} of ${rows.length} hospitals are in Madhya Pradesh.`);
  process.exit(0);
})();
