/* The look of the map: OpenFreeMap tiles and Mapzen hills in the page's colours. */
import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';

export const C = {
  sea: '#1f2732',
  land: '#313c4a',
  been: '#6f9bbd',
  calm: '#4a6880',
  dim: '#3a4b5b',
  want: '#a3ad5c',
  wantCalm: '#66703f',
  wish: '#d3dc95',
  ink: '#e3e8ee',
  muted: '#a3afbd',
  blue: '#a9c7e0',
  river: '#5f8cab',
  wood: '#34463f',
  road: '#56657a',
  line: '#8496ab',
};

/* Style expressions are deeply nested arrays; typing them piece by piece only gets in the way. */
type Expr = any;
type Layer = Record<string, Expr>;

const NAME: Expr = ['coalesce', ['get', 'name:latin'], ['get', 'name_int'], ['get', 'name']];
const z = (...stops: Expr[]): Expr => ['interpolate', ['linear'], ['zoom'], ...stops];
const ENGLISH: Expr = ['coalesce', ['get', 'name_en'], NAME];
const text = (size: Expr, color: string, halo = C.sea): Layer => ({
  layout: { 'text-field': NAME, 'text-font': ['Noto Sans Regular'], 'text-size': size, 'text-max-width': 8 },
  paint: { 'text-color': color, 'text-halo-color': halo, 'text-halo-width': 1.4 },
});
const tile = (id: string, type: string, layer: string, extra: Layer): Layer => ({
  id,
  type,
  source: 'osm',
  'source-layer': layer,
  ...extra,
});
const inClass = (...classes: string[]): Expr => ['in', ['get', 'class'], ['literal', classes]];
const places = (id: string, classes: string[], minzoom: number, size: Expr, color: string, extra: Layer = {}): Layer =>
  tile(id, 'symbol', 'place', { minzoom, filter: inClass(...classes), ...text(size, color), ...extra });
const notTunnel: Expr = ['!=', ['get', 'brunnel'], 'tunnel'];
const riverWidth = (river: number, other: number): Expr => ['match', ['get', 'class'], 'river', river, other];
const empty = () => ({ type: 'geojson' as const, data: { type: 'FeatureCollection' as const, features: [] } });
const VILLAGES = ['village', 'hamlet', 'suburb', 'neighbourhood', 'isolated_dwelling'];

