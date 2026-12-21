import type { City } from "./types";

export interface Coordinates {
  lat: number;
  lng: number;
}

/**
 * Representative city-centre coordinates for seeded cities.
 */
export const CITY_CENTERS: Record<City, Coordinates> = {
  Bhopal: { lat: 23.2599, lng: 77.4126 },
  Indore: { lat: 22.7196, lng: 75.8577 },
  Jabalpur: { lat: 23.1686, lng: 79.9339 },
};

const EARTH_RADIUS_KM = 6371;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Computes great-circle haversine distance in kilometers between two coordinates.
 */
export function haversineDistanceKm(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): number {
  const dLat = toRadians(toLat - fromLat);
  const dLng = toRadians(toLng - fromLng);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(fromLat)) *
      Math.cos(toRadians(toLat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c * 10) / 10;
}

export interface DistanceMetrics {
  straightKm: number;
  approxRoadKm: number;
  estimatedMinutes: number;
  travelLabelEn: string;
  travelLabelHi: string;
}

/**
 * Computes straight-line distance (haversine), approx road distance (x1.3),
 * and rough Tier 2/3 travel-time estimate cleanly labelled as approximate.
 */
export function computeDistanceMetrics(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number
): DistanceMetrics {
  const straightKm = haversineDistanceKm(fromLat, fromLng, toLat, toLng);
  const approxRoadKm = Math.round(straightKm * 1.3 * 10) / 10;
  // Assume ~24 km/h within city (<10 km) and ~40 km/h on inter-town highways
  const avgSpeedKmh = approxRoadKm <= 10 ? 24 : 40;
  const estimatedMinutes = Math.max(
    4,
    Math.round((approxRoadKm / avgSpeedKmh) * 60)
  );

  const timeStrEn =
    estimatedMinutes >= 60
      ? `~${Math.floor(estimatedMinutes / 60)}h ${estimatedMinutes % 60}m approx.`
      : `~${estimatedMinutes} min approx.`;
  const timeStrHi =
    estimatedMinutes >= 60
      ? `लगभग ${Math.floor(estimatedMinutes / 60)} घं ${estimatedMinutes % 60} मि`
      : `लगभग ${estimatedMinutes} मि`;

  return {
    straightKm,
    approxRoadKm,
    estimatedMinutes,
    travelLabelEn: `${approxRoadKm} km approx. road · ${timeStrEn}`,
    travelLabelHi: `${approxRoadKm} किमी लगभग सड़क · ${timeStrHi}`,
  };
}

/**
 * Returns the nearest seeded city to a given GPS coordinate.
 */
export function getNearestCity(coords: Coordinates): City {
  let closest: City = "Bhopal";
  let bestDist = Infinity;

  (Object.keys(CITY_CENTERS) as City[]).forEach((city) => {
    const center = CITY_CENTERS[city];
    const dist = haversineDistanceKm(
      coords.lat,
      coords.lng,
      center.lat,
      center.lng
    );
    if (dist < bestDist) {
      bestDist = dist;
      closest = city;
    }
  });

  return closest;
}
