/**
 * Writes data/hospital_names.json, the compact list Saarthi uses to recognise hospital names.
 * Loading it from the database took about 10 seconds; the file loads at once and works offline.
 * Run again after importing or renaming hospitals:  npm run db:export-names
 */
import fs from "node:fs";
import * as dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import { queryDb } from "../lib/db";
import { treatsPeopleSql } from "../lib/facilityFilter";
import { inMpSql } from "../lib/mpFilter";

(async () => {
  const res = await queryDb<{ id: string; name: string; city: string; care: number; phone: boolean; sp: string[] | null }>(
    `SELECT f.id, f.name_display AS name, COALESCE(c.name, d.name) AS city, f.care_level AS care,
            f.phone IS NOT NULL AS phone, s.sp
       FROM facilities f
       JOIN districts d ON d.id = f.district_id
       LEFT JOIN cities c ON c.id = f.city_id
       LEFT JOIN (SELECT facility_id, array_agg(specialty ORDER BY specialty) AS sp FROM departments GROUP BY 1) s ON s.facility_id = f.id
      WHERE ${treatsPeopleSql("f.name_display")} AND ${inMpSql("f")}
      ORDER BY f.id;`
  );
  if (!res.ok || res.rows.length === 0) throw new Error(res.ok ? "No hospitals found" : res.error);
  const cities = [...new Set(res.rows.map((r) => r.city))].sort();
  const specialties = [...new Set(res.rows.flatMap((r) => r.sp ?? []))].sort();
  const rows = res.rows.map((r) => [
    r.id, r.name, cities.indexOf(r.city), r.care, r.phone ? 1 : 0,
    (r.sp ?? []).reduce((bits, s) => bits | (1 << specialties.indexOf(s)), 0),
  ]);
  fs.writeFileSync("data/hospital_names.json", JSON.stringify({ cities, specialties, rows }).replace(/\],\[/g, "],\n["));
  console.log(`${rows.length} hospitals, ${specialties.length} specialties`);
  process.exit(0);
})();
