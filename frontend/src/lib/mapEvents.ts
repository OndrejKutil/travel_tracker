/* What pressing and pointing at things on the map does. */
import { go } from './address';
import { gently } from './dom';
import { openCard } from './spot';
import { plural } from './format';
import { planner } from './planner/screen';
import { sharedEvents } from './shared';
import { state } from './state';
import { countryName, keyOf, plansFor, regionName, regionVisits, tripsAt, visits } from './trips';
import type { MapEvents } from '../map/map';
import type { Place } from './types';

const own: MapEvents = {
  onCountry: c => {
    if (!c || !state.trips || planner.dirty()) return false;
    if (state.draft) {
      void openCard({ city: null, country: c, lat: null, lon: null });
      return true;
    }
    if (visits(c).length) go(`/country/${c}`);
    else if (plansFor(c).length) go(`/trip/${plansFor(c)[0].id}`);
    else if (planner.actions()) return false;
    else void openCard({ city: null, country: c, lat: null, lon: null });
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
    if (!list.length) return false;
    if (list.length === 1) go(`/trip/${list[0].id}`);
    else {
      const s = list.flatMap(t => t.stops).find(x => x.city && x.lat != null && keyOf(x) === key)!;
      void openCard({ ...s, area: s.area || ' ' } as Place);
    }
    return true;
  },
  onRegion: id => {
    if (!id || state.draft || !regionVisits(id).length) return false;
    go(`/region/${id}`);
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
    place: (key, more) => {
      const l = tripsAt(key);
      const city = key.split('|')[1];
      if (more) return `${city} and ${plural(more, 'more place')}`;
      return l.length ? `${city}, ${l.length === 1 ? l[0].name : plural(l.length, 'trip')}` : city;
    },
  },
};

const now = () => (state.view.name === 'shared' ? sharedEvents : own);
export const mapEvents: MapEvents = {
  onCountry: c => now().onCountry(c),
  onRegion: id => now().onRegion(id),
  onPlace: key => now().onPlace(key),
  onPlan: key => now().onPlan(key),
  onSpot: p => now().onSpot(p),
  onHome: () => now().onHome(),
  tipText: {
    region: id => now().tipText.region(id),
    home: () => now().tipText.home(),
    country: c => now().tipText.country(c),
    place: (key, more) => now().tipText.place(key, more),
  },
};
