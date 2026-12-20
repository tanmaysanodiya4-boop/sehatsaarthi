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
