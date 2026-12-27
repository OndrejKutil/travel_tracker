/* OpenStreetMap search by Photon. The browser asks it directly: it refuses our server's hosting. */
import { server } from './api';
import type { MaybePoint, Place } from './types';

const PHOTON = 'https://photon.komoot.io';
const SKIP = ['highway', 'office', 'shop', 'information', 'landuse', 'emergency'];
type Feature = { properties?: { countrycode?: string; city?: string; county?: string; state?: string } };

async function features(path: string, params: URLSearchParams): Promise<Feature[]> {
  const r = await fetch(`${PHOTON}${path}?${params}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return ((await r.json()) as { features?: Feature[] }).features || [];
}

/** Peaks, rivers, sights and the rest, sorted together with our own cities by our server. */
export async function searchEverything(q: string, near: MaybePoint | null | undefined, signal: AbortSignal) {
  const params = new URLSearchParams({
    q: q
      .replace(/\s*,\s*/, ' ')
      .slice(0, 80)
      .trim(),
    limit: '25',
    lang: 'en',
  });
  if (near?.lat != null && near.lon != null) {
    params.set('lat', near.lat.toFixed(1));
    params.set('lon', near.lon.toFixed(1));
    params.set('zoom', '7');
    params.set('location_bias_scale', '0.4');
  }
  for (const key of SKIP) params.append('osm_tag', `!${key}`);
  return server<Place[]>('/api/places', signal, { q, found: await features('/api/', params) });
}

/** Which country and town or valley a spot is in. */
export async function placeAt(lat: number, lon: number) {
  const params = new URLSearchParams({
    lat: lat.toFixed(4),
    lon: lon.toFixed(4),
    lang: 'en',
    radius: '20',
    limit: '1',
  });
  const p = (await features('/reverse', params))[0]?.properties || {};
  return { country: p.countrycode?.toUpperCase(), area: p.city || p.county || p.state || '' };
}
