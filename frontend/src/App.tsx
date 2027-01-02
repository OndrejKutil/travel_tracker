import { here } from './lib/address';
import { Fragment, useLayoutEffect } from 'react';
import { Icon } from './components/Icon';
import { MapsPanel } from './components/MapsPanel';
import { Header } from './components/Header';
import { MapStage } from './components/MapStage';
import { Skip } from './components/Skip';
import { Toast } from './components/Toast';
import { load } from './lib/app';
import { plural } from './lib/format';
import { native } from './lib/native';
import { pending } from './lib/planner/outbox';
import { shared } from './lib/shared';
import { state } from './lib/state';
import { usePage } from './lib/store';
import { countryName, regionName } from './lib/trips';
import { currentPage, type Screen } from './pages';
import { connectClaudePage } from './pages/ConnectClaude';
import { landingPage } from './pages/Landing';
import { SignInPage } from './pages/SignIn';
import { SignUpPage } from './pages/SignUp';

/** What a visitor who is not signed in gets. An address inside the app asks them to sign in and then opens. */
function signedOutScreen(): Screen {
  const at = here();
  if (at === '/signup') return { key: 'signup', bare: true, top: <SignUpPage /> };
  if (at === '/claude') return { key: 'claude', ...connectClaudePage() };
  if (at === '/' && !native && !state.linkExpired && !state.expired) return { key: 'landing', ...landingPage() };
  if (at === '/reset') return { key: 'reset', bare: true, top: <SignInPage reset /> };
  return { key: 'signin', bare: true, top: <SignInPage /> };
}

const TITLES: Record<string, string> = {
  home: 'Your map',
  trips: 'Trips',
  places: 'Places',
  ideas: 'Ideas',
  calendar: 'Best dates',
  countries: 'Add countries',
  profile: 'Profile',
  claude: 'Connect Claude',
  privacy: 'Privacy',
  terms: 'Terms',
  sources: 'Sources',
  missing: 'Nothing here',
  signin: 'Sign in',
  reset: 'Reset your password',
  signup: 'Create account',
  password: 'Set a new password',
};
function title(key: string) {
  const { view, trips, draft } = state;
  const name = key.split('/')[0];
  if (name === 'trip') return trips?.find(t => t.id === view.id)?.name;
  if (name === 'shared') return shared.trip?.name || 'Shared trip';
  if (name === 'country') return countryName(view.id as string);
  if (name === 'region') return regionName(view.id as string);
  if (name === 'edit') return `${view.id == null ? 'Add' : 'Edit'} ${draft?.idea ? 'an idea' : 'a trip'}`;
  return TITLES[name];
}

/** What to know without a connection: how old the copy is, or how much waits. */
function OfflineLine() {
  const n = pending();
  const { at } = state.stale!;
  const old = at && new Date(at).toDateString() !== new Date().toDateString();
  const when =
    at &&
    new Date(at).toLocaleString('en-GB', {
      ...(old && { day: 'numeric', month: 'short' }),
      hour: '2-digit',
      minute: '2-digit',
    });
  return (
    <p className="no-net" role="status">
      <Icon name="offline" />
      {n ? `Offline, ${plural(n, 'change')} to send later` : `Offline${when ? `, your copy from ${when}` : ''}`}
    </p>
  );
}

/** Shown over the page while the database cannot be reached. */
function Notice() {
  const at = state.stale!.at;
  const when = at && new Date(at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <p className="notice">
      {`Can't reach the database${when ? `, showing the copy from ${when}` : ''}.`}
      <button className="link" onClick={() => void load()}>
        Try again
      </button>
    </p>
  );
}

export function App() {
  usePage();
  const page = currentPage() ?? signedOutScreen();
  const signedOut = !state.trips || state.recovery;
  useLayoutEffect(() => {
    const body = document.body;
    body.classList.toggle('signed-out', signedOut);
    body.classList.toggle('bare', !!page.bare);
    body.classList.toggle('signing-in', page.key === 'signin' || page.key === 'reset');
    body.classList.toggle('shared', state.view.name === 'shared' && !state.recovery);
    body.classList.toggle('split', !!page.split);
    body.classList.toggle('staged', !!page.stage && !!page.map);
    body.classList.toggle('map-first', page.stage === 'before');
    body.classList.toggle('editing', !!state.draft || !!page.editing);
    body.classList.toggle('planning', !!page.planning);
    body.dataset.plan = page.planning || '';
    const name = title(page.key);
    document.title = name || 'Travel Tracker';
  });
  return (
    <>
      <Skip to="main">Skip the menu</Skip>
      <Header />
      {state.trips && state.stale?.offline && state.view.name !== 'shared' && <OfflineLine />}
      <main id="main" tabIndex={-1}>
        <div id="top" className={page.bare ? undefined : 'wide'}>
          {state.trips && state.stale && !state.stale.offline && state.view.name !== 'shared' && <Notice />}
          <Fragment key={page.key}>{page.top}</Fragment>
        </div>
        <MapStage shown={!!page.map} skip={!!page.body} />
        <div id="body" tabIndex={-1} className={page.bare ? undefined : 'wide'}>
          <Fragment key={page.key}>{page.body}</Fragment>
        </div>
      </main>
      <div id="tip" hidden />
      <MapsPanel />
      <Toast />
    </>
  );
}
