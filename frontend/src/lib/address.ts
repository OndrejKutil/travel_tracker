/* The pages' addresses, like /trips or /trip/12/day/2027-04-18. All of them are answered with the same page, so
   each name here also has to be in render.yaml and in backend/app/main.py. A server test compares the three. */
const PAGES =
  'trips places ideas calendar profile claude new new-idea new-day new-countries signin signup reset privacy terms sources trip plan edit country region shared'.split(
    ' ',
  );
const known = (path: string) => path === '/' || PAGES.includes(path.split('/')[1]);

export const here = () => location.pathname.replace(/(.)\/$/, '$1');

/** Told after the address changed. Later, as the browser does it: whoever called finishes first. */
const changed = (popped = false) => setTimeout(() => dispatchEvent(new CustomEvent('address', { detail: { popped } })));
export function go(to: string) {
  if (to === here()) return;
  // The step that the full map added is not a place to go back to.
  history[history.state?.full ? 'replaceState' : 'pushState'](null, '', to);
  changed();
}
/** Without a step to go back to. */
export function swap(to: string) {
  if (to === here()) return;
  history.replaceState(null, '', to);
  changed();
}

/** Addresses used to be like /#trips. Saved links still work. */
export function renew() {
  const old = `/${location.hash.slice(1)}`;
  if (old !== '/' && known(old)) history.replaceState(null, '', old);
}

export function followLinks() {
  addEventListener('popstate', () => changed(true));
  document.addEventListener('click', e => {
    const a = (e.target as Element).closest?.('a');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target || a.download || a.origin !== location.origin || !known(a.pathname) || a.hash) return;
    e.preventDefault();
    go(a.pathname);
  });
}
