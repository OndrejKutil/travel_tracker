/* What happens to the page as a whole: moving between screens, keys, leaving and coming back. */
import { followLinks, go, here, renew } from './address';
import { signedIn } from './api';
import { catchUp, followOtherTabs, load, render, setFull } from './app';
import { takeLink } from './links';
import { planner } from './planner/screen';
import { left, nav } from './router';
import { closeCard } from './spot';
import { state } from './state';
import { toast } from './toast';

const tripOf = (address: string) => /^\/trip\/\d+/.exec(address)?.[0];
const popoverOpen = () => !!document.querySelector(':popover-open');

export function listen() {
  const scrolls: Record<string, number> = {};
  addEventListener(
    'scroll',
    () => {
      if (nav.here === here()) scrolls[nav.here] = scrollY;
      document.body.classList.toggle('scrolled', scrollY > 4);
    },
    { passive: true },
  );
  followLinks();
  addEventListener('address', () => {
    renew();
    // A confirmation link opened in this tab: fetch that account's trips.
    if (takeLink() && signedIn() && !state.recovery) void load();
    const from = nav.here;
    const at = (nav.here = here());
    document.getElementById('tip')!.hidden = true;
    if (document.body.classList.contains('full')) setFull(false);
    const draft = state.draft?.dirty ? state.draft : null;
    const form = planner.drop();
    state.draft = null;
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
    // Going back from a trip returns to the same spot in the list.
    const back = /^\/(trip|country|region)\//.test(from) && !/^\/(trip|country|region|edit|plan)\//.test(at);
    scrollTo(0, back ? scrolls[at] || 0 : 0);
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
    else if (document.body.classList.contains('full')) setFull(false);
  });
  addEventListener('storage', e => {
    if (e.key === null || e.key === 'travel.session' || e.key === 'travel.user') followOtherTabs();
  });
  addEventListener('online', () => planner.flush());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) planner.flush();
    else if (state.trips && !state.draft && !planner.busy() && !popoverOpen()) void load(true, true);
  });
}