const layers: Layer[] = [
  // Far out the country shapes are the land; close in, the detailed coast from the tiles takes over.
  { id: 'bg', type: 'background', paint: { 'background-color': ['step', ['zoom'], C.sea, 5, C.land] } },
  {
    id: 'countries',
    type: 'fill',
    source: 'countries',
    paint: { 'fill-color': C.land, 'fill-opacity': z(5, 1, 8, 0.45, 11, 0.18) },
  },
  {
    id: 'regions',
    type: 'fill',
    source: 'regions',
    layout: { visibility: 'none' },
    paint: { 'fill-color': C.been, 'fill-opacity': z(6, 0.85, 9, 0.4, 11, 0.12) },
  },
  tile('wood', 'fill', 'landcover', {
    minzoom: 6,
    filter: ['==', ['get', 'class'], 'wood'],
    paint: { 'fill-color': C.wood, 'fill-opacity': z(6, 0, 8, 0.45, 12, 0.6) },
  }),
  tile('ice', 'fill', 'landcover', {
    minzoom: 5,
    filter: ['==', ['get', 'class'], 'ice'],
    paint: { 'fill-color': '#b9c9d8', 'fill-opacity': 0.35 },
  }),
  {
    id: 'hills',
    type: 'hillshade',
    source: 'hills',
    minzoom: 5,
    paint: {
      'hillshade-exaggeration': z(5, 0.15, 9, 0.5, 12, 0.45, 15, 0.15),
      'hillshade-shadow-color': '#0e141c',
      'hillshade-highlight-color': '#8fa6bd',
      'hillshade-accent-color': '#1a222c',
    },
  },
  tile('water', 'fill', 'water', { filter: notTunnel, paint: { 'fill-color': C.sea } }),
  tile('river', 'line', 'waterway', {
    minzoom: 6,
    filter: notTunnel,
    layout: { 'line-cap': 'round' },
    paint: {
      'line-color': C.river,
      'line-width': z(6, riverWidth(0.6, 0), 11, riverWidth(1.8, 0.5), 15, riverWidth(4, 1.2)),
    },
  }),
  tile('path', 'line', 'transportation', {
    minzoom: 12,
    filter: inClass('path', 'track'),
    paint: { 'line-color': C.line, 'line-width': 1, 'line-dasharray': [2, 2], 'line-opacity': 0.7 },
  }),
  tile('street', 'line', 'transportation', {
    minzoom: 12,
    filter: inClass('minor', 'service', 'tertiary'),
    paint: { 'line-color': C.road, 'line-width': z(12, 0.5, 16, 4) },
  }),
  tile('road', 'line', 'transportation', {
    minzoom: 6,
    filter: inClass('motorway', 'trunk', 'primary', 'secondary'),
    paint: { 'line-color': C.road, 'line-width': z(6, 0.4, 10, 1.2, 16, 6), 'line-opacity': z(6, 0.4, 9, 0.9) },
  }),
  tile('rail', 'line', 'transportation', {
    minzoom: 9,
    filter: inClass('rail', 'transit'),
    paint: { 'line-color': C.line, 'line-width': 0.8, 'line-opacity': 0.5 },
  }),
  {
    id: 'country-line',
    type: 'line',
    source: 'countries',
    maxzoom: 5,
    paint: { 'line-color': C.sea, 'line-width': 0.8 },
  },
  tile('border', 'line', 'boundary', {
    minzoom: 5,
    filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]],
    paint: { 'line-color': C.line, 'line-width': 1, 'line-opacity': 0.7 },
  }),
  {
    id: 'region-line',
    type: 'line',
    source: 'regions',
    layout: { visibility: 'none' },
    paint: { 'line-color': C.sea, 'line-width': 1.4 },
  },
  {
    id: 'want',
    type: 'line',
    source: 'countries',
    filter: false,
    paint: { 'line-color': C.wish, 'line-width': 1.8 },
  },

  tile('river-name', 'symbol', 'waterway', {
    minzoom: 8,
    filter: ['has', 'name'],
    layout: { ...text(12, C.ink).layout, 'symbol-placement': 'line', 'text-letter-spacing': 0.05 },
    paint: { 'text-color': '#9cc3de', 'text-halo-color': C.sea, 'text-halo-width': 1.3 },
  }),
  tile('water-name', 'symbol', 'water_name', {
    minzoom: 3,
    ...text(12, '#9cc3de'),
    layout: { ...text(12, C.ink).layout, 'text-field': ['step', ['zoom'], ENGLISH, 7, NAME] },
  }),
  tile('poi-name', 'symbol', 'poi', {
    minzoom: 13,
    filter: ['all', ['has', 'name'], ['<=', ['get', 'rank'], ['step', ['zoom'], 12, 15, 30, 16, 200]]],
    ...text(11.5, C.muted),
  }),
  places('village', VILLAGES, 9.5, 11.5, '#c0cad5', {
    filter: ['all', inClass(...VILLAGES), ['any', ['==', ['get', 'class'], 'village'], ['>=', ['zoom'], 12]]],
  }),
  tile('park-name', 'symbol', 'park', { minzoom: 8, filter: ['has', 'name'], ...text(11.5, '#a9c9b3') }),
  tile('peak-name', 'symbol', 'mountain_peak', {
    minzoom: 8,
    filter: ['has', 'name'],
    layout: {
      'icon-image': 'peak-base',
      'icon-size': 0.8,
      'text-field': [
        'format',
        NAME,
        {},
        ['case', ['has', 'ele'], ['concat', '\n', ['to-string', ['get', 'ele']], ' m'], ''],
        { 'font-scale': 0.88 },
      ],
      'text-font': ['Noto Sans Regular'],
      'text-size': 12,
      'text-anchor': 'top',
      'text-offset': [0, 0.5],
      'text-max-width': 8,
      'symbol-sort-key': ['get', 'rank'],
    },
    paint: { 'text-color': '#d5dde6', 'text-halo-color': C.sea, 'text-halo-width': 1.4 },
  }),
  places('town', ['town'], 7.5, 12.5, '#cdd6df'),
  places('city', ['city'], 5, z(5, 12, 11, 17), C.ink),
  places('country-name', ['country'], 2.5, z(3, 11, 6, 15), C.muted, {
    maxzoom: 7,
    layout: { ...text(z(3, 11, 6, 15), C.muted).layout, 'text-field': ENGLISH },
  }),

  {
    id: 'leg-halo',
    type: 'line',
    source: 'legs',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': C.sea, 'line-width': 6, 'line-opacity': 0.6 },
  },
  {
    id: 'leg',
    type: 'line',
    source: 'legs',
    filter: ['!', ['get', 'plane']],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': C.ink, 'line-width': 2.5 },
  },
  {
    id: 'leg-plane',
    type: 'line',
    source: 'legs',
    filter: ['get', 'plane'],
    paint: { 'line-color': C.ink, 'line-width': 2, 'line-dasharray': [2, 2] },
  },
  {
    id: 'mine',
    type: 'symbol',
    source: 'mine',
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'symbol-sort-key': ['get', 'order'],
    },
  },
  {
    id: 'home',
    type: 'symbol',
    source: 'home',
    layout: { 'icon-image': 'home', 'icon-allow-overlap': true, 'icon-ignore-placement': true },
  },
  {
    id: 'mine-name',
    type: 'symbol',
    source: 'mine',
    filter: ['!=', ['get', 'state'], 'dim'],
    layout: {
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Bold'],
      'text-size': 13,
      'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
      'text-radial-offset': ['case', ['>', ['get', 'more'], 0], 1, 0.8],
      'text-justify': 'auto',
      'text-max-width': 12,
      'symbol-sort-key': ['-', ['get', 'order']],
    },
    paint: {
      'text-color': ['case', ['get', 'plan'], C.wish, C.ink],
      'text-halo-color': C.sea,
      'text-halo-width': 1.8,
    },
  },
  {
    id: 'plan-name',
    type: 'symbol',
    source: 'plan',
    layout: {
      'text-field': ['get', 'name'],
      'text-font': ['Noto Sans Bold'],
      'text-size': 13,
      'text-variable-anchor': ['left', 'right', 'top', 'bottom'],
      'text-radial-offset': ['match', ['get', 'tone'], 'dot', 0.8, 1.4],
      'text-justify': 'auto',
      'text-max-width': 12,
    },
    paint: { 'text-color': C.ink, 'text-halo-color': C.sea, 'text-halo-width': 1.8 },
  },
  {
    id: 'plan',
    type: 'symbol',
    source: 'plan',
    layout: {
      'icon-image': ['concat', 'pin-', ['get', 'tone']],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'text-field': ['get', 'label'],
      'text-font': ['Noto Sans Bold'],
      'text-size': 14,
      'text-allow-overlap': true,
      'text-ignore-placement': true,
      'symbol-sort-key': ['get', 'order'],
    },
    paint: { 'text-color': '#1a222c' },
  },
  {
    id: 'spot',
    type: 'circle',
    source: 'spot',
    paint: {
      'circle-radius': 9,
      'circle-color': 'transparent',
      'circle-stroke-color': C.blue,
      'circle-stroke-width': 3,
    },
  },
];

export const STYLE: StyleSpecification = {
  version: 8,
  glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
  sources: {
    osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
    hills: {
      type: 'raster-dem',
      tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
      encoding: 'terrarium',
      tileSize: 256,
      maxzoom: 15,
      attribution: 'Hills: Mapzen, AWS Open Data',
    },
    countries: empty(),
    regions: empty(),
    legs: empty(),
    mine: empty(),
    plan: empty(),
    spot: empty(),
    home: empty(),
  },
  layers: layers as unknown as LayerSpecification[],
};
