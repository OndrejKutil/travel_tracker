/* The map with its search, buttons, legend and the card of what is selected. */
import { drawMap } from '../lib/mapView';
import { map } from '../lib/map';
import { leaveFull, setFull } from '../lib/app';
import { elevationOf, openCard } from '../lib/spot';
import { state } from '../lib/state';
import { uidOf, update } from '../lib/store';
import type { Place, Point } from '../lib/types';
import { Icon } from './Icon';
import { Skip } from './Skip';
import { MapCard } from './MapCard';
import { PlaceSearch } from './PlaceSearch';

async function chosen(p: Place) {
  if (p.lat == null) map.focus({ points: [], countries: [p.country!], most: 8 });
  else map.focus({ points: [p as Point], most: p.kind === 'city' ? 11 : 13 });
  void openCard(p);
  document.getElementById('card')!.focus({ preventScroll: true });
  if (p.kind === 'peak' && p.osm)
    try {
      const elevation = await elevationOf(p.osm);
      if (state.spot === p && elevation != null) {
        p.elevation = elevation;
        update();
      }
    } catch {
      /* fine without it */
    }
}

export function MapStage({ shown, skip }: { shown: boolean; skip: boolean }) {
  return (
    <section id="stage" aria-label="Map" hidden={!shown}>
      {skip && <Skip to="body">Skip the map</Skip>}
      <div id="map" />
      <div id="tools">
        <div id="search">
          <Icon name="search" />
          {!!state.trips && (
            <PlaceSearch
              id="find"
              hint="Find a place"
              label="Find a place on the map"
              near={() => map.center() || state.home}
              choose={p => void chosen(p)}
            />
          )}
        </div>
        <div id="zoom" role="group" aria-label="Map">
          <button data-zoom="in" aria-label="Zoom in" onClick={() => map.zoom(1)}>
            <Icon name="plus" />
          </button>
          <button data-zoom="out" aria-label="Zoom out" onClick={() => map.zoom(-1)}>
            <Icon name="minus" />
          </button>
          <button data-zoom="home" aria-label="Reset the map" title="Reset the map" onClick={() => drawMap(true)}>
            <Icon name="reset" />
          </button>
          <button
            id="expand"
            title="Full screen"
            onClick={() => (document.body.classList.contains('full') ? leaveFull() : setFull(true))}
          >
            <Icon name="expand" />
            <Icon name="shrink" />
            <span className="sr-only">Full screen</span>
          </button>
        </div>
      </div>
      <ul id="legend" hidden>
        <li className="been">Been</li>
        <li className="want">Ideas and plans</li>
      </ul>
      <div id="card" role="region" aria-label="Place on the map" tabIndex={-1} hidden={!state.spot}>
        {state.spot && <MapCard key={uidOf(state.spot)} spot={state.spot} />}
      </div>
    </section>
  );
}
