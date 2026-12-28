/* What pressing and pointing at things on the map does. */
import { gently } from './dom';
import { openCard } from './spot';
import { plural } from './format';
import { planner } from './planner/screen';
import { state } from './state';
import { countryName, keyOf, plansFor, regionName, regionVisits, tripsAt, visits } from './trips';
import type { MapEvents } from '../map/map';

export const mapEvents: MapEvents = {
  onCountry: c => {
    if (!c || !state.trips || state.draft || planner.dirty()) return false;
    if (visits(c).length) location.hash = `country/${c}`;
    else if (plansFor(c).length) location.hash = `trip/${plansFor(c)[0].id}`;
    else return false;
    return true;
  },
  onPlace: key => {
    if (state.draft) return false;
    const list = tripsAt(key);
    const here = state.view.name === 'trip' && list.some(t => t.id === state.view.id);
    if (here) {
      const trip = state.trips!.find(t => t.id === state.view.id)!;
      const i = trip.stops.findIndex(s => s.city && keyOf(s) === key);
      const li = document.querySelectorAll('.route li')[i];
      document.querySelector('.route .here')?.classList.remove('here');
      li?.classList.add('here');
      li?.scrollIntoView({ block: 'center', behavior: gently() });
      return true;
    }
    if (list.length) location.hash = list.length === 1 ? `trip/${list[0].id}` : `country/${key.slice(0, 2)}`;
    return list.length > 0;
  },
  onRegion: id => {
    if (!id || state.draft || !regionVisits(id).length) return false;
    location.hash = `region/${id}`;
    return true;
  },
  onPlan: key => planner.hit(key),
  onSpot: p => void openCard(p),
  onHome: () => {
    const home = state.home!;
    if (!state.draft) void openCard({ ...home, city: home.name, kind: 'home', what: 'home', area: ' ' });
  },
  tipText: {
    region: id => {
      const n = regionVisits(id).length;
      return `${regionName(id)}, ${n ? plural(n, 'trip') : 'not yet'}`;
    },
    home: () => `Home, ${state.home!.name}`,
    country: c => {
      if (!c || !state.trips) return '';
      const n = visits(c).length;
      const p = plansFor(c)[0];
      if (n) return `${countryName(c)}, ${plural(n, 'trip')}`;
      return p ? `${countryName(c)}, ${p.idea ? 'idea' : 'planned'}: ${p.name}` : countryName(c);
    },
    place: key => {
      const l = tripsAt(key);
      const city = key.split('|')[1];
      return l.length ? `${city}, ${l.length === 1 ? l[0].name : plural(l.length, 'trip')}` : city;
    },
  },
};
