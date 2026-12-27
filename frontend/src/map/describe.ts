import type { LngLat, MapGeoJSONFeature } from 'maplibre-gl';
import type { Kind, Place } from '../lib/types';

export const NAMED = ['peak-name', 'poi-name', 'park-name', 'city', 'town', 'village', 'water-name', 'river-name'];
const POI: Partial<Record<Kind, string[]>> = {
  food: ['restaurant', 'cafe', 'bar', 'fast_food', 'beer', 'ice_cream', 'pub'],
  stay: ['lodging', 'campsite', 'hotel', 'alpine_hut'],
  sight: [
    'castle',
    'museum',
    'attraction',
    'art_gallery',
    'place_of_worship',
    'monument',
    'theatre',
    'zoo',
    'stadium',
    'viewpoint',
    'ruins',
    'memorial',
  ],
  nature: ['park', 'garden', 'waterfall', 'cave'],
};

/* A named thing on the map as a place. */
export function describe(f: MapGeoJSONFeature, at: LngLat): Place {
  const p = f.properties as Record<string, any>;
  const layer = f.layer.id;
  const point = f.geometry.type === 'Point' ? f.geometry.coordinates : [at.lng, at.lat];
  const poi = () => (Object.keys(POI) as Kind[]).find(k => POI[k]!.includes(p.class) || POI[k]!.includes(p.subclass));
  const kind: Kind =
    layer === 'peak-name'
      ? 'peak'
      : ['city', 'town', 'village'].includes(layer)
        ? 'city'
        : layer === 'poi-name'
          ? poi() || 'other'
          : 'nature';
  const what: Record<string, string> = {
    'peak-name': 'peak',
    'park-name': 'park',
    'river-name': 'river',
    'water-name': p.class || 'water',
  };
  return {
    city: p['name:latin'] || p.name_int || p.name,
    country: null,
    kind,
    what: what[layer] || (p.subclass || p.class || '').replace(/_/g, ' '),
    elevation: layer === 'peak-name' && p.ele ? Math.round(p.ele) : null,
    lon: +point[0].toFixed(5),
    lat: +point[1].toFixed(5),
  };
}
