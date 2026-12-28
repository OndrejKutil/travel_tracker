/* Where most of the places are, so a few far trips do not make the first view mostly empty land. */
import { geoDistance } from 'd3-geo';
import { greatest } from 'd3-array';

type Corner = [number, number];
const WIDE = 90; // degrees; closer places are simply shown all
const REACH = 3500 / 6371; // km from the middle one, as an angle
const MOST = 0.7;

/** Each place comes as its corners. Null when they are close together anyway, or in no one part of the world. */
export function crowd(places: Corner[][]): Corner[][] | null {
  const middles = places.map((p): Corner => [
    p.reduce((s, c) => s + c[0], 0) / p.length,
    p.reduce((s, c) => s + c[1], 0) / p.length,
  ]);
  const lons = middles.map(m => m[0]);
  if (places.length < 4 || Math.max(...lons) - Math.min(...lons) < WIDE) return null;
  const around = greatest(
    middles.map(m => places.filter((_, i) => geoDistance(m, middles[i]) < REACH)),
    list => list.length,
  )!;
  return around.length >= places.length * MOST ? around : null;
}
