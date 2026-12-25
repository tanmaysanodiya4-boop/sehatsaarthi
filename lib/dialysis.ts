import { TRAVEL_INR_PER_KM, type RealCostResult } from "@/lib/realCost";

export const DIALYSIS_ID = "trt-10";
/** Closer than this, travel is not the big part of the bill. */
export const FAR_KM = 15;

/** Public pages behind the notes on the card, opened and read on 25 December 2026. */
export const DIALYSIS_SOURCES = [
  { href: "https://www.nhsrcindia.org/pmndp-map-table", en: "Government dialysis centres by state (NHSRC)", hi: "राज्यवार सरकारी डायलिसिस केंद्र (NHSRC)" },
  { href: "https://pib.gov.in/PressReleasePage.aspx?PRID=1797696", en: "Free dialysis for BPL patients (PIB)", hi: "बीपीएल मरीज़ों के लिए मुफ़्त डायलिसिस (PIB)" },
  { href: "https://www.freepressjournal.in/bhopal/mp-to-outsource-haemodialysis-services-at-government-medical-college-hospitals-under-ppp-model", en: "₹200 at medical colleges (news, 28 Sep 2026)", hi: "मेडिकल कॉलेज में ₹200 (समाचार, 28 सितंबर 2026)" },
  { href: "https://www.freepressjournal.in/bhopal/gandhi-medical-college-demands-10-new-dialysis-machines-for-hamidia-hospital-in-bhopal", en: "Why patients miss sessions (news, 2 Jun 2026)", hi: "मरीज़ डायलिसिस क्यों छोड़ते हैं (समाचार, 2 जून 2026)" },
];

export interface DialysisMonth {
  sessions: number;
  /** What the hospital part costs you per session, after schemes, insurance and generic medicines. */
  hospital: number;
  /** There and back once, for one session. */
  travel: number;
  food: number;
  monthHospital: number;
  monthTravel: number;
  monthFood: number;
  monthTotal: number;
}

/** Dialysis repeats every week, so the monthly sum matters more than one bill. Four weeks count as a month. */
export function dialysisMonth(r: Pick<RealCostResult, "distanceKm" | "indirectCosts" | "realOutOfPocket">, perWeek: 2 | 3): DialysisMonth {
  const sessions = perWeek * 4;
  const hospital = Math.max(0, r.realOutOfPocket.expected - r.indirectCosts.total);
  const travel = Math.round(r.distanceKm * TRAVEL_INR_PER_KM * 2);
  const food = r.indirectCosts.lodgingAndFood;
  return {
    sessions, hospital, travel, food,
    monthHospital: hospital * sessions,
    monthTravel: travel * sessions,
    monthFood: food * sessions,
    monthTotal: (hospital + travel + food) * sessions,
  };
}
