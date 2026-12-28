/* What the map shows for the screen in view. */
import { pairs } from 'd3-array';
import { map, type MapPlace, type Target } from './map';
import { uniq } from './format';
import { planner } from './planner/screen';
import { drawShared } from './shared';
import { state } from './state';
import { ahead, been, homeCountry, hasRegions, inCurrentScope, isLocal, keyOf, regionsBeen, wanted } from './trips';
import type { Point, Stop } from './types';

/** Shows the screen on the map. `move` frames it too; 'gently' only when nobody moved the map themselves. */
export function drawMap(move: boolean | 'gently') {
  const frame = move === 'gently' ? map.settle : map.frame;
  const { view, trips, draft, home, scope, year } = state;
  if (view.name === 'shared') return drawShared(!!move);
  const list = trips ? been() : [];
  const one = view.name === 'trip' ? trips?.find(t => t.id === view.id) : undefined;
  const legend = document.getElementById('legend')!;
  // The diary is about what happened: it has the map of a visited trip.
  if (planner.on(one) && !(view.sub === 'diary' && !ahead(one!))) {
    const m = planner.map(one!);
    document.body.classList.add('wish');
    legend.hidden = true;
    map.show({ places: [], legs: m.legs, colours: () => '', home, regions: null, plan: m.pins });
    if (move) frame(m.focus);
    return;
  }
  const stops = draft ? draft.stops : one?.stops;
  const places = new Map<string, MapPlace>();
  // Looking at something not done yet.
  const wish = draft ? draft.idea || ahead(draft) : !!one && (one.idea || ahead(one));
  const add = (s: Stop, more?: Partial<MapPlace>) => {
    if (s.lat == null || !s.city) return;
    const key = keyOf(s);
    if (!places.has(key))
      places.set(key, {
        key,
        city: s.city,
        country: s.country,
        kind: s.kind,
        lat: s.lat,
        lon: s.lon!,
        visits: 0,
        state: '',
      });
    const p = places.get(key)!;
    p.visits++;
    Object.assign(p, more);
  };
  for (const t of list) for (const s of t.stops) add(s);
  if (stops) {
    for (const p of places.values()) p.state = 'dim';
    for (const s of stops) add(s, { state: 'on', plan: wish });
  }
  if (view.name === 'region')
    for (const p of places.values()) p.state = isLocal(p) && map.region(p) === view.id ? '' : 'dim';
  if (view.name === 'country') for (const p of places.values()) p.state = p.country === view.id ? '' : 'dim';
  const hoped =
    !trips || (view.name === 'home' && year)
      ? []
      : wanted()
          .flatMap(t => t.stops)
          .filter(s => view.name !== 'home' || inCurrentScope(s));
  if (view.name === 'home')
    for (const s of hoped)
      if (s.lat != null && s.city && (!places.has(keyOf(s)) || places.get(keyOf(s))!.plan)) add(s, { plan: true });
  if (view.name === 'ideas') {
    for (const p of places.values()) p.state = 'dim';
    for (const s of hoped) add(s, { state: '', plan: true });
  }

  const visited = new Set(list.flatMap(t => t.stops.map(s => s.country)));
  const want = new Set(hoped.map(s => s.country));
  const lit = stops
    ? new Set(stops.map(s => s.country))
    : view.name === 'country'
      ? new Set([view.id as string])
      : view.name === 'ideas'
        ? new Set<string>()
        : visited;
  const colours = (c: string) =>
    lit.has(c)
      ? stops
        ? wish
          ? 'ideaCalm'
          : 'calm'
        : 'been'
      : want.has(c) && !stops && (view.name === 'ideas' || !visited.has(c))
        ? 'idea'
        : visited.has(c)
          ? 'dim'
          : '';
  const homeland = homeCountry();
  const regions =
    !hasRegions() || stops
      ? null
      : view.name === 'region'
        ? [view.id as string]
        : (view.name === 'country' && view.id === homeland) || (view.name === 'home' && scope === 'local')
          ? regionsBeen()
          : null;
  const placed = (stops || []).filter((s): s is Stop & Point => s.lat != null);
  map.show({
    places: [...places.values()],
    legs: pairs(placed).filter(([a, b]) => a.lat !== b.lat || a.lon !== b.lon),
    colours: regions ? c => (c === homeland ? '' : colours(c)) : colours,
    both: view.name === 'home' ? [...want].filter(c => visited.has(c) && !(regions && c === homeland)) : [],
    home,
    regions,
  });
  document.body.classList.toggle('wish', !!wish);
  legend.hidden = !hoped.length || !['home', 'ideas'].includes(view.name);

  if (!move) return;
  const fit = (l: Stop[], most: number, overview?: boolean) => {
    const target: Target | null = l.length
      ? {
          points: l.filter((s): s is Stop & Point => s.lat != null),
          countries: uniq(l.filter(s => s.lat == null).map(s => s.country)),
          most,
          overview,
        }
      : null;
    frame(target);
  };
  if (stops?.length) fit(stops, 11);
  else if (view.name === 'country') frame({ points: [], countries: [view.id as string], most: 8 });
  else if (view.name === 'region') frame({ points: [], region: view.id as string, most: 9 });
  else if (view.name === 'home' && scope === 'local') frame({ points: [], countries: [homeland], most: 8 });
  else if (view.name === 'ideas')
    fit(
      wanted().flatMap(t => t.stops),
      6,
    );
  else
    fit(
      list.flatMap(t => t.stops),
      5,
      true,
    );
}
