import { NextRequest, NextResponse } from "next/server";
import { getHospitalById, getTreatmentById } from "@/lib/data";
import { savedHospital } from "@/lib/savedCopy";
import { getServerFlags, queryDb } from "@/lib/db";
import { haversineDistanceKm } from "@/lib/geo";
import { computeProcedurePrice } from "@/lib/procedurePrice";

/**
 * D3 Decision Support Comparison API: wraps PostGIS RPC `compare_facilities`,
 * enriches specialty doctors & room-specific modeled prices + HBP reference,
 * and falls back cleanly to local /data/*.json when offline.
 */
export async function POST(request: NextRequest) {
  const flags = getServerFlags();
  try {
    const body = await request.json();
    const ids: string[] = Array.isArray(body.ids)
      ? body.ids.filter((x: unknown): x is string => typeof x === "string").slice(0, 8)
      : [];
    const procedureId =
      typeof body.procedureId === "string" ? body.procedureId : "trt-04";
    const roomType =
      body.roomType === "semi-private" || body.roomType === "private"
        ? body.roomType
        : "general";
    const originLat =
      typeof body.originLat === "number" ? body.originLat : 23.2599;
    const originLng =
      typeof body.originLng === "number" ? body.originLng : 77.4126;

    if (ids.length === 0) {
      return NextResponse.json({ mode: "offline", rows: [] });
    }

    const rpcRes = await queryDb<{
      facility_id: string;
      name_display: string;
      facility_type: string;
      care_level: number;
      city_name: string | null;
      tier_label: "X" | "Y" | "Z" | null;
      district_name: string;
      distance_km: number | null;
      approx_road_km: number | null;
      pmjay_empanelled: boolean | null;
      nabh_status: string | null;
      quality_index: string | null;
      quality_components: unknown;
      quality_confidence: string | null;
      demo_rating: string | null;
      demo_rating_count: number | null;
      price_low: string | null;
      price_mid: string | null;
      price_high: string | null;
      hbp_reference: string | null;
      price_basis: unknown;
      available_services: string[];
      unknown_services: string[];
      doctor_count: string;
      provenance: string;
      confidence: number;
    }>(
      "SELECT * FROM compare_facilities($1::text[], $2::text, $3::float8, $4::float8);",
      [ids, procedureId, originLat, originLng]
    );

    if (!rpcRes.ok || rpcRes.rows.length === 0) {
      // Fallback for offline mode or legacy JSON IDs
      const fallbackRows = ids
        .map((id) => getHospitalById(id) ?? savedHospital(id))
        .filter((h): h is NonNullable<typeof h> => Boolean(h))
        .map((h) => {
          const dist = Math.round(haversineDistanceKm(originLat, originLng, h.lat, h.lng) * 100) / 100;
          const road = Math.round(dist * 1.3 * 100) / 100;
          return {
            facility_id: h.id,
            name_display: h.name,
            facility_type: h.type,
            care_level: 3,
            city_name: h.cityName ?? h.city,
            tier_label: h.tier === "Tier 2" ? "Y" : "Z",
            district_name: h.city,
            distance_km: dist,
            approx_road_km: road,
            pmjay_empanelled: h.pmjayEmpanelled ?? null,
            nabh_status: null,
            quality_index: Math.round(h.rating * 16),
            quality_components: [],
            quality_confidence: 0.45,
            demo_rating: flags.showDemoRatings ? h.rating : null,
            demo_rating_count: null,
            price_low: null,
            price_mid: null,
            price_high: null,
            hbp_reference: null,
            hbp_provenance: "modeled",
            available_services: h.facilities,
            unknown_services: [],
            doctor_count: 0,
            specialty_doctor_count: 0,
            specialty_fee_min: null,
            specialty_fee_max: null,
            provenance: "demo",
            confidence: 0.45,
            specialties: h.specialties,
          };
        });
      return NextResponse.json({ mode: "offline", rows: fallbackRows });
    }

    // Fetch specialty context, room-specific modeled prices, and specialty doctors
    const trtRes = await queryDb<{
      id: string;
      specialty: string;
      base_price: string;
      typical_stay_days: number;
      hbp_procedure_codes: string[];
      breakdown: { consultation?: number; diagnostics?: number };
    }>(
      "SELECT id, specialty, base_price::text, typical_stay_days, hbp_procedure_codes, breakdown FROM treatments WHERE id = $1;",
      [procedureId]
    );
    const trt = trtRes.ok ? trtRes.rows[0] : undefined;
    const specName = trt?.specialty ?? getTreatmentById(procedureId)?.specialty ?? "General Medicine";

    const [roomPricesRes, docAggRes, specListRes, hbpRateRes] = await Promise.all([
      queryDb<{
        facility_id: string;
        price_low: string;
        price_mid: string;
        price_high: string;
        hbp_reference: string;
        basis: unknown;
      }>(
        `SELECT facility_id, price_low::text, price_mid::text, price_high::text, hbp_reference::text, basis
         FROM facility_procedure_prices
         WHERE facility_id = ANY($1::text[]) AND procedure_id = $2 AND room_type = $3;`,
        [ids, procedureId, roomType]
      ),
      queryDb<{
        facility_id: string;
        spec_doc_count: string;
        fee_min: number | null;
        fee_max: number | null;
      }>(
        `SELECT
           da.facility_id,
           COUNT(*)::text AS spec_doc_count,
           MIN(d.consultation_fee) AS fee_min,
           MAX(d.consultation_fee) AS fee_max
         FROM doctor_affiliations da
         JOIN doctors d ON d.id = da.doctor_id
         WHERE da.facility_id = ANY($1::text[]) AND LOWER(d.specialty) = LOWER($2)
         GROUP BY da.facility_id;`,
        [ids, specName]
      ),
      queryDb<{ facility_id: string; specialties: string[] }>(
        `SELECT facility_id, ARRAY_AGG(specialty ORDER BY specialty) AS specialties
         FROM departments WHERE facility_id = ANY($1::text[]) GROUP BY facility_id;`,
        [ids]
      ),
      trt?.hbp_procedure_codes?.[0]
        ? queryDb<{
            nrp: string;
            tier1_x: string | null;
            tier2_y: string | null;
            tier3_z: string | null;
            provenance: "official" | "modeled";
          }>(
            "SELECT nrp::text, tier1_x::text, tier2_y::text, tier3_z::text, provenance::text FROM hbp_rates WHERE procedure_code = $1 LIMIT 1;",
            [trt.hbp_procedure_codes[0]]
          )
        : Promise.resolve({ ok: false as const, error: "no hbp code" }),
    ]);

    const roomPriceMap = new Map(
      (roomPricesRes.ok ? roomPricesRes.rows : []).map((r) => [r.facility_id, r])
    );
    const docAggMap = new Map(
      (docAggRes.ok ? docAggRes.rows : []).map((r) => [r.facility_id, r])
    );
    const specMap = new Map(
      (specListRes.ok ? specListRes.rows : []).map((r) => [r.facility_id, r.specialties])
    );
    const hbpRow = hbpRateRes.ok ? hbpRateRes.rows[0] : undefined;

    const enrichedRows = rpcRes.rows.map((r) => {
      const rp = roomPriceMap.get(r.facility_id);
      const da = docAggMap.get(r.facility_id);
      const tierRate = hbpRow
        ? r.tier_label === "X"
          ? Number(hbpRow.tier1_x ?? hbpRow.nrp)
          : r.tier_label === "Y"
          ? Number(hbpRow.tier2_y ?? hbpRow.nrp)
          : Number(hbpRow.tier3_z ?? hbpRow.nrp)
        : Number(trt?.base_price ?? 15000);
      const hbpProv = hbpRow?.provenance ?? "modeled";

      let pLow = rp ? Number(rp.price_low) : r.price_low ? Number(r.price_low) : null;
      let pMid = rp ? Number(rp.price_mid) : r.price_mid ? Number(r.price_mid) : null;
      let pHigh = rp ? Number(rp.price_high) : r.price_high ? Number(r.price_high) : null;
      let hbpRef = rp ? Number(rp.hbp_reference) : tierRate;

      // Compute deterministically if exact (facility, procedure, roomType) wasn't pre-materialized
      if (pMid === null) {
        const comp = computeProcedurePrice({
          hbpTierRate: tierRate,
          hbpProvenance: hbpProv,
          facilityType: r.facility_type,
          roomType,
          stayDays: trt?.typical_stay_days ?? 2,
          consultationPct: trt?.breakdown?.consultation,
          diagnosticsPct: trt?.breakdown?.diagnostics,
        });
        pLow = comp.priceLow;
        pMid = comp.priceMid;
        pHigh = comp.priceHigh;
        hbpRef = comp.hbpReference;
      }

      return {
        ...r,
        quality_index: r.quality_index ? Number(r.quality_index) : null,
        quality_confidence: r.quality_confidence ? Number(r.quality_confidence) : null,
        demo_rating:
          flags.showDemoRatings && r.demo_rating ? Number(r.demo_rating) : null,
        demo_rating_count: flags.showDemoRatings ? r.demo_rating_count : null,
        price_low: pLow,
        price_mid: pMid,
        price_high: pHigh,
        hbp_reference: hbpRef,
        hbp_provenance: hbpProv,
        doctor_count: Number(r.doctor_count ?? 0),
        specialty_doctor_count: da ? Number(da.spec_doc_count) : 0,
        specialty_fee_min: da?.fee_min ?? null,
        specialty_fee_max: da?.fee_max ?? null,
        specialties: specMap.get(r.facility_id) ?? ["General Medicine"],
      };
    });

    return NextResponse.json({ mode: "live", rows: enrichedRows });
  } catch {
    return NextResponse.json({ error: "Invalid compare request." }, { status: 400 });
  }
}
