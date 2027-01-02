/* What happens to the page as a whole: moving between screens, keys, leaving and coming back. */
import { followLinks, go, here, renew } from './address';
import { signedIn } from './api';
import { catchUp, followOtherTabs, leaveFull, load, onlyLeft, render, setFull, wentOffline } from './app';
import { takeLink } from './links';
import { map, type View } from './map';
import { planner } from './planner/screen';
import { left, nav } from './router';
import { closeCard } from './spot';
import { state } from './state';
import { toast } from './toast';
import { dropForm } from './unfinished';

const tripOf = (address: string) => /^\/trip\/\d+/.exec(address)?.[0];
const popoverOpen = () => !!document.querySelector(':popover-open');

export function listen() {
  const scrolls: Record<string, number> = {};
  const views: Record<string, View | null> = {};
  addEventListener(
    'scroll',
    () => {
      if (nav.here === here()) scrolls[nav.here] = scrollY;
      document.body.classList.toggle('scrolled', scrollY > 4);
    },
    { passive: true },
  );
  followLinks();
  addEventListener('address', e => {
    const only = onlyLeft();
    if (here() === nav.here && !location.hash && (only || document.body.classList.contains('full'))) {
      if (!only) setFull(false);
      return;
    }
    renew();
    // A confirmation link opened in this tab: fetch that account's trips.
    if (takeLink() && signedIn() && !state.recovery) void load();
    const from = nav.here;
    if (!document.getElementById('stage')!.hidden) views[from] = map.view();
    const at = (nav.here = here());
    document.getElementById('tip')!.hidden = true;
    if (document.body.classList.contains('full')) setFull(false);
    const draft = state.draft?.dirty ? state.draft : null;
    const form = planner.drop();
    state.draft = null;
    if (draft) dropForm(from);
    if (draft || form) {
      const leftHere = () => {
        left.keep({ address: from, draft, form });
        if (here() === from) render();
        else go(from);
      };
      toast('Your changes were not saved', leftHere, 'Go back to them');
    }
    planner.leave(tripOf(from) === tripOf(at));
    render();
    catchUp();
    // Going back from a trip returns to the same spot in the list and on the map.
    const { popped } = (e as CustomEvent<{ popped: boolean }>).detail;
    const back =
      /^\/(trip|country|region)\//.test(from) &&
      (popped ? !/^\/(trip|edit|plan)\//.test(at) : !/^\/(trip|country|region|edit|plan)\//.test(at));
    if (back && views[at] && !document.getElementById('stage')!.hidden) map.look(views[at]!);
    // The calendar goes to the right month by itself.
    if (state.view.name !== 'calendar') scrollTo(0, back ? scrolls[at] || 0 : 0);
    if (state.view.name === 'edit' && state.view.id == null && matchMedia('(pointer: fine)').matches)
      document.getElementById('place')?.focus({ preventScroll: true });
    else if (at.startsWith('/plan/') && document.querySelector('.start .pick'))
      document.querySelector<HTMLElement>('.start .pick')!.click();
    else if (!planner.arrived()) document.getElementById('main')!.focus({ preventScroll: true });
  });
  addEventListener('beforeunload', e => {
    planner.flush();
    if (state.draft?.dirty || planner.dirty() || planner.wouldLose()) e.preventDefault();
  });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || popoverOpen()) return;
    if (state.spot) closeCard();
    else if (document.body.classList.contains('full')) leaveFull();
  });
  addEventListener('storage', e => {
    if (e.key === null || e.key === 'travel.session' || e.key === 'travel.user') followOtherTabs();
  });
  addEventListener('online', () => {
    planner.flush();
    if (state.trips) void load(true, true);
  });
  addEventListener('offline', () => {
    if (state.trips) wentOffline();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) planner.flush();
    else if (state.trips && !state.draft && !planner.busy() && !popoverOpen()) void load(true, true);
  });
}
