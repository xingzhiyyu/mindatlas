import type { CityConfig, Point2D, ProjectedLandmark } from '../../types';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
// WGS84 ellipsoid parameters in km
const WGS84_A_KM = 6378.137;
const WGS84_E2 = 0.0066943799901413165;
const EARTH_MEAN_RADIUS_KM = 6371.0088;

export interface LocalProjection {
  originLat: number;
  originLng: number;
  kmPerDegLat: number;
  kmPerDegLng: number;
  project(lat: number, lng: number): Point2D;
  unproject(pt: Point2D): { lat: number; lng: number };
}

/**
 * Create a local metric tangent-plane projection centered at (originLat, originLng)
 * in kilometers, using WGS84 meridional and prime-vertical radii of curvature.
 * Positive x = East (km), Positive y = North (km).
 */
export function createLocalProjection(originLat: number, originLng: number): LocalProjection {
  const phi = originLat * DEG_TO_RAD;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const denom = Math.sqrt(1 - WGS84_E2 * sinPhi * sinPhi);

  // Meridional radius of curvature (North-South)
  const rM = (WGS84_A_KM * (1 - WGS84_E2)) / (denom * denom * denom);
  // Prime vertical radius of curvature (East-West)
  const rN = WGS84_A_KM / denom;

  const kmPerDegLat = rM * DEG_TO_RAD;
  const kmPerDegLng = rN * cosPhi * DEG_TO_RAD;

  return {
    originLat,
    originLng,
    kmPerDegLat,
    kmPerDegLng,
    project(lat: number, lng: number): Point2D {
      return {
        x: (lng - originLng) * kmPerDegLng,
        y: (lat - originLat) * kmPerDegLat,
      };
    },
    unproject(pt: Point2D): { lat: number; lng: number } {
      return {
        lat: originLat + pt.y / kmPerDegLat,
        lng: originLng + pt.x / kmPerDegLng,
      };
    },
  };
}

/**
 * Great-circle Haversine distance in km between two WGS84 coordinates.
 */
export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = (lat2 - lat1) * DEG_TO_RAD;
  const dLng = (lng2 - lng1) * DEG_TO_RAD;
  const phi1 = lat1 * DEG_TO_RAD;
  const phi2 = lat2 * DEG_TO_RAD;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return EARTH_MEAN_RADIUS_KM * c;
}

export function euclidean2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function projectCityLandmarks(city: CityConfig): {
  projection: LocalProjection;
  projected: ProjectedLandmark[];
  byId: Map<string, ProjectedLandmark>;
} {
  const projection = createLocalProjection(city.center.lat, city.center.lng);
  const projected: ProjectedLandmark[] = city.landmarks.map((lm) => {
    const pt = projection.project(lm.lat, lm.lng);
    return {
      id: lm.id,
      x: pt.x,
      y: pt.y,
      lat: lm.lat,
      lng: lm.lng,
    };
  });
  const byId = new Map<string, ProjectedLandmark>();
  for (const p of projected) {
    byId.set(p.id, p);
  }
  return { projection, projected, byId };
}

export function radToDeg(rad: number): number {
  return rad * RAD_TO_DEG;
}
