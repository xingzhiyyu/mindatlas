import { describe, expect, it } from 'vitest';
import {
  createLocalProjection,
  euclidean2D,
  haversineKm,
  projectCityLandmarks,
} from '../src/core/projection';
import { CITIES } from '../src/data/cities';

describe('Local planar projection & geodesic distance', () => {
  it('accurately round-trips project -> unproject', () => {
    const hk = CITIES['hong-kong'];
    const proj = createLocalProjection(hk.center.lat, hk.center.lng);

    for (const lm of hk.landmarks) {
      const pt = proj.project(lm.lat, lm.lng);
      const back = proj.unproject(pt);
      expect(back.lat).toBeCloseTo(lm.lat, 7);
      expect(back.lng).toBeCloseTo(lm.lng, 7);
    }
  });

  it('matches Haversine geodesic distance within 0.5% across Hong Kong', () => {
    const hk = CITIES['hong-kong'];
    const { byId } = projectCityLandmarks(hk);

    for (let i = 0; i < hk.landmarks.length; i++) {
      for (let j = i + 1; j < hk.landmarks.length; j++) {
        const a = hk.landmarks[i];
        const b = hk.landmarks[j];
        const geo = haversineKm(a.lat, a.lng, b.lat, b.lng);
        const planar = euclidean2D(byId.get(a.id)!, byId.get(b.id)!);
        const relErr = Math.abs(planar - geo) / Math.max(0.1, geo);
        // WGS84 ellipsoidal tangent plane vs spherical Haversine differs by ~0.41% at 22 deg N due to Earth oblateness
        expect(relErr).toBeLessThan(0.005);
      }
    }
  });

  it('produces realistic known Hong Kong distances (Mong Kok, TST, Central, Taikoo)', () => {
    const hk = CITIES['hong-kong'];
    const { byId } = projectCityLandmarks(hk);
    const mkTst = euclidean2D(byId.get('mong-kok')!, byId.get('tsim-sha-tsui')!);
    const tstCentral = euclidean2D(byId.get('tsim-sha-tsui')!, byId.get('central')!);
    const centralTaikoo = euclidean2D(byId.get('central')!, byId.get('taikoo')!);

    expect(mkTst).toBeGreaterThan(2.0);
    expect(mkTst).toBeLessThan(2.6);
    expect(tstCentral).toBeGreaterThan(2.0);
    expect(tstCentral).toBeLessThan(2.8);
    expect(centralTaikoo).toBeGreaterThan(5.5);
    expect(centralTaikoo).toBeLessThan(6.5);
  });

  it('has valid landmarks and accurate local projection for all 8 supported cities (including Guangzhou, Shenzhen, Chengdu)', () => {
    const cityIds = Object.keys(CITIES) as Array<keyof typeof CITIES>;
    expect(cityIds).toContain('guangzhou');
    expect(cityIds).toContain('shenzhen');
    expect(cityIds).toContain('chengdu');

    for (const id of cityIds) {
      const city = CITIES[id];
      expect(city.landmarks.length).toBeGreaterThanOrEqual(18);
      const { byId } = projectCityLandmarks(city);
      const a = city.landmarks[0];
      const b = city.landmarks[city.landmarks.length - 1];
      const geo = haversineKm(a.lat, a.lng, b.lat, b.lng);
      const planar = euclidean2D(byId.get(a.id)!, byId.get(b.id)!);
      expect(Math.abs(planar - geo) / Math.max(0.1, geo)).toBeLessThan(0.006);
    }
  });
});
