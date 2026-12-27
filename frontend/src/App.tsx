import { Fragment, useLayoutEffect } from 'react';
import { Header } from './components/Header';
import { MapStage } from './components/MapStage';
import { Toast } from './components/Toast';
import { load } from './lib/app';
import { state } from './lib/state';
import { usePage } from './lib/store';
import { currentPage, type Screen } from './pages';
import { connectClaudePage } from './pages/ConnectClaude';
import { landingPage } from './pages/Landing';
import { SignInPage } from './pages/SignIn';
import { SignUpPage } from './pages/SignUp';

/** What a visitor who is not signed in gets. An address inside the app asks them to sign in and then opens. */
function signedOutScreen(): Screen {
  if (location.hash === '#signup') return { key: 'signup', top: <SignUpPage /> };
  if (location.hash === '#claude') return { key: 'claude', ...connectClaudePage() };
  if (location.hash.length < 2 && !state.linkExpired) return { key: 'landing', ...landingPage() };
  if (location.hash === '#reset') return { key: 'reset', top: <SignInPage reset /> };
  return { key: 'signin', top: <SignInPage /> };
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
    body.classList.toggle('split', !!page.split);
    body.classList.toggle('editing', !!state.draft || !!page.editing);
    body.classList.toggle('planning', !!page.planning);
    body.dataset.plan = page.planning || '';
    const one = state.view.name === 'trip' && state.trips?.find(t => t.id === state.view.id);
    document.title = one ? `${one.name}, Travel` : 'Travel';
  });
  return (
    <>
      <Header />
      <main id="main" tabIndex={-1}>
        <div id="top" className="wide">
          {state.trips && state.stale && <Notice />}
          <Fragment key={page.key}>{page.top}</Fragment>
        </div>
        <MapStage shown={!!page.map} />
        <div id="body" className="wide">
          <Fragment key={page.key}>{page.body}</Fragment>
        </div>
      </main>
      <div id="tip" hidden />
      <Toast />
    </>
  );
}
