/* The card for something selected on the map. */
import { server } from './api';
import { map } from './map';
import { metres } from './format';
import { state } from './state';
import { update } from './store';
import { countryName } from './trips';
import type { Place } from './types';

export function closeCard(draw = true) {
  state.spot = null;
  map.spot(null);
  if (draw) update();
}

export const aboutPlace = (p: Place) =>
  [
    p.what && p.what[0].toUpperCase() + p.what.slice(1),
    p.elevation != null && metres(p.elevation),
    p.area?.trim(),
    p.country && countryName(p.country),
  ]
    .filter(Boolean)
    .join(', ') || 'Somewhere at sea';

export async function openCard(p: Place | null) {
  if (!p || !state.trips) return closeCard();
  state.spot = p;
  map.spot(p);
  if (!p.country && p.lat != null) p.country = map.country(p as { lat: number; lon: number });
  update();
  if (!p.city && matchMedia('(pointer: fine)').matches)
    document.getElementById('spotname')?.focus({ preventScroll: true });
  if (!p.area || !p.country)
    try {
      // Which valley or town this is in.
      const more = await server<{ country?: string; area?: string }>(`/api/at?lat=${p.lat}&lon=${p.lon}`);
      if (state.spot !== p) return;
      p.country = more.country || p.country;
      if (!p.area && more.area !== p.city) p.area = more.area;
      update();
    } catch {
      /* the name and country are enough */
    }
}

/** A peak's height, looked up when it was not in the search answer. */
export const elevationOf = async (osm: string) =>
  (await server<{ elevation: number | null }>(`/api/elevation?osm=${osm}`)).elevation;
