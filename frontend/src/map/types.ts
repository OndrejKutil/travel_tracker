/* What the map is given to show, and what it reports back. */
import type { Home, Kind, Place, Point, Way } from '../lib/types';

export interface MapPlace extends Point {
  key: string;
  city: string;
  country: string;
  kind: Kind;
  visits: number;
  state: '' | 'on' | 'dim';
  plan?: boolean;
}
export interface PlanPin extends Point {
  key: string;
  name: string;
  tone: 'num' | 'bed' | 'opt' | 'dot';
  label: string;
}
export type Leg = [Point, Point & { arrived_by?: Way | null }];
export interface Shown {
  places: MapPlace[];
  legs: Leg[];
  colours: (country: string) => string;
  both?: string[];
  home: Home | null;
  regions: string[] | null;
  plan?: PlanPin[];
}
export interface Target {
  points: Point[];
  countries?: string[];
  region?: string;
  most: number;
  overview?: boolean;
}
/** Where the map is looking. */
export interface View {
  center: [number, number];
  zoom: number;
}
export interface MapEvents {
  onCountry: (code: string | null) => boolean;
  onRegion: (id: string | null) => boolean;
  onPlace: (key: string) => boolean;
  onPlan: (key: string) => void;
  onSpot: (p: Place | null) => void;
  onHome: () => void;
  tipText: {
    region: (id: string) => string;
    home: () => string;
    country: (code: string | null) => string;
    place: (key: string, more: number) => string;
  };
}
