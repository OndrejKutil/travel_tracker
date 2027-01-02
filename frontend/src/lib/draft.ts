/* Changes to the trip being edited. */
import { here } from './address';
import { drawMap } from './mapView';
import { elevationOf } from './spot';
import { map } from './map';
import { state } from './state';
import { update } from './store';
import { keepForm } from './unfinished';
import type { Stop } from './types';

export function changed() {
  if (!state.draft) return; // just saved
  state.draft.dirty = true;
  keepForm(here(), state.draft);
  update();
}

export async function addStop(s: Stop) {
  const draft = state.draft!;
  const home = state.home;
  // A border peak counts for the home side until changed.
  if (home && s.kind === 'peak' && s.country !== home.country && map.sides(s).includes(home.country))
    s.country = home.country;
  draft.stops.push(s);
  changed();
  drawMap(true);
  if (s.kind === 'peak' && s.elevation == null && s.osm)
    try {
      const elevation = await elevationOf(s.osm);
      if (elevation != null && s.elevation == null) {
        s.elevation = elevation;
        if (state.draft?.stops.includes(s)) changed();
      }
    } catch {
      /* it can be typed in */
    }
}
